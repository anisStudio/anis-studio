-- Review before production. Opt-in only: no factor is enrolled by this migration.
-- Owners enroll and verify TOTP personally; unverified factors never lock them out.
begin;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
    and (
      not exists (select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.status = 'verified')
      or coalesce((select auth.jwt()->>'aal') = 'aal2', false)
    );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
comment on function public.is_admin() is 'Admin allowlist + AAL2 for accounts with a verified MFA factor; no mandatory enrollment.';
commit;
