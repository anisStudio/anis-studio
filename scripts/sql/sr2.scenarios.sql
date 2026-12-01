-- Pick distinct open future workdays so the switch matrix does not land on Christmas.
-- This fixture uses the real closure logic; holiday behavior is tested in the booking suite.
create function t.open_booking_start(p_rank integer) returns timestamptz
language sql stable security definer as $$
  select starts_at from (
    select ((current_date + d)::timestamp + interval '10 hours') at time zone 'Europe/Zagreb' as starts_at
    from generate_series(2,85) d
    where extract(isodow from current_date + d) between 1 and 5
  ) days
  where not public.booking_interval_is_closed('lrc',starts_at,starts_at+interval '1 hour')
    and not public.booking_interval_is_closed('interiors',starts_at,starts_at+interval '1 hour')
    and not public.booking_interval_is_closed('web_atelier',starts_at,starts_at+interval '1 hour')
  order by starts_at offset (p_rank-1) limit 1;
$$;
select t.as_admin();
insert into public.clients(name,email) values('Existing Client','existing-client@example.invalid') returning id as existing_client \gset
insert into public.carpenters(company_name,contact_name,email) values('Existing Company','Existing Contact','existing-carpenter@example.invalid') returning id as existing_carpenter \gset
select t.as_postgres();
select t.as_postgres();
update public.department_monthly_capacity_settings set max_accepted_projects=50;
create function t.mk_inquiry() returns uuid language sql as $$
  select (public.create_public_web_atelier_inquiry(
    gen_random_uuid(), 'hr', 'pro', 'Synthetic User', 'synthetic@example.invalid', null, null, null,
    array['Web shop'], null, array['Dobiti upite (leadove)'], null, null, null, null,
    array['Minimalistički'], null, null, array['Blog / novosti'], null, null,
    '1000-3000', null::date, null, 'email', null, 'Opis projekta za lokalni test.'
  )->>'inquiry_id')::uuid
