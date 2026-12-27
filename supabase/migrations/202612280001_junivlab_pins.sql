-- Add independent top pins; existing numeric recommendations remain recommended.
-- No student data is changed; existing RLS and grants are unchanged.
alter table public.jl_projects add column if not exists pinned_at timestamptz;
notify pgrst, 'reload schema';
