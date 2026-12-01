-- READ-ONLY post-approval verification. Metadata and aggregate counts only.
select interiors_vr_enabled from public.settings where id=1;
select p.proname, p.prosecdef as security_definer,
  has_function_privilege('anon',p.oid,'execute') as anon_execute,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('get_public_vr_project','get_public_vr_scenes','get_public_vr_appointments');
select c.relname,c.relrowsecurity,
  has_table_privilege('anon',c.oid,'select') as anon_select
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('projects','project_files','vr_scenes','vr_appointments');
select tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where schemaname='public' and policyname like 'dnevni_%';
select conname,convalidated from pg_constraint where conname='dnevni_public_vr_disabled';
select pg_get_functiondef('public.is_admin()'::regprocedure);
select count(*) as verified_admin_factors from auth.mfa_factors f join public.admin_users a on a.user_id=f.user_id where f.status='verified';
select (select count(*) from public.projects where wants_vr) as vr_projects,
       (select count(*) from public.vr_scenes) as scenes,
       (select count(*) from public.vr_appointments) as appointments;
