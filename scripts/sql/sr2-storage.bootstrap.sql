-- Minimal Storage database contract; exercises PostgreSQL RLS, not HTTP Storage.
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text not null, metadata jsonb, unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;
create policy project_files_anon_insert on storage.objects for insert to anon with check(bucket_id='project-files');
create policy project_files_admin_select on storage.objects for select to authenticated using(bucket_id='project-files' and public.is_admin());
create policy project_files_admin_delete on storage.objects for delete to authenticated using(bucket_id='project-files' and public.is_admin());
create policy project_files_admin_insert on storage.objects for insert to authenticated with check(bucket_id='project-files' and public.is_admin());
insert into storage.buckets values ('project-files','project-files',false,20971520,array['image/jpeg','image/png','application/pdf']);
