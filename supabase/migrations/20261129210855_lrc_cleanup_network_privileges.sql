-- Hosted pg_net owns its default SQL grants; do not rely on revoking managed grants.
-- Keep the durable cleanup secret in Vault. Queue only a purpose-bound two-minute MAC.
begin;
create or replace function public.validate_lrc_photo_cleanup_token(p_token text) returns boolean
language sql stable security definer set search_path='' as $$
 select case when p_token ~ '^[0-9]{10}:[a-f0-9]{64}$' then
  abs(extract(epoch from now()) - split_part(p_token,':',1)::bigint) <= 120
  and exists(select 1 from vault.decrypted_secrets where name='lrc_photo_cleanup_token'
   and encode(extensions.hmac('lrc-photo-cleanup:' || split_part(p_token,':',1),decrypted_secret,'sha256'),'hex')=split_part(p_token,':',2))
 else false end;
$$;
revoke all on function public.validate_lrc_photo_cleanup_token(text) from public,anon,authenticated;
grant execute on function public.validate_lrc_photo_cleanup_token(text) to service_role;
select cron.schedule('lrc-private-photo-cleanup-daily','20 3 * * *',$job$
 with stamp as (select extract(epoch from now())::bigint::text as ts)
 select net.http_post(
  url:=(select decrypted_secret from vault.decrypted_secrets where name='lrc_photo_cleanup_url') || '/functions/v1/cleanup-lrc-inquiry-photos',
  headers:=jsonb_build_object('Content-Type','application/json','X-LRC-Cleanup-Token',
   ts || ':' || (select encode(extensions.hmac('lrc-photo-cleanup:' || ts,decrypted_secret,'sha256'),'hex')
    from vault.decrypted_secrets where name='lrc_photo_cleanup_token')),
  body:='{}'::jsonb,timeout_milliseconds:=30000
 ) from stamp;
$job$);
commit;
