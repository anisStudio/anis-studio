-- Private reference photos: stage first, publish inquiry + metadata atomically.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('lrc-inquiry-photos','lrc-inquiry-photos',false,10485760,array['image/jpeg','image/png','image/webp']);
create table sr2_private.lrc_photo_uploads (
 request_id uuid primary key, inquiry_id uuid not null unique default gen_random_uuid(),
 token uuid not null default gen_random_uuid(), payload_hash text not null,
 files jsonb not null, expires_at timestamptz not null default now()+interval '1 hour',
 finalized_at timestamptz
);
alter table sr2_private.lrc_photo_uploads enable row level security;
revoke all on sr2_private.lrc_photo_uploads from public,anon,authenticated,service_role;
create table public.lrc_inquiry_photos (
 id uuid primary key default gen_random_uuid(),
 inquiry_id uuid not null references public.lrc_inquiries(id) on delete cascade,
 slot integer not null check(slot between 1 and 5), original_name text not null,
 storage_path text not null unique, mime_type text not null, size_bytes bigint not null,
 created_at timestamptz not null default now(), unique(inquiry_id,slot)
);
alter table public.lrc_inquiry_photos enable row level security;
revoke all on public.lrc_inquiry_photos from anon,authenticated;
grant select on public.lrc_inquiry_photos to authenticated;
create policy lrc_photos_admin_read on public.lrc_inquiry_photos for select to authenticated using(public.is_admin());

create function sr2_private.assert_lrc_photos_open() returns void
language plpgsql security definer set search_path='' as $$
begin
 perform sr2_private.assert_department('lrc');
 if not exists(select 1 from public.settings where id=1 and is_lrc_form_enabled is true) then
  raise exception using errcode='42501',message='department_unavailable';
 end if;
end $$;
create function public.begin_lrc_inquiry_submission(p_request_id uuid,p_payload jsonb,p_files jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g sr2_private.lrc_photo_uploads; f jsonb; v_hash text; v_paths jsonb;
begin
 if p_request_id is null or jsonb_typeof(p_payload) is distinct from 'object'
  or octet_length(p_payload::text)>20000 or jsonb_typeof(p_files) is distinct from 'array'
  or octet_length(p_files::text)>10000 or jsonb_array_length(p_files) not between 1 and 5 then raise exception 'invalid_submission'; end if;
 if length(btrim(coalesce(p_payload->>'name',''))) not between 2 and 200
  or length(coalesce(p_payload->>'email','')) not between 3 and 320
  or (p_payload->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  or length(btrim(coalesce(p_payload->>'description',''))) not between 1 and 10000
  or length(coalesce(p_payload->>'product','')) not between 1 and 1000
  or length(coalesce(p_payload->>'phone',''))>100
  or coalesce(p_payload->>'language','') not in ('hr','en') then raise exception 'invalid_inquiry_fields'; end if;
 for f in select value from jsonb_array_elements(p_files) loop
  if jsonb_typeof(f) is distinct from 'object' or length(coalesce(f->>'name','')) not between 1 and 255
   or coalesce(f->>'type','') not in ('image/jpeg','image/png','image/webp')
   or coalesce(f->>'size','') !~ '^[0-9]{1,8}$'
   or (f->>'size')::bigint not between 1 and 10485760
   or coalesce(f->>'sha256','') !~ '^[0-9a-f]{64}$' then raise exception 'invalid_photo'; end if;
 end loop;
 v_hash := encode(sha256(convert_to(p_payload::text||p_files::text,'UTF8')),'hex');
 -- Serialize concurrent retries of the same key, including the first insert.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text,0));
 select * into g from sr2_private.lrc_photo_uploads where request_id=p_request_id for update;
 if found then
  if g.payload_hash<>v_hash then raise exception 'submission_conflict'; end if;
  if g.finalized_at is null and g.expires_at<=now() then raise exception 'upload_expired'; end if;
 else
  perform sr2_private.assert_lrc_photos_open();
  perform sr2_private.consume('lrc_photos:global','all',40,3600);
  perform sr2_private.consume('lrc_photos:email',p_payload->>'email',5,900);
  insert into sr2_private.lrc_photo_uploads(request_id,payload_hash,files)
   values(p_request_id,v_hash,p_files) returning * into g;
 end if;
 if g.finalized_at is null then perform sr2_private.assert_lrc_photos_open(); end if;
 select jsonb_agg(g.inquiry_id::text||'/'||g.token::text||'/'||ordinality::text order by ordinality) into v_paths
 from jsonb_array_elements(g.files) with ordinality;
 return jsonb_build_object('inquiry_id',g.inquiry_id,'token',g.token,'paths',v_paths,'submitted',g.finalized_at is not null);
