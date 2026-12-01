-- LOCAL SYNTHETIC DATA ONLY.
insert into public.projects(id,title,user_type,wants_vr) values
('11111111-1111-4111-8111-111111111111','Local VR','client',true),
('22222222-2222-4222-8222-222222222222','Other project','client',true),
('33333333-3333-4333-8333-333333333333','No VR','client',false);
insert into public.vr_scenes(id,project_id,scene_type,title,webxr_url,notes) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','webxr_scene','Local scene','https://example.invalid/scene','PRIVATE');
insert into public.vr_appointments(vr_scene_id,scheduled_at,status,vr_link,client_email) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now(),'scheduled','https://example.invalid/meeting','private@example.invalid'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now(),'cancelled','https://example.invalid/cancelled','private@example.invalid');

select t.as_anon();
select t.ok((select count(*)=0 from public.get_public_vr_project('11111111-1111-4111-8111-111111111111')), 'Unissued project denied');
select t.ok((select count(*)=0 from public.get_public_vr_scenes('11111111-1111-4111-8111-111111111111')), 'Unissued scene denied');
select t.ok((select count(*)=0 from public.get_public_vr_appointments('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')), 'Unissued appointment denied');
select t.fails($q$select public.admin_renew_vr_public_link('11111111-1111-4111-8111-111111111111')$q$, 'permission denied', 'Anon cannot issue');
select t.as_user();
select t.fails($q$select public.admin_renew_vr_public_link('11111111-1111-4111-8111-111111111111')$q$, 'admin_required', 'Nonadmin cannot issue');
select t.ok((select count(*)=0 from public.projects), 'Nonadmin cannot read private projects');
select t.as_admin();
set timezone = 'Europe/Zagreb';
select t.ok(public.admin_renew_vr_public_link('11111111-1111-4111-8111-111111111111') = statement_timestamp()+interval '1 month', 'Admin issues exactly one calendar month');
select t.ok((select vr_public_link_expires_at is null from public.projects where id='22222222-2222-4222-8222-222222222222'), 'Issuing leaves other project unchanged');
select t.fails($q$select public.admin_renew_vr_public_link('33333333-3333-4333-8333-333333333333')$q$, 'vr_project_not_available', 'Cannot issue nonVR project');
select t.fails($q$select public.admin_renew_vr_public_link('44444444-4444-4444-8444-444444444444')$q$, 'vr_project_not_available', 'Cannot issue missing project');
select t.as_anon();
select t.ok((select count(*)=1 from public.get_public_vr_project('11111111-1111-4111-8111-111111111111')), 'Active project available');
select t.ok((select count(*)=1 from public.get_public_vr_scenes('11111111-1111-4111-8111-111111111111')), 'Active scene available');
select t.ok((select count(*)=1 from public.get_public_vr_appointments('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')), 'Only scheduled appointment available');
select t.ok(not (select to_jsonb(p) ? 'notes' from public.get_public_vr_scenes('11111111-1111-4111-8111-111111111111') p), 'Scene output omits private notes');
select t.ok(not (select to_jsonb(p) ? 'client_email' from public.get_public_vr_appointments('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') p), 'Appointment output omits contacts');
select t.as_postgres();
update public.projects set vr_public_link_expires_at=statement_timestamp() where id='11111111-1111-4111-8111-111111111111';
select t.as_anon();
select t.ok((select count(*)=0 from public.get_public_vr_project('11111111-1111-4111-8111-111111111111')), 'Expired project denied');
select t.ok((select count(*)=0 from public.get_public_vr_scenes('11111111-1111-4111-8111-111111111111')), 'Expired scene direct RPC denied');
select t.ok((select count(*)=0 from public.get_public_vr_appointments('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')), 'Expired appointment direct RPC denied');
select t.as_user();
select t.ok((select count(*)=0 from public.get_public_vr_scenes('11111111-1111-4111-8111-111111111111')), 'Signed-in nonadmin also denied expired data');
select t.as_admin();
select public.admin_renew_vr_public_link('11111111-1111-4111-8111-111111111111');
select t.as_anon();
select t.ok((select count(*)=1 from public.get_public_vr_project('11111111-1111-4111-8111-111111111111')), 'Admin renewal restores public access');
select t.as_postgres();
select t.ok((select prosecdef=false from pg_proc where oid='public.admin_renew_vr_public_link(uuid)'::regprocedure), 'Renewal preserves invoker RLS');
select t.ok((select count(*)=3 from public.projects), 'No business project deleted');
select t.ok(timestamptz '2028-01-31 10:00 Europe/Zagreb' + interval '1 month' = timestamptz '2028-02-29 10:00 Europe/Zagreb', 'Calendar month handles leap-year month end');
select t.ok(timestamptz '2027-03-15 10:00 Europe/Zagreb' + interval '1 month' = timestamptz '2027-04-15 10:00 Europe/Zagreb', 'Calendar month preserves Zagreb local time across DST');
select 'VR_EXPIRY_TEST_DONE';
