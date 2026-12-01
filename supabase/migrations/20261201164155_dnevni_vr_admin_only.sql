-- Review before production. No business rows are deleted or rewritten.
begin;
-- Retire the public RPCs without changing their signatures or deleting data.
-- SECURITY INVOKER also removes their RLS bypass if accidentally granted later.
alter function public.get_public_vr_project(uuid) security invoker;
alter function public.get_public_vr_scenes(uuid) security invoker;
alter function public.get_public_vr_appointments(uuid) security invoker;
revoke all on function public.get_public_vr_project(uuid) from public, anon, authenticated;
revoke all on function public.get_public_vr_scenes(uuid) from public, anon, authenticated;
revoke all on function public.get_public_vr_appointments(uuid) from public, anon, authenticated;

revoke all on public.vr_scenes, public.vr_appointments from anon;
revoke select on public.projects, public.project_files from anon;
-- Restrictive policies compose with existing permissive policies and preserve admin CRUD.
alter table public.projects enable row level security;
alter table public.project_files enable row level security;
alter table public.vr_scenes enable row level security;
alter table public.vr_appointments enable row level security;
create policy dnevni_projects_admin on public.projects as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy dnevni_files_admin on public.project_files as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy dnevni_scenes_admin on public.vr_scenes as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy dnevni_appointments_admin on public.vr_appointments as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
-- A stale client or crafted settings update cannot re-enable public VR.
-- Fail atomically if the reviewed false precondition has changed.
alter table public.settings add constraint dnevni_public_vr_disabled check (interiors_vr_enabled = false);
-- Public inquiry RPCs are definers, so enforce this at the row boundary too.
create function public.dnevni_guard_vr_intake() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.wants_vr or new.vr_location_preference is not null or new.vr_package_preference is not null)
     and not coalesce(public.is_admin(), false) then
    raise exception 'vr_admin_only' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.dnevni_guard_vr_intake() from public, anon, authenticated;
create trigger dnevni_vr_intake before insert or update of wants_vr, vr_location_preference, vr_package_preference
on public.projects for each row execute function public.dnevni_guard_vr_intake();
commit;
