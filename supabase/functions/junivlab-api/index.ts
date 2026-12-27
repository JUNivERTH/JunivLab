// @ts-nocheck
// All private operations are authorized here; database tables/RPCs deny browser roles.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const URL = Deno.env.get("SUPABASE_URL")!;
const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
const SITE = Deno.env.get("JL_SITE_ORIGIN") || "https://juniverth.github.io";
const OWNER = Deno.env.get("JL_GITHUB_OWNER_ID") || "222746730";
const db = createClient(URL, SECRET, { auth: { persistSession:false, autoRefreshToken:false } });
const source = db.storage.from("jl-source"), thumbs = db.storage.from("jl-thumbs");
const TOPICS = ["힘과 운동","일과 에너지","파동·광학","빛과 방사선","열역학","전자기","양자역학","상대성이론","수학","기타"];
const normalizeTopics = (t:any[]) => [...new Set(t.map(x=>x==="에너지"?"일과 에너지":x))];
const MODES = ["기본모드","게임모드","통합모드"];
const KINDS = ["좋았던 점","개선하면 좋을 점","물리학적 질문","기타 의견"];
const REACTIONS = ["understand","fun","creative","physics","support"];
const VCOLS = "id,project_id,revision,state,info,file_path,file_size,original_filename,created_at,submitted_at,approved_at,reviewed_at,review_note,thumbnail_path,thumb_state,thumb_attempts";
const PCOLS = "id,created_at,updated_at,published_version,pending_version,hidden,deleted,featured_order,pinned_at";
const idRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Fail extends Error { constructor(msg:string,public status=400){super(msg)} }
function must(ok:unknown,msg="입력값을 확인해 주세요.",status=400){if(!ok)throw new Fail(msg,status)}
function uuid(v:unknown){must(typeof v==="string"&&idRE.test(v),"잘못된 작품 번호입니다.");return String(v)}
function str(v:unknown,max:number,required=false){must(v===undefined||v===null||typeof v==="string");const s=String(v??"").trim();must(s.length<=max&&(!required||s.length>0),"입력 길이를 확인해 주세요.");return s}
function pw(v:unknown,create=false){const s=typeof v==="string"?v:"";const n=new TextEncoder().encode(s).length;must(n>=(create?6:1)&&n<=72,"비밀번호는 6자 이상, 영문 기준 72바이트 이하여야 합니다.");return s}
function info(v:any){
 must(v&&typeof v==="object"&&!Array.isArray(v));
 const year=Number(v.school_year), mode=str(v.mode,20,true);
 must(Number.isInteger(year)&&year>=2000&&year<=2100,"학년도를 확인해 주세요.");
 must(MODES.includes(mode),"시뮬레이션 유형을 선택해 주세요.");
 must(Array.isArray(v.topics)&&v.topics.length>=1&&v.topics.length<=TOPICS.length&&normalizeTopics(v.topics).every((t:any)=>TOPICS.includes(t)),"물리학 분야를 선택해 주세요.");
 must(Array.isArray(v.members)&&v.members.length>=1&&v.members.length<=30,"제작자 정보를 확인해 주세요.");
 const members=v.members.map((m:any)=>{must(m&&typeof m==="object");const grade=Number(m.grade),room=Number(m.room);must(Number.isInteger(grade)&&grade>=1&&grade<=3&&Number.isInteger(room)&&room>=1&&room<=30,"학년·반을 확인해 주세요.");const number=m.number==null||m.number===""?null:Number(m.number);must(number===null||((typeof m.number==="number"||typeof m.number==="string"&&/^\d{1,2}$/.test(m.number))&&Number.isInteger(number)&&number>=1&&number<=99),"번호를 1~99 사이로 입력하세요.");return{grade,room,number,name:str(m.name,50,true)}});
 return {school_year:year, members, mode, topics:normalizeTopics(v.topics), title:str(v.title,150,true), concept:str(v.concept,6000),intent:str(v.intent,6000),description:str(v.description,10000),instructions:str(v.instructions,6000)};
}
function mask(name:string){const c=Array.from(name.replace(/\s/g,""));return c.length<=1?"0":c.length===2?c[0]+"0":c[0]+"0".repeat(c.length-2)+c.at(-1)}
function safeInfo(v:any){
 const names=v.members.map((m:any)=>m.name).filter(Boolean).sort((a:string,b:string)=>b.length-a.length);
 const clean=(s:any)=>{let t=String(s??"");for(const n of names)if(n.length>1)t=t.split(n).join(mask(n));return t};
 // Titles are not names: preserve the approved title verbatim. Private member fields never enter this response.
 return {title:String(v.title??""),mode:v.mode,topics:normalizeTopics(v.topics),names:v.members.map((m:any)=>mask(m.name)),concept:clean(v.concept),intent:clean(v.intent),description:clean(v.description),instructions:clean(v.instructions)}
}
function unwrap(r:any){if(r.error)throw new Error(r.error.message||"database error");return r.data}
async function rpc(name:string,args:any={}){return unwrap(await db.rpc(name,args))}
async function hmac(s:string){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(Deno.env.get("JL_RATE_SECRET")||SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,"0")).join("")}
function ip(req:Request){return (req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")?.split(",").at(-1)||"unknown").trim().slice(0,128)}
async function limit(req:Request,group:string,max:number,seconds:number, suffix=""){const key=await hmac("rate:"+group+":"+ip(req)+":"+suffix);must(await rpc("jl_rate_check",{p_key:key,p_limit:max,p_seconds:seconds}),"요청이 너무 많습니다. 잠시 후 다시 시도하세요.",429)}
async function settings(){return unwrap(await db.from("jl_settings").select("upload_enabled,comments_enabled,upload_hash").eq("id",1).single())}
async function project(id:string,publicOnly=false){
 let q=db.from("jl_projects").select(PCOLS).eq("id",id).eq("deleted",false);
 if(publicOnly)q=q.eq("hidden",false).not("published_version","is",null);
 const p=unwrap(await q.maybeSingle());must(p,"등록되었거나 공개된 작품을 찾을 수 없습니다.",404);return p;
}
async function version(id:string){const v=unwrap(await db.from("jl_versions").select(VCOLS).eq("id",id).maybeSingle());must(v,"버전을 찾을 수 없습니다.",404);return v}
async function checkEdit(id:string,password:string){const p=unwrap(await db.from("jl_projects").select("edit_hash,deleted").eq("id",id).maybeSingle());must(p&&!p.deleted&&await rpc("jl_password_matches",{p_hash:p.edit_hash,p_password:password}),"작품 번호 또는 비밀번호가 올바르지 않습니다.",403)}
async function checkCommon(password:string){const s=await settings();must(s.upload_enabled,"현재 신규 작품 등록 기간이 아닙니다.",403);must(s.upload_hash&&await rpc("jl_password_matches",{p_hash:s.upload_hash,p_password:password}),"수업용 비밀번호가 올바르지 않습니다.",403)}
async function latest(id:string){return unwrap(await db.from("jl_versions").select(VCOLS).eq("project_id",id).not("submitted_at","is",null).order("revision",{ascending:false}).limit(1).maybeSingle())}
async function fileUrl(path:string){return unwrap(await source.createSignedUrl(path,300,{download:"simulation.html"})).signedUrl}
async function thumbUrls(paths:string[]){
 const unique=[...new Set(paths.filter(Boolean))]; if(!unique.length)return {};
 const r=unwrap(await thumbs.createSignedUrls(unique,900));return Object.fromEntries(r.filter((x:any)=>x.signedUrl).map((x:any)=>[x.path,x.signedUrl]));
}
async function counts(ids:string[]){return ids.length?Object.fromEntries((await rpc("jl_counts",{p_projects:ids})).map((r:any)=>[r.project_id,{views:r.views,comments:r.comments,reactions:r.reactions}])):{}}
async function imageUpload(b64:any,ver:string){
 if(!b64)return null;
 must(typeof b64==="string"&&b64.length<=900000,"대표 이미지가 너무 큽니다.");
 let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0))}catch{throw new Fail("대표 이미지가 올바르지 않습니다.")}
 // Only actual PNG magic; browser/worker re-encodes into PNG, never SVG.
 must(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n),"대표 이미지는 PNG이어야 합니다.");
 const dim=new DataView(bytes.buffer);must(dim.getUint32(16)>0&&dim.getUint32(16)<=1600&&dim.getUint32(20)>0&&dim.getUint32(20)<=1600,"대표 이미지의 크기가 올바르지 않습니다.");
 const path=ver+"/"+crypto.randomUUID()+".png";
 unwrap(await thumbs.upload(path,bytes,{contentType:"image/png",upsert:false}));
 return path;
}
async function getVersions(ids:string[]){if(!ids.length)return [];return unwrap(await db.from("jl_versions").select(VCOLS).in("id",ids))}
async function admin(req:Request){
 const t=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"")||"";
 must(t,"GitHub 로그인이 필요합니다.",401);
 const {data,error}=await db.auth.getUser(t);
 must(!error&&data.user?.identities?.some((i:any)=>i.provider==="github"&&String(i.provider_id??i.id)===OWNER),"관리자 계정이 아닙니다.",403);
}
async function worker(req:Request){const key=Deno.env.get("JL_THUMB_WORKER_SECRET");must(key&&req.headers.get("x-worker-secret")===key,"워커 인증 실패",403)}
// These helpers are called only after checking the project is publicly visible.
async function commentPage(id:string,n=0){
 const size=50;
 const rows=unwrap(await db.from("jl_comments").select("id,nickname,kind,body,created_at").eq("project_id",id).order("created_at",{ascending:false}).order("id").range(n*size,(n+1)*size-1));
 return {items:rows,more:rows.length===size};
}
async function visitorReactions(id:string,visitor:string){
 return unwrap(await db.from("jl_reactions").select("kind").eq("project_id",id).eq("visitor_hash",await hmac("visitor:"+visitor))).map((r:any)=>r.kind);
}
async function publicFeedback(id:string,visitor:string){
 const [comments,reactions]=await Promise.all([commentPage(id),visitorReactions(id,visitor)]);
 return {comments,my_reactions:reactions};
}
function page(n:any){const v=Number(n||0);must(Number.isInteger(v)&&v>=0&&v<10000);return v}