$$;
select t.as_postgres(); update public.settings set lrc_public_visible=false, interiors_public_visible=false, web_atelier_public_visible=false where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-anon-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 0 anon web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 0 anon contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 0 anon contact:lrc deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 0 anon contact:interiors deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 0 anon contact:web_atelier deny');
select t.fails($q$select public.find_or_create_client('Synthetic User','0-anon-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 0 anon client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','0-anon-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 0 anon carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 0 anon client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 0 anon carpenter project denied');
select t.as_user();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-user-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 0 user web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 0 user contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 0 user contact:lrc deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 0 user contact:interiors deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','0-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 0 user contact:web_atelier deny');
select t.fails($q$select public.find_or_create_client('Synthetic User','0-user-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 0 user client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','0-user-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 0 user carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 0 user client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 0 user carpenter project denied');
select t.as_postgres();
select t.fails($q$select t.mk_inquiry()$q$,'department_unavailable','matrix 0 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(2), t.open_booking_start(2)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('lrc',%L::uuid,'Synthetic User','0-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-0-lrc')$q$, :'slot'), 'department_unavailable', 'matrix 0 service booking lrc denied');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(3), t.open_booking_start(3)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('interiors',%L::uuid,'Synthetic User','0-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-0-interiors')$q$, :'slot'), 'department_unavailable', 'matrix 0 service booking interiors denied');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(4), t.open_booking_start(4)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('web_atelier',%L::uuid,'Synthetic User','0-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-0-web_atelier')$q$, :'slot'), 'department_unavailable', 'matrix 0 service booking web_atelier denied');
select t.as_postgres(); update public.settings set lrc_public_visible=true, interiors_public_visible=false, web_atelier_public_visible=false where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-anon-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 1 anon web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 1 anon contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 1 anon contact:lrc accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 1 anon contact:interiors deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 1 anon contact:web_atelier deny');
select t.fails($q$select public.find_or_create_client('Synthetic User','1-anon-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 1 anon client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','1-anon-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 1 anon carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 1 anon client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 1 anon carpenter project denied');
select t.as_user();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-user-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 1 user web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 1 user contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 1 user contact:lrc accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 1 user contact:interiors deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','1-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 1 user contact:web_atelier deny');
select t.fails($q$select public.find_or_create_client('Synthetic User','1-user-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 1 user client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','1-user-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 1 user carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 1 user client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 1 user carpenter project denied');
select t.as_postgres();
select t.fails($q$select t.mk_inquiry()$q$,'department_unavailable','matrix 1 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(5), t.open_booking_start(5)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('lrc', :'slot'::uuid, 'Synthetic User','1-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-1-lrc');
select t.ok(true, 'matrix 1 service booking lrc accepted');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(6), t.open_booking_start(6)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('interiors',%L::uuid,'Synthetic User','1-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-1-interiors')$q$, :'slot'), 'department_unavailable', 'matrix 1 service booking interiors denied');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(7), t.open_booking_start(7)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('web_atelier',%L::uuid,'Synthetic User','1-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-1-web_atelier')$q$, :'slot'), 'department_unavailable', 'matrix 1 service booking web_atelier denied');
select t.as_postgres(); update public.settings set lrc_public_visible=false, interiors_public_visible=true, web_atelier_public_visible=false where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-anon-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 2 anon web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 2 anon contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 2 anon contact:lrc deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 2 anon contact:interiors accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 2 anon contact:web_atelier deny');
select public.find_or_create_client('Synthetic User','2-anon-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 2 anon client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','2-anon-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 2 anon carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 2 anon client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 2 anon carpenter project accepted');
select t.as_user();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-user-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 2 user web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 2 user contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 2 user contact:lrc deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 2 user contact:interiors accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','2-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 2 user contact:web_atelier deny');
select public.find_or_create_client('Synthetic User','2-user-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 2 user client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','2-user-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 2 user carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 2 user client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 2 user carpenter project accepted');
select t.as_postgres();
select t.fails($q$select t.mk_inquiry()$q$,'department_unavailable','matrix 2 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(8), t.open_booking_start(8)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('lrc',%L::uuid,'Synthetic User','2-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-2-lrc')$q$, :'slot'), 'department_unavailable', 'matrix 2 service booking lrc denied');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(9), t.open_booking_start(9)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('interiors', :'slot'::uuid, 'Synthetic User','2-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-2-interiors');
select t.ok(true, 'matrix 2 service booking interiors accepted');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(10), t.open_booking_start(10)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('web_atelier',%L::uuid,'Synthetic User','2-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-2-web_atelier')$q$, :'slot'), 'department_unavailable', 'matrix 2 service booking web_atelier denied');
select t.as_postgres(); update public.settings set lrc_public_visible=true, interiors_public_visible=true, web_atelier_public_visible=false where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-anon-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 3 anon web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 3 anon contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 3 anon contact:lrc accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 3 anon contact:interiors accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 3 anon contact:web_atelier deny');
select public.find_or_create_client('Synthetic User','3-anon-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 3 anon client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','3-anon-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 3 anon carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 3 anon client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 3 anon carpenter project accepted');
select t.as_user();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-user-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 3 user web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 3 user contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 3 user contact:lrc accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 3 user contact:interiors accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','3-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier')$q$,'department_unavailable','matrix 3 user contact:web_atelier deny');
select public.find_or_create_client('Synthetic User','3-user-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 3 user client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','3-user-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 3 user carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 3 user client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 3 user carpenter project accepted');
select t.as_postgres();
select t.fails($q$select t.mk_inquiry()$q$,'department_unavailable','matrix 3 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(11), t.open_booking_start(11)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('lrc', :'slot'::uuid, 'Synthetic User','3-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-3-lrc');
select t.ok(true, 'matrix 3 service booking lrc accepted');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(12), t.open_booking_start(12)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('interiors', :'slot'::uuid, 'Synthetic User','3-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-3-interiors');
select t.ok(true, 'matrix 3 service booking interiors accepted');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(13), t.open_booking_start(13)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('web_atelier',%L::uuid,'Synthetic User','3-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-3-web_atelier')$q$, :'slot'), 'department_unavailable', 'matrix 3 service booking web_atelier denied');
select t.as_postgres(); update public.settings set lrc_public_visible=false, interiors_public_visible=false, web_atelier_public_visible=true where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-anon-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 4 anon web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 4 anon contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 4 anon contact:lrc deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 4 anon contact:interiors deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 4 anon contact:web_atelier accept');
select t.fails($q$select public.find_or_create_client('Synthetic User','4-anon-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 4 anon client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','4-anon-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 4 anon carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 4 anon client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 4 anon carpenter project denied');
select t.as_user();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-user-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 4 user web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 4 user contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 4 user contact:lrc deny');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 4 user contact:interiors deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','4-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 4 user contact:web_atelier accept');
select t.fails($q$select public.find_or_create_client('Synthetic User','4-user-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 4 user client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','4-user-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 4 user carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 4 user client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 4 user carpenter project denied');
select t.as_postgres();
select t.mk_inquiry();
select t.ok(true,'matrix 4 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(14), t.open_booking_start(14)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('lrc',%L::uuid,'Synthetic User','4-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-4-lrc')$q$, :'slot'), 'department_unavailable', 'matrix 4 service booking lrc denied');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(15), t.open_booking_start(15)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('interiors',%L::uuid,'Synthetic User','4-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-4-interiors')$q$, :'slot'), 'department_unavailable', 'matrix 4 service booking interiors denied');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(16), t.open_booking_start(16)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('web_atelier', :'slot'::uuid, 'Synthetic User','4-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-4-web_atelier');
select t.ok(true, 'matrix 4 service booking web_atelier accepted');
select t.as_postgres(); update public.settings set lrc_public_visible=true, interiors_public_visible=false, web_atelier_public_visible=true where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-anon-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 5 anon web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 5 anon contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 5 anon contact:lrc accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 5 anon contact:interiors deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 5 anon contact:web_atelier accept');
select t.fails($q$select public.find_or_create_client('Synthetic User','5-anon-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 5 anon client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','5-anon-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 5 anon carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 5 anon client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 5 anon carpenter project denied');
select t.as_user();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-user-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 5 user web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 5 user contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 5 user contact:lrc accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors')$q$,'department_unavailable','matrix 5 user contact:interiors deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','5-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 5 user contact:web_atelier accept');
select t.fails($q$select public.find_or_create_client('Synthetic User','5-user-client@example.invalid',null,'hr',null)$q$,'department_unavailable','matrix 5 user client RPC');
select t.fails($q$select public.find_or_create_carpenter('Synthetic Company','Synthetic User','5-user-carpenter@example.invalid',null,false,null,null)$q$,'department_unavailable','matrix 5 user carpenter RPC');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','client',%L::uuid,null,false,false,null,null,null,null,null,null)$q$, :'existing_client'),'department_unavailable','matrix 5 user client project denied');
select t.fails(format($q$select public.create_public_inquiry_project('Existing identity test','carpenter',null,%L::uuid,false,false,null,null,null,null,null,null)$q$, :'existing_carpenter'),'department_unavailable','matrix 5 user carpenter project denied');
select t.as_postgres();
select t.mk_inquiry();
select t.ok(true,'matrix 5 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(17), t.open_booking_start(17)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('lrc', :'slot'::uuid, 'Synthetic User','5-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-5-lrc');
select t.ok(true, 'matrix 5 service booking lrc accepted');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(18), t.open_booking_start(18)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('interiors',%L::uuid,'Synthetic User','5-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-5-interiors')$q$, :'slot'), 'department_unavailable', 'matrix 5 service booking interiors denied');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(19), t.open_booking_start(19)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('web_atelier', :'slot'::uuid, 'Synthetic User','5-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-5-web_atelier');
select t.ok(true, 'matrix 5 service booking web_atelier accepted');
select t.as_postgres(); update public.settings set lrc_public_visible=false, interiors_public_visible=true, web_atelier_public_visible=true where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-anon-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 6 anon web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 6 anon contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 6 anon contact:lrc deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 6 anon contact:interiors accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 6 anon contact:web_atelier accept');
select public.find_or_create_client('Synthetic User','6-anon-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 6 anon client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','6-anon-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 6 anon carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 6 anon client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 6 anon carpenter project accepted');
select t.as_user();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-user-web@example.invalid','Synthetic message','Test','hr','web')$q$,'department_unavailable','matrix 6 user web deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 6 user contact accept');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc')$q$,'department_unavailable','matrix 6 user contact:lrc deny');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 6 user contact:interiors accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','6-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 6 user contact:web_atelier accept');
select public.find_or_create_client('Synthetic User','6-user-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 6 user client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','6-user-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 6 user carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 6 user client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 6 user carpenter project accepted');
select t.as_postgres();
select t.mk_inquiry();
select t.ok(true,'matrix 6 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(20), t.open_booking_start(20)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select t.fails(format($q$select public.public_book_consultation_slot('lrc',%L::uuid,'Synthetic User','6-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(),'synthetic-6-lrc')$q$, :'slot'), 'department_unavailable', 'matrix 6 service booking lrc denied');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(21), t.open_booking_start(21)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('interiors', :'slot'::uuid, 'Synthetic User','6-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-6-interiors');
select t.ok(true, 'matrix 6 service booking interiors accepted');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(22), t.open_booking_start(22)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('web_atelier', :'slot'::uuid, 'Synthetic User','6-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-6-web_atelier');
select t.ok(true, 'matrix 6 service booking web_atelier accepted');
select t.as_postgres(); update public.settings set lrc_public_visible=true, interiors_public_visible=true, web_atelier_public_visible=true where id=1;
-- Each switch combination is an independent rate-limit window fixture.
truncate sr2_private.submission_windows;
select t.as_anon();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-anon-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 7 anon web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-anon-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 7 anon contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-anon-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 7 anon contact:lrc accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-anon-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 7 anon contact:interiors accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-anon-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 7 anon contact:web_atelier accept');
select public.find_or_create_client('Synthetic User','7-anon-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 7 anon client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','7-anon-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 7 anon carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 7 anon client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 7 anon carpenter project accepted');
select t.as_user();
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-user-web@example.invalid','Synthetic message','Test','hr','web');
select t.ok(true,'matrix 7 user web accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-user-contact@example.invalid','Synthetic message','Test','hr','contact');
select t.ok(true,'matrix 7 user contact accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-user-contact-lrc@example.invalid','Synthetic message','Test','hr','contact:lrc');
select t.ok(true,'matrix 7 user contact:lrc accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-user-contact-interiors@example.invalid','Synthetic message','Test','hr','contact:interiors');
select t.ok(true,'matrix 7 user contact:interiors accept');
insert into public.lrc_inquiries(name,email,description,product,language,source) values ('Synthetic User','7-user-contact-web_atelier@example.invalid','Synthetic message','Test','hr','contact:web_atelier');
select t.ok(true,'matrix 7 user contact:web_atelier accept');
select public.find_or_create_client('Synthetic User','7-user-client@example.invalid',null,'hr',null);
select t.ok(true,'matrix 7 user client RPC');
select public.find_or_create_carpenter('Synthetic Company','Synthetic User','7-user-carpenter@example.invalid',null,false,null,null);
select t.ok(true,'matrix 7 user carpenter RPC');
select public.create_public_inquiry_project('Existing identity test','client',:'existing_client'::uuid,null,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 7 user client project accepted');
select public.create_public_inquiry_project('Existing identity test','carpenter',null,:'existing_carpenter'::uuid,false,false,null,null,null,null,null,null);
select t.ok(true,'matrix 7 user carpenter project accepted');
select t.as_postgres();
select t.mk_inquiry();
select t.ok(true,'matrix 7 privileged WA RPC');
select t.as_admin(); select public.admin_create_department_availability_window('lrc', 'Synthetic slot', t.open_booking_start(23), t.open_booking_start(23)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('lrc', :'slot'::uuid, 'Synthetic User','7-lrc@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-7-lrc');
select t.ok(true, 'matrix 7 service booking lrc accepted');
select t.as_admin(); select public.admin_create_department_availability_window('interiors', 'Synthetic slot', t.open_booking_start(24), t.open_booking_start(24)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('interiors', :'slot'::uuid, 'Synthetic User','7-interiors@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-7-interiors');
select t.ok(true, 'matrix 7 service booking interiors accepted');
select t.as_admin(); select public.admin_create_department_availability_window('web_atelier', 'Synthetic slot', t.open_booking_start(25), t.open_booking_start(25)+interval '1 hour',1,null) as slot \gset
select t.as_service();
select public.public_book_consultation_slot('web_atelier', :'slot'::uuid, 'Synthetic User','7-web_atelier@example.invalid','0911111111','Synthetic booking description',gen_random_uuid(), 'synthetic-7-web_atelier');
select t.ok(true, 'matrix 7 service booking web_atelier accepted');
select t.as_postgres(); update public.settings set lrc_public_visible=true, interiors_public_visible=true, web_atelier_public_visible=true;
select t.as_postgres(); update public.settings set is_lrc_form_enabled=false;
select t.as_anon();select t.fails($q$insert into public.lrc_inquiries(name,email,description,product) values('XX','legacy@example.invalid','d','p')$q$,'department_unavailable','legacy LRC form switch also enforced server-side');
select t.as_postgres();update public.settings set is_lrc_form_enabled=true;
select t.as_anon();
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product,source) values('XX','x@example.invalid','d','p','fake')$q$,'invalid_inquiry_source','unknown source cannot bypass switches');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product) values('XX','bad-email','d','p')$q$,'invalid_inquiry_fields','invalid email rejected server-side');
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product) values('XX','x@example.invalid',repeat('x',10001),'p')$q$,'invalid_inquiry_fields','oversize inquiry rejected');
insert into public.lrc_inquiries(name,email,description,product) select 'XX','limit@example.invalid','d','p' from generate_series(1,5);
select t.fails($q$insert into public.lrc_inquiries(name,email,description,product) values('XX','limit@example.invalid','d','p')$q$,'submission_rate_limited','sixth inquiry rate limited');
select t.ok((select count(*) from public.lrc_inquiries)=0,'anon cannot read inquiries');
select t.as_user(); select t.ok((select count(*) from public.settings where id=1)=1,'nonadmin reads public switch settings'); select t.ok((select count(*) from public.lrc_inquiries)=0,'nonadmin cannot read inquiries');
with changed as (update public.settings set lrc_public_visible=false returning id) select t.ok(count(*)=0,'nonadmin cannot update switches') from changed;
select t.as_postgres();
create policy test_broad on storage.objects for all to anon,authenticated using(true) with check(true);
insert into storage.objects(bucket_id,name) values('portfolio-images','original.webp');
select t.as_anon();
select t.fails($q$insert into storage.objects(bucket_id,name) values('portfolio-images','anon.webp')$q$,'row-level security','anon cannot insert portfolio even with broad policy');
with changed as (update storage.objects set name='anon-rename.webp' where bucket_id='portfolio-images' returning id) select t.ok(count(*)=0,'anon cannot update portfolio') from changed;
with removed as (delete from storage.objects where bucket_id='portfolio-images' returning id) select t.ok(count(*)=0,'anon cannot delete portfolio') from removed;
select t.as_user();
select t.fails($q$insert into storage.objects(bucket_id,name) values('portfolio-images','user.webp')$q$,'row-level security','nonadmin cannot insert portfolio');
with changed as (update storage.objects set name='user-rename.webp' where bucket_id='portfolio-images' returning id) select t.ok(count(*)=0,'nonadmin cannot update portfolio') from changed;
with removed as (delete from storage.objects where bucket_id='portfolio-images' returning id) select t.ok(count(*)=0,'nonadmin cannot delete portfolio') from removed;
select t.as_admin();
insert into storage.objects(bucket_id,name) values('portfolio-images','admin.webp');
with changed as (update storage.objects set name='admin-new.webp' where name='admin.webp' returning id) select t.ok(count(*)=1,'admin can update portfolio') from changed;
with removed as (delete from storage.objects where name='admin-new.webp' returning id) select t.ok(count(*)=1,'admin can delete portfolio') from removed;
select t.as_postgres();drop policy test_broad on storage.objects;
select t.ok((select public from storage.buckets where id='portfolio-images'),'portfolio bucket remains public');
select t.ok((select not public from storage.buckets where id='project-files'),'project files remain private');
select t.as_anon();
select public.find_or_create_client('Upload User','upload@example.invalid',null,'hr',null) as client \gset
select public.create_public_inquiry_project('Upload test','client',:'client',null,false,false,null,null,null,null,null,null) as result \gset
select (:'result'::jsonb->>'project_id') as project, (:'result'::jsonb->>'upload_token') as token \gset
insert into storage.objects(bucket_id,name) values('project-files', :'project'||'/'||:'token'||'/one.pdf');
select public.create_public_project_file(:'token','plan',:'project'||'/'||:'token'||'/one.pdf','one.pdf','application/pdf',100,null);
select t.ok(true,'valid private token upload and metadata accepted');
select t.ok((select count(*) from storage.objects where bucket_id='project-files')=0,'anon cannot read private files');
select t.fails($q$insert into storage.objects(bucket_id,name) values('project-files','arbitrary/fake.pdf')$q$,'row-level security','arbitrary anonymous storage upload denied');
select t.fails(format($q$insert into storage.objects(bucket_id,name) values('project-files',%L||'/'||gen_random_uuid()||'/forged.pdf')$q$,:'project'),'row-level security','forged upload token denied');
select t.fails(format($q$select public.create_public_project_file(%L,'plan',%L,'one.pdf','application/pdf',100,null)$q$,:'token',:'project'||'/'||:'token'||'/one.pdf'),'invalid_project_attachment','duplicate metadata refused');
insert into storage.objects(bucket_id,name) select 'project-files',:'project'||'/'||:'token'||'/file-'||n||'.pdf' from generate_series(2,10) n;
select t.fails(format($q$insert into storage.objects(bucket_id,name) values('project-files',%L)$q$,:'project'||'/'||:'token'||'/eleven.pdf'),'row-level security','eleventh attachment refused');
select t.as_postgres();update public.project_upload_grants set expires_at=now()-interval '1 second' where token=:'token';
select t.as_anon();select t.fails(format($q$insert into storage.objects(bucket_id,name) values('project-files',%L)$q$,:'project'||'/'||:'token'||'/expired.pdf'),'row-level security','expired token refused');
select t.as_postgres();update public.settings set lrc_public_visible=false, interiors_public_visible=false, web_atelier_public_visible=false;
select t.as_admin();
select t.ok((select count(*) from public.lrc_inquiries)>0,'admin retains inquiry history when off');
update public.lrc_inquiries set status='read';
select t.ok(true,'admin can update existing history when off');
insert into storage.objects(bucket_id,name) values('portfolio-images','admin-while-off.webp');
select t.ok(true,'admin portfolio independent of department visibility');
select t.as_postgres();
select t.ok(not has_function_privilege('anon','sr2_private.consume(text,text,integer,integer)','EXECUTE'),'private rate limiter not callable by anon');
select t.ok(not has_function_privilege('authenticated','sr2_private.guard_intake()','EXECUTE'),'trigger helper not an authenticated RPC');
select t.ok((select proconfig @> array['search_path=""'] from pg_proc where oid='public.review_request_templates_set_updated_at()'::regprocedure),'Advisor search_path pinned');
select 'ALL_SR2_SCENARIOS_DONE';
