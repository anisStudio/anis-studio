-- Daily cleanup uses a purpose-specific token generated inside Vault.
-- No production service-role API key is copied or exposed to the scheduler/client.
begin;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;
-- New extensions are maintenance-only, not public RPC/HTTP capabilities.
revoke all on schema cron,net from public,anon,authenticated;
revoke all on all functions in schema net from public,anon,authenticated;
revoke all on all tables in schema net from public,anon,authenticated;

do $$ begin
 if not exists(select 1 from vault.secrets where name='lrc_photo_cleanup_url') then
  raise exception 'Configure lrc_photo_cleanup_url in Vault for this environment before applying';
 end if;
 if not exists(select 1 from vault.secrets where name='lrc_photo_cleanup_token') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'lrc_photo_cleanup_token','Only authorizes the LRC photo cleanup Edge endpoint');
 end if;
end $$;
create function public.validate_lrc_photo_cleanup_token(p_token text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_token ~ '^[a-f0-9]{64}$' and exists(
  select 1 from vault.decrypted_secrets where name='lrc_photo_cleanup_token' and decrypted_secret=p_token
 );
$$;
revoke all on function public.validate_lrc_photo_cleanup_token(text) from public,anon,authenticated;
grant execute on function public.validate_lrc_photo_cleanup_token(text) to service_role;

select cron.schedule('lrc-private-photo-cleanup-daily','20 3 * * *',$job$
 select net.http_post(
  url:=(select decrypted_secret from vault.decrypted_secrets where name='lrc_photo_cleanup_url') || '/functions/v1/cleanup-lrc-inquiry-photos',
  headers:=jsonb_build_object('Content-Type','application/json','X-LRC-Cleanup-Token',
    (select decrypted_secret from vault.decrypted_secrets where name='lrc_photo_cleanup_token')),
  body:='{}'::jsonb,
  timeout_milliseconds:=30000
 );
$job$);
commit;