async function dispatch(req:Request,a:any){
 const action=str(a.action,40,true);
 if(action==="health")return {configured:true,member_number:true,categories_v2:true,thumbnail_v2:true,feedback_snapshot:true,title_verbatim:true,placement_v2:true,upload_enabled:(await settings()).upload_enabled};
 if(action==="list"){
  const n=page(a.page), size=48;
  const rows=unwrap(await db.from("jl_projects").select(PCOLS).eq("hidden",false).eq("deleted",false).not("published_version","is",null).order("pinned_at",{ascending:false,nullsFirst:false}).order("featured_order",{ascending:true,nullsFirst:false}).order("created_at",{ascending:false}).order("id",{ascending:true}).range(n*size,(n+1)*size-1));
  const [vs,c]=await Promise.all([getVersions(rows.map((p:any)=>p.published_version)),counts(rows.map((p:any)=>p.id))]), m=new Map(vs.map((v:any)=>[v.id,v]));
  const imgs=await thumbUrls(vs.map((v:any)=>v.thumbnail_path));
  return {items:rows.filter((p:any)=>m.has(p.published_version)).map((p:any)=>{const v:any=m.get(p.published_version);return{id:p.id,info:safeInfo(v.info),revision:v.revision,published_at:v.approved_at,featured_order:p.featured_order,pinned_at:p.pinned_at??null,thumbnail:imgs[v.thumbnail_path]||null,counts:c[p.id]}}),more:rows.length===size};
 }
 if(action==="detail"){
  const p=await project(uuid(a.id),true);
  const visitor=a.visitor?uuid(a.visitor):null;
  const [v,c,s,f]=await Promise.all([version(p.published_version),counts([p.id]),settings(),visitor?publicFeedback(p.id,visitor):Promise.resolve(null)]);
  return {id:p.id,info:safeInfo(v.info),revision:v.revision,version_id:v.id,published_at:v.approved_at,featured_order:p.featured_order,pinned_at:p.pinned_at??null,counts:c[p.id],feedback_open:s.comments_enabled,...(f?{feedback:f}:{}),...(a.include_file?{file_url:await fileUrl(v.file_path)}:{})};
 }
 if(action==="feedback_snapshot"){
  const p=await project(uuid(a.id),true),visitor=uuid(a.visitor);
  const [c,s,f]=await Promise.all([counts([p.id]),settings(),publicFeedback(p.id,visitor)]);
  return {version_id:p.published_version,counts:c[p.id],feedback_open:s.comments_enabled,feedback:f};
 }
 if(action==="public_file"){const p=await project(uuid(a.id),true);return{url:await fileUrl((await version(p.published_version)).file_path)}}
 if(action==="comments"){
  const p=await project(uuid(a.id),true);return commentPage(p.id,page(a.page));
 }
 if(["comment","react","view"].includes(action)){
  const id=uuid(a.id),visitor=uuid(a.visitor),hash=await hmac("visitor:"+visitor);
  await limit(req,action,action==="view"?1800:action==="react"?1200:600,300);
  await limit(req,action+"-visitor",action==="view"?100:action==="react"?50:8,60,visitor);
  const kind=action==="comment"?str(a.kind,30,true):action==="react"?str(a.kind,20,true):"";
  if(action==="comment")must(KINDS.includes(kind),"피드백 유형을 확인해 주세요.");
  if(action==="react")must(REACTIONS.includes(kind),"반응 유형을 확인해 주세요.");
  await rpc("jl_engage",{p_project:id,p_visitor:hash,p_action:action,p_kind:kind,p_nickname:action==="comment"?str(a.nickname,30)||"방문자":"",p_body:action==="comment"?str(a.body,2000,true):""});
  return{counts:(await counts([id]))[id]};
 }
 if(action==="my_reactions"){
  const p=await project(uuid(a.id),true);
  return{items:await visitorReactions(p.id,uuid(a.visitor))};
 }
 if(action==="upload_unlock"){await limit(req,"common-pw",400,300);await checkCommon(pw(a.password));return{ok:true}}
 if(action==="edit_unlock"){
  const id=uuid(a.id);await limit(req,"edit-ip",45,300);await limit(req,"edit-project",12,300,id);must(await rpc("jl_rate_check",{p_key:await hmac("edit-project-global:"+id),p_limit:35,p_seconds:300}),"잠시 후 다시 시도하세요.",429);
  await checkEdit(id,pw(a.password));const [p,v]=await Promise.all([project(id),latest(id)]);must(v,"제출된 버전이 없습니다.",404);
  return{project_id:p.id,info:v.info,revision:v.revision,state:v.state,review_note:v.review_note,filename:v.original_filename,published:!!p.published_version};
 }
 if(action==="reserve"){
  await limit(req,"reserve",400,300);
  const projectId=a.id?uuid(a.id):null, password=pw(a.password,!projectId),common=projectId?"":pw(a.common_password),data=info(a.info);
  if(!projectId)must(data.members.every((m:any)=>m.number!==null),"모든 제작자의 번호를 입력하세요.");
  if(projectId){await limit(req,"edit-reserve",10,300,projectId);must(await rpc("jl_rate_check",{p_key:await hmac("edit-project-global:"+projectId),p_limit:35,p_seconds:300}),"잠시 후 다시 시도하세요.",429);await checkEdit(projectId,password)}else await checkCommon(common);
  let old:any=null, filename:string, size:number;
  if(projectId&&!a.file){old=await latest(projectId);must(old,"기존 파일이 없습니다.");filename=old.original_filename;size=old.file_size}
  else {must(a.file&&typeof a.file==="object","HTML 파일을 선택해 주세요.");filename=str(a.file.name,255,true);must(/\.html?$/i.test(filename),"HTML 파일만 등록할 수 있습니다.");size=Number(a.file.size);must(Number.isSafeInteger(size)&&size>0,"올바른 파일을 선택해 주세요.")}
  const grant=crypto.randomUUID()+crypto.randomUUID();
  const r=await rpc("jl_reserve",{p_project:projectId,p_password:password,p_common:common,p_info:data,p_filename:filename,p_size:size,p_grant:grant});
  let signed:any=null;
  if(old)unwrap(await source.copy(old.file_path,r.path));else signed=unwrap(await source.createSignedUploadUrl(r.path,{upsert:false}));
  return {...r,grant,upload_url:signed?.signedUrl||null,upload_token:signed?.token||null,copied:!!old};
 }
 if(action==="finalize"){
  const vid=uuid(a.version_id),grant=str(a.grant,100,true);
  // Validate the one-time upload grant before accepting optional image.
  const v=unwrap(await db.from("jl_versions").select("id,grant_hash,grant_expires,state,thumbnail_path").eq("id",vid).maybeSingle());
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(grant)))).map(x=>x.toString(16).padStart(2,"0")).join("");
  must(v&&v.grant_hash===sha&&Date.parse(v.grant_expires)>Date.now(),"업로드 인증이 만료되었습니다.",403);
  let image:string|null=null;
  try{
   if(v.state==="uploading"&&a.thumbnail)image=await imageUpload(a.thumbnail,vid);
   return await rpc("jl_finalize",{p_version:vid,p_grant:grant,p_thumbnail:image});
  }catch(e){if(image)await thumbs.remove([image]);throw e}
 }
 if(action.startsWith("worker_")){
  await worker(req);
  if(action==="worker_claim"){const job=await rpc("jl_claim_thumbnail");return job?{job:{...job,url:await fileUrl(job.path)}}:{job:null}}
  if(action==="worker_finish"){
   const id=uuid(a.id),claim=uuid(a.claim);
   const v=unwrap(await db.from("jl_versions").select("id,thumb_claim,thumb_state,thumb_attempts").eq("id",id).maybeSingle());
   must(v&&v.thumb_claim===claim&&v.thumb_state==="processing","캡처 작업이 만료되었습니다.",409);
   const path=a.thumbnail?await imageUpload(a.thumbnail,id):null;
   const result=await db.from("jl_versions").update(path?{thumb_state:"ready",thumbnail_path:path,thumb_claim:null}:{thumb_state:v.thumb_attempts>=3?"failed":"waiting",thumb_claim:null}).eq("id",id).eq("thumb_claim",claim).eq("thumb_state","processing").select("id");
   if(result.error||!result.data?.length){if(path)await thumbs.remove([path]);throw new Fail("캡처 작업이 변경되었습니다.",409)}
   return{ok:true};
  }
  throw new Fail("잘못된 요청입니다.",404);
 }
 if(action.startsWith("admin_")){
  await admin(req);
  if(action==="admin_me"){const s=await settings();return{ok:true,upload_enabled:s.upload_enabled,comments_enabled:s.comments_enabled,has_password:!!s.upload_hash}}
  if(action==="admin_settings"){
   const patch:any={updated_at:new Date().toISOString()};
   if(typeof a.upload_enabled==="boolean")patch.upload_enabled=a.upload_enabled;
   if(typeof a.comments_enabled==="boolean")patch.comments_enabled=a.comments_enabled;
   if(a.common_password)patch.upload_hash=await rpc("jl_password_hash",{p_password:pw(a.common_password,true)});
   if(patch.upload_enabled){const s=await settings();must(patch.upload_hash||s.upload_hash,"먼저 공통 비밀번호를 설정하세요.")}
   unwrap(await db.from("jl_settings").update(patch).eq("id",1));return{ok:true};
  }
  if(action==="admin_list"){
   const n=page(a.page),size=48,ps=unwrap(await db.from("jl_projects").select(PCOLS).eq("deleted",false).order("updated_at",{ascending:false}).order("id",{ascending:true}).range(n*size,(n+1)*size-1));
   const ids=ps.map((p:any)=>p.id);let vs:any[]=[];
   if(ids.length)for(let i=0;;i++){const chunk=unwrap(await db.from("jl_versions").select(VCOLS).in("project_id",ids).not("submitted_at","is",null).order("revision",{ascending:false}).order("id").range(i*500,(i+1)*500-1));vs.push(...chunk);if(chunk.length<500)break}
   const c=await counts(ids);
   return{items:ps.map((p:any)=>{const versions=vs.filter((v:any)=>v.project_id===p.id);return{...p,latest:versions[0]||null,published:versions.find((v:any)=>v.id===p.published_version)||null,pending:versions.find((v:any)=>v.id===p.pending_version)||null,counts:c[p.id]}}).filter((p:any)=>p.latest),more:ps.length===size};
  }
  if(action==="admin_versions"){const p=await project(uuid(a.id));return{items:unwrap(await db.from("jl_versions").select(VCOLS).eq("project_id",p.id).not("submitted_at","is",null).order("revision",{ascending:false}))}}
  if(action==="admin_file"){const v=await version(uuid(a.version_id));await project(v.project_id);must(v.submitted_at,"아직 제출되지 않은 파일입니다.");return{url:await fileUrl(v.file_path)}}
  if(action==="admin_review"){await rpc("jl_review",{p_project:uuid(a.id),p_version:uuid(a.version_id),p_approve:a.approve===true,p_note:str(a.note,4000)});return{ok:true}}
  if(action==="admin_update"){
   const v=await version(uuid(a.version_id));await project(v.project_id);must(v.submitted_at,"제출되지 않은 버전입니다.");
   const patch:any={info:info(a.info)};
   if(a.thumbnail){const path=await imageUpload(a.thumbnail,v.id);patch.thumbnail_path=path;patch.thumb_state="ready";patch.thumb_claim=null}
   unwrap(await db.from("jl_versions").update(patch).eq("id",v.id));
   if(patch.thumbnail_path&&v.thumbnail_path)await thumbs.remove([v.thumbnail_path]);
   return{ok:true};
  }
  // Independent, idempotent recommendation and pin controls.
  if(action==="admin_placement"){
   const id=uuid(a.id),p=await project(id),patch:any={};
   must(typeof a.recommended==="boolean"||typeof a.pinned==="boolean","추천 또는 고정 상태를 지정하세요.");
   if(a.recommended===true||a.pinned===true)must(p.published_version&&!p.hidden,"공개 중인 작품만 추천하거나 고정할 수 있습니다.");
   if(typeof a.recommended==="boolean")patch.featured_order=a.recommended?(p.featured_order??1):null;
   if(typeof a.pinned==="boolean")patch.pinned_at=a.pinned?(p.pinned_at??new Date().toISOString()):null;
   const saved=unwrap(await db.from("jl_projects").update(patch).eq("id",id).eq("deleted",false).select("featured_order,pinned_at").single());
   return{ok:true,...saved};
  }
  if(action==="admin_feature"){
   const id=uuid(a.id),p=await project(id),order=a.order===null?null:Number(a.order);
   must(order===null||(Number.isInteger(order)&&order>=1&&order<=999&&p.published_version&&!p.hidden),"게시된 작품에 1~999 순서를 지정하세요.");
   unwrap(await db.from("jl_projects").update({featured_order:order}).eq("id",id));return{ok:true}
  }
  if(action==="admin_hide"){const id=uuid(a.id);await project(id);must(typeof a.hidden==="boolean");unwrap(await db.from("jl_projects").update({hidden:a.hidden}).eq("id",id));return{ok:true}}
  if(action==="admin_reset_password"){const id=uuid(a.id);await project(id);unwrap(await db.from("jl_projects").update({edit_hash:await rpc("jl_password_hash",{p_password:pw(a.password,true)})}).eq("id",id));return{ok:true}}
  if(action==="admin_thumbnail"){
   const v=await version(uuid(a.version_id));await project(v.project_id);must(v.submitted_at,"제출되지 않은 버전입니다.");must(!v.thumbnail_path,"대표 이미지가 이미 있습니다.",409);
   const path=await imageUpload(a.thumbnail,v.id);must(path,"대표 이미지가 필요합니다.");
   const r=await db.from("jl_versions").update({thumbnail_path:path,thumb_state:"ready",thumb_claim:null}).eq("id",v.id).is("thumbnail_path",null).select("id");
   if(r.error||!r.data?.length){await thumbs.remove([path]);throw new Fail("대표 이미지가 이미 변경되었습니다.",409)}return{ok:true};
  }
  if(action==="admin_retry_thumbnail"){const v=await version(uuid(a.version_id));await project(v.project_id);must(v.submitted_at&&!v.thumbnail_path,"대표 이미지가 이미 있습니다.");unwrap(await db.from("jl_versions").update({thumb_state:"waiting",thumb_attempts:0,thumb_claim:null}).eq("id",v.id));return{ok:true}}
  if(action==="admin_remove_comment"){unwrap(await db.from("jl_comments").delete().eq("id",uuid(a.comment_id)));return{ok:true}}
  if(action==="admin_remove_reaction"){unwrap(await db.from("jl_reactions").delete().eq("id",uuid(a.reaction_id)));return{ok:true}}
  if(action==="admin_delete"){
   const id=uuid(a.id);const p=unwrap(await db.from("jl_projects").select("id").eq("id",id).maybeSingle());must(p,"작품을 찾을 수 없습니다.",404);
   // Hide immediately. Keep the DB row if object deletion fails, so deletion can be retried.
   unwrap(await db.from("jl_projects").update({hidden:true,deleted:true}).eq("id",id));
   const vs=unwrap(await db.from("jl_versions").select("file_path,thumbnail_path").eq("project_id",id));
   for(const [bucket,key] of [[source,"file_path"],[thumbs,"thumbnail_path"]] as any){const paths=vs.map((v:any)=>v[key]).filter(Boolean);if(paths.length)unwrap(await bucket.remove(paths))}
   unwrap(await db.from("jl_projects").delete().eq("id",id));return{ok:true}
  }
  if(action==="admin_cleanup"){
   const cutoff=new Date(Date.now()-24*3600*1000).toISOString();
   const stale=unwrap(await db.from("jl_versions").select("id,project_id,file_path,thumbnail_path").eq("state","uploading").lt("grant_expires",cutoff).limit(100));
   for(const v of stale){
    unwrap(await source.remove([v.file_path]));if(v.thumbnail_path)unwrap(await thumbs.remove([v.thumbnail_path]));
    unwrap(await db.from("jl_versions").delete().eq("id",v.id).eq("state","uploading"));
   }
   await db.from("jl_rate").delete().lt("started_at",cutoff);
   const old=unwrap(await db.from("jl_projects").select("id").is("published_version",null).is("pending_version",null).lt("created_at",cutoff).limit(100));
   for(const p of old){const res=await db.from("jl_versions").select("id",{count:"exact",head:true}).eq("project_id",p.id);if(res.count===0)await db.from("jl_projects").delete().eq("id",p.id)}
   const deleted=unwrap(await db.from("jl_projects").select("id").eq("deleted",true).limit(100));
   for(const p of deleted){const vs=unwrap(await db.from("jl_versions").select("file_path,thumbnail_path").eq("project_id",p.id));for(const [bucket,key] of [[source,"file_path"],[thumbs,"thumbnail_path"]] as any){const paths=vs.map((v:any)=>v[key]).filter(Boolean);if(paths.length)unwrap(await bucket.remove(paths))}unwrap(await db.from("jl_projects").delete().eq("id",p.id))}
   return{removed:stale.length,deleted:deleted.length};
  }
  if(action==="admin_export"){
   const p=await project(uuid(a.id)),vs=unwrap(await db.from("jl_versions").select(VCOLS).eq("project_id",p.id).not("submitted_at","is",null).order("revision",{ascending:false}));
   const all=async(table:string,cols:string)=>{let out:any[]=[];for(let i=0;;i++){const rows=unwrap(await db.from(table).select(cols).eq("project_id",p.id).order("created_at",{ascending:true}).order("id").range(i*500,(i+1)*500-1));out.push(...rows);if(rows.length<500)break;}return out};
   const [comments,reactions,urls,c]=await Promise.all([all("jl_comments","id,version_id,nickname,kind,body,created_at"),all("jl_reactions","id,version_id,kind,created_at"),thumbUrls(vs.map((v:any)=>v.thumbnail_path)),counts([p.id])]);
   return{project:p,versions:vs.map((v:any)=>({...v,thumbnail:urls[v.thumbnail_path]||null})),comments,reactions,counts:c[p.id]};
  }
  throw new Fail("잘못된 관리자 요청입니다.",404);
 }
 throw new Fail("지원하지 않는 요청입니다.",404);
}

Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")||"";
 const cors={"Access-Control-Allow-Origin":SITE,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info,x-worker-secret","Access-Control-Allow-Methods":"POST,OPTIONS","Access-Control-Max-Age":"600","Vary":"Origin","Cache-Control":"no-store"};
 const respond=(obj:any,status=200)=>new Response(JSON.stringify(obj),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8","X-Content-Type-Options":"nosniff"}});
 if(origin&&origin!==SITE)return respond({error:"허용되지 않은 출처입니다."},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return respond({error:"POST only"},405);
 try{const t=await req.text();must(t.length<=1500000,"요청 크기가 너무 큽니다.",413);let a:any;try{a=JSON.parse(t)}catch{throw new Fail("잘못된 요청입니다.")}must(a&&typeof a==="object"&&!Array.isArray(a));return respond(await dispatch(req,a));}
 catch(e){if(e instanceof Fail)return respond({error:e.message},e.status);console.error("JunivLab operation failed",e instanceof Error?e.message:"unknown");return respond({error:"요청을 완료하지 못했습니다. 입력과 설정을 확인한 뒤 다시 시도하세요."},500)}
});
