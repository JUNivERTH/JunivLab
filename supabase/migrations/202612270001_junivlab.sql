-- Run only in the new JunivLab Supabase project. No public table access.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.jl_settings (
 id integer primary key check(id=1), upload_enabled boolean not null default false,
 comments_enabled boolean not null default true, upload_hash text,
 updated_at timestamptz not null default now()
);
insert into public.jl_settings(id) values (1) on conflict do nothing;
create table if not exists public.jl_projects (
 id uuid primary key default gen_random_uuid(), edit_hash text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 published_version uuid, pending_version uuid, hidden boolean not null default false,
 deleted boolean not null default false, featured_order integer check(featured_order between 1 and 999)
);
create table if not exists public.jl_versions (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.jl_projects(id) on delete cascade,
 revision integer not null check(revision>0), state text not null check(state in('uploading','pending','approved','rejected','superseded')),
 info jsonb not null, file_path text not null unique, file_size bigint not null check(file_size>0),
 original_filename text not null, grant_hash text not null, grant_expires timestamptz not null,
 created_at timestamptz not null default now(), submitted_at timestamptz, approved_at timestamptz,
 reviewed_at timestamptz, review_note text not null default '',
 thumbnail_path text, thumb_state text not null default 'waiting' check(thumb_state in('waiting','processing','ready','failed')),
 thumb_attempts integer not null default 0, thumb_claim uuid, thumb_claim_at timestamptz,
 unique(project_id,revision)
);
create index if not exists jl_versions_project on public.jl_versions(project_id,revision desc);
create index if not exists jl_versions_thumbnail on public.jl_versions(thumb_state,submitted_at);
create table if not exists public.jl_comments (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.jl_projects(id) on delete cascade,
 version_id uuid not null references public.jl_versions(id) on delete cascade,
 nickname text not null check(char_length(nickname) between 1 and 30),
 kind text not null check(kind in('좋았던 점','개선하면 좋을 점','물리학적 질문','기타 의견')),
 body text not null check(char_length(body) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index if not exists jl_comments_project on public.jl_comments(project_id,created_at desc);
create table if not exists public.jl_reactions (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.jl_projects(id) on delete cascade,
 version_id uuid not null references public.jl_versions(id) on delete cascade,
 visitor_hash text not null, kind text not null check(kind in('understand','fun','creative','physics','support')),
 created_at timestamptz not null default now(), unique(project_id,visitor_hash,kind)
);
create table if not exists public.jl_views (
 project_id uuid not null references public.jl_projects(id) on delete cascade,
 visitor_hash text not null, viewed_on date not null default (now() at time zone 'Asia/Seoul')::date,
 primary key(project_id,visitor_hash,viewed_on)
);
create table if not exists public.jl_rate (
 key text primary key, started_at timestamptz not null default now(), count integer not null default 1
);
-- Deny direct API access to private records; all operations go through verified Edge Function.
do $$ declare t text; begin
  foreach t in array array['jl_settings','jl_projects','jl_versions','jl_comments','jl_reactions','jl_views','jl_rate'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated',t);
    execute format('grant select, insert, update, delete on table public.%I to service_role',t);
  end loop;
end $$;
-- Separate private buckets, no new public storage policy. Signed downloads/uploads only.
insert into storage.buckets(id,name,public,allowed_mime_types) values
 ('jl-source','jl-source',false,array['application/octet-stream']),
 ('jl-thumbs','jl-thumbs',false,array['image/png','image/webp','image/jpeg'])
 on conflict(id) do update set public=false, allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.jl_rate_check(p_key text,p_limit integer,p_seconds integer)
returns boolean language plpgsql set search_path=pg_catalog,public as $$
declare c integer; begin
 insert into public.jl_rate(key,started_at,count) values(p_key,now(),1)
 on conflict(key) do update set
 started_at=case when jl_rate.started_at < now()-make_interval(secs=>p_seconds) then now() else jl_rate.started_at end,
 count=case when jl_rate.started_at < now()-make_interval(secs=>p_seconds) then 1 else jl_rate.count+1 end
 returning count into c;
 return c<=p_limit;
end $$;

create or replace function public.jl_password_matches(p_hash text,p_password text)
returns boolean language sql stable set search_path=pg_catalog,public,extensions as $$
 select coalesce(p_hash is not null and octet_length(p_password) between 1 and 72 and extensions.crypt(p_password,p_hash)=p_hash,false)
$$;

create or replace function public.jl_password_hash(p_password text)
returns text language plpgsql set search_path=pg_catalog,public,extensions as $$
begin
 if octet_length(p_password) not between 6 and 72 then raise exception 'invalid password'; end if;
 return extensions.crypt(p_password,extensions.gen_salt('bf',11));
end $$;

create or replace function public.jl_reserve(
 p_project uuid,p_password text,p_common text,p_info jsonb,p_filename text,p_size bigint,p_grant text)
returns jsonb language plpgsql set search_path=pg_catalog,public,extensions as $$
declare j public.jl_projects%rowtype; v uuid:=gen_random_uuid(); rev integer; path text; s public.jl_settings%rowtype;
begin
 if p_project is null then
  select * into s from public.jl_settings where id=1;
  if not s.upload_enabled or not public.jl_password_matches(s.upload_hash,p_common) then raise exception 'upload not authorized'; end if;
  insert into public.jl_projects(edit_hash) values(public.jl_password_hash(p_password)) returning * into j;
 else
  select * into j from public.jl_projects where id=p_project and not deleted for update;
  if not found or not public.jl_password_matches(j.edit_hash,p_password) then raise exception 'edit not authorized'; end if;
 end if;
 select coalesce(max(revision),0)+1 into rev from public.jl_versions where project_id=j.id;
 path:=j.id::text||'/'||v::text||'.bin';
 insert into public.jl_versions(id,project_id,revision,state,info,file_path,file_size,original_filename,grant_hash,grant_expires)
 values(v,j.id,rev,'uploading',p_info,path,p_size,p_filename,encode(extensions.digest(p_grant,'sha256'),'hex'),now()+interval '3 hours');
 return jsonb_build_object('project_id',j.id,'version_id',v,'path',path,'revision',rev);
end $$;

create or replace function public.jl_finalize(p_version uuid,p_grant text,p_thumbnail text default null)
returns jsonb language plpgsql set search_path=pg_catalog,public,extensions,storage as $$
declare v public.jl_versions%rowtype; j public.jl_projects%rowtype; actual bigint; newest int;
begin
 select * into v from public.jl_versions where id=p_version;
 if not found or v.grant_hash<>encode(extensions.digest(p_grant,'sha256'),'hex') or v.grant_expires<now() then raise exception 'invalid upload grant'; end if;
 select * into j from public.jl_projects where id=v.project_id and not deleted for update;
 if not found then raise exception 'project deleted'; end if;
 select * into v from public.jl_versions where id=p_version for update;
 if v.state='pending' or v.state='approved' then return jsonb_build_object('project_id',j.id,'revision',v.revision); end if;
 if v.state<>'uploading' then raise exception 'invalid version'; end if;
 select (metadata->>'size')::bigint into actual from storage.objects where bucket_id='jl-source' and name=v.file_path;
 if actual is null or actual<>v.file_size then raise exception 'file upload incomplete'; end if;
 select max(revision) into newest from public.jl_versions where project_id=j.id and state in('pending','approved','rejected','superseded') and submitted_at is not null;
 if newest is not null and newest>v.revision then raise exception 'newer version exists'; end if;
 update public.jl_versions set state='superseded' where id=j.pending_version and state='pending';
 update public.jl_versions set state='pending',submitted_at=now(),
  thumbnail_path=p_thumbnail,thumb_state=case when p_thumbnail is not null then 'ready' else 'waiting' end
 where id=v.id;
 update public.jl_projects set pending_version=v.id,updated_at=now() where id=j.id;
 return jsonb_build_object('project_id',j.id,'revision',v.revision);
end $$;

create or replace function public.jl_review(p_project uuid,p_version uuid,p_approve boolean,p_note text)
returns void language plpgsql set search_path=pg_catalog,public as $$
declare j public.jl_projects%rowtype; begin
 select * into j from public.jl_projects where id=p_project and not deleted for update;
 if not found or j.pending_version is distinct from p_version then raise exception 'pending version changed'; end if;
 if not exists(select 1 from public.jl_versions where id=p_version and project_id=p_project and state='pending') then raise exception 'not pending'; end if;
 if p_approve then
  update public.jl_versions set state='superseded' where id=j.published_version and state='approved';
  update public.jl_versions set state='approved',approved_at=now(),reviewed_at=now(),review_note=p_note where id=p_version;
  update public.jl_projects set published_version=p_version,pending_version=null,hidden=false,updated_at=now() where id=p_project;
 else
  update public.jl_versions set state='rejected',reviewed_at=now(),review_note=p_note where id=p_version;
  update public.jl_projects set pending_version=null,updated_at=now() where id=p_project;
 end if;
end $$;

-- Public engagement writes check the approved version under a project lock.
create or replace function public.jl_engage(p_project uuid,p_visitor text,p_action text,p_kind text,p_nickname text,p_body text)
returns void language plpgsql set search_path=pg_catalog,public as $$
declare v uuid; begin
 select published_version into v from public.jl_projects where id=p_project and not deleted and not hidden for share;
 if v is null then raise exception 'not published'; end if;
 if p_action='view' then
  insert into public.jl_views(project_id,visitor_hash) values(p_project,p_visitor) on conflict do nothing;
 elsif (select comments_enabled from public.jl_settings where id=1) then
  if p_action='comment' then
   insert into public.jl_comments(project_id,version_id,nickname,kind,body) values(p_project,v,p_nickname,p_kind,p_body);
  elsif p_action='react' then
   insert into public.jl_reactions(project_id,version_id,visitor_hash,kind) values(p_project,v,p_visitor,p_kind) on conflict do nothing;
  else raise exception 'invalid action'; end if;
 else raise exception 'feedback closed'; end if;
end $$;

create or replace function public.jl_counts(p_projects uuid[])
returns table(project_id uuid,views bigint,comments bigint,reactions jsonb)
language sql stable set search_path=pg_catalog,public as $$
 select p.id,(select count(*) from public.jl_views w where w.project_id=p.id),
 (select count(*) from public.jl_comments c where c.project_id=p.id),
 coalesce((select jsonb_object_agg(k,n) from (select kind k,count(*) n from public.jl_reactions r where r.project_id=p.id group by kind) q),'{}'::jsonb)
 from public.jl_projects p where p.id=any(p_projects)
$$;

-- Claim one submitted work, retry stale claims, give up after three attempts.
create or replace function public.jl_claim_thumbnail()
returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare v public.jl_versions%rowtype; begin
 update public.jl_versions set thumb_state='failed' where thumb_attempts>=3 and thumb_state='processing' and thumb_claim_at<now()-interval '10 minutes';
 select x.* into v from public.jl_versions x join public.jl_projects p on p.id=x.project_id
 where not p.deleted and x.state in('pending','approved') and x.thumbnail_path is null and x.thumb_attempts<3
 and (x.thumb_state='waiting' or (x.thumb_state='processing' and x.thumb_claim_at<now()-interval '10 minutes'))
 order by x.submitted_at limit 1 for update of x skip locked;
 if not found then return null; end if;
 update public.jl_versions set thumb_state='processing',thumb_attempts=thumb_attempts+1,thumb_claim=gen_random_uuid(),thumb_claim_at=now()
 where id=v.id returning * into v;
 return jsonb_build_object('id',v.id,'claim',v.thumb_claim,'path',v.file_path);
end $$;

-- Do not grant any RPCs to public browser roles.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on p.pronamespace=n.oid
   where n.nspname='public' and left(p.proname,3)='jl_' loop
   execute 'revoke all on function '||f.sig||' from public, anon, authenticated';
   execute 'grant execute on function '||f.sig||' to service_role';
 end loop;
end $$;