end $$;
create function sr2_private.can_upload_lrc_photo(p_name text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform sr2_private.assert_lrc_photos_open();
 return exists(select 1 from sr2_private.lrc_photo_uploads g,
  jsonb_array_elements(g.files) with ordinality f
  where g.finalized_at is null and g.expires_at>now()
  and p_name=g.inquiry_id::text||'/'||g.token::text||'/'||f.ordinality::text);
end $$;
create policy lrc_photos_upload on storage.objects for insert to anon,authenticated
 with check(bucket_id='lrc-inquiry-photos' and sr2_private.can_upload_lrc_photo(name));
create policy lrc_photos_storage_admin_read on storage.objects for select to authenticated
 using(bucket_id='lrc-inquiry-photos' and public.is_admin());
-- There is deliberately no public SELECT/UPDATE/DELETE, including for a known upload token.
create function public.complete_lrc_inquiry_submission(p_request_id uuid,p_token uuid,p_payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare g sr2_private.lrc_photo_uploads; f record; v_path text;
begin
 select * into g from sr2_private.lrc_photo_uploads where request_id=p_request_id for update;
 if not found or g.token is distinct from p_token or g.payload_hash is distinct from encode(sha256(convert_to(p_payload::text||g.files::text,'UTF8')),'hex')
 then raise exception using errcode='42501',message='invalid_submission'; end if;
 if g.finalized_at is not null then return g.inquiry_id; end if;
 if g.expires_at<=now() then raise exception 'upload_expired'; end if;
 perform sr2_private.assert_lrc_photos_open();
 for f in select value,ordinality from jsonb_array_elements(g.files) with ordinality loop
  v_path:=g.inquiry_id::text||'/'||g.token::text||'/'||f.ordinality::text;
  if not exists(select 1 from storage.objects o where o.bucket_id='lrc-inquiry-photos' and o.name=v_path
   and (o.metadata->>'size')::bigint=(f.value->>'size')::bigint
   and o.metadata->>'mimetype'=f.value->>'type') then raise exception 'photo_upload_incomplete'; end if;
 end loop;
 insert into public.lrc_inquiries(id,product,description,name,email,phone,language,source,status)
 values(g.inquiry_id,p_payload->>'product',p_payload->>'description',p_payload->>'name',p_payload->>'email',
  nullif(p_payload->>'phone',''),p_payload->>'language','web','new');
 insert into public.lrc_inquiry_photos(inquiry_id,slot,original_name,storage_path,mime_type,size_bytes)
 select g.inquiry_id,ordinality,value->>'name',g.inquiry_id::text||'/'||g.token::text||'/'||ordinality::text,
  value->>'type',(value->>'size')::bigint from jsonb_array_elements(g.files) with ordinality;
 update sr2_private.lrc_photo_uploads set finalized_at=now() where request_id=g.request_id;
 return g.inquiry_id;
end $$;
-- Maintenance: service-only enumeration. Physical objects must be removed via Storage API first.
create function public.expired_lrc_photo_uploads() returns table(request_id uuid,paths text[])
language sql security definer set search_path='' as $$
 select g.request_id,array_agg(g.inquiry_id::text||'/'||g.token::text||'/'||f.ordinality::text)
 from sr2_private.lrc_photo_uploads g,jsonb_array_elements(g.files) with ordinality f
 where g.finalized_at is null and g.expires_at<now()-interval '24 hours'
 group by g.request_id limit 100;
$$;
create function public.remove_expired_lrc_photo_upload(p_request_id uuid) returns void
language sql security definer set search_path='' as $$
 delete from sr2_private.lrc_photo_uploads g where g.request_id=p_request_id
 and g.finalized_at is null and g.expires_at<now()-interval '24 hours'
 and not exists(select 1 from storage.objects o where o.bucket_id='lrc-inquiry-photos'
 and split_part(o.name,'/',1)=g.inquiry_id::text);
$$;
revoke all on function public.begin_lrc_inquiry_submission(uuid,jsonb,jsonb),public.complete_lrc_inquiry_submission(uuid,uuid,jsonb),
 public.expired_lrc_photo_uploads(),public.remove_expired_lrc_photo_upload(uuid) from public,anon,authenticated,service_role;
grant execute on function public.begin_lrc_inquiry_submission(uuid,jsonb,jsonb),public.complete_lrc_inquiry_submission(uuid,uuid,jsonb) to anon,authenticated;
grant execute on function public.expired_lrc_photo_uploads(),public.remove_expired_lrc_photo_upload(uuid) to service_role;
revoke all on function sr2_private.assert_lrc_photos_open(),sr2_private.can_upload_lrc_photo(text) from public,anon,authenticated,service_role;
grant execute on function sr2_private.can_upload_lrc_photo(text) to anon,authenticated;
commit;
