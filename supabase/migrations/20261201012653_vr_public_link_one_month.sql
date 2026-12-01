begin;

-- Links are disabled until an admin explicitly issues one. No business rows are backfilled.
alter table public.projects add column vr_public_link_expires_at timestamptz;
comment on column public.projects.vr_public_link_expires_at is
  'Public VR access expires at this instant; NULL disables sharing. Issued for one calendar month in Europe/Zagreb.';

create function public.admin_renew_vr_public_link(p_project_id uuid)
returns timestamptz
language plpgsql security invoker
set search_path = ''
set timezone = 'Europe/Zagreb'
as $$
declare v_expires_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  update public.projects
    set vr_public_link_expires_at = pg_catalog.statement_timestamp() + interval '1 month'
    where id = p_project_id and wants_vr = true
    returning vr_public_link_expires_at into v_expires_at;
  if not found then
    raise exception 'vr_project_not_available' using errcode = '22023';
  end if;
  return v_expires_at;
end;
$$;
revoke all on function public.admin_renew_vr_public_link(uuid) from public, anon;
grant execute on function public.admin_renew_vr_public_link(uuid) to authenticated;

create or replace function public.get_public_vr_project(p_project_id uuid)
returns table(id uuid, title text, wants_vr boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.title, p.wants_vr
  from public.projects p
  where p.id = p_project_id and p.wants_vr = true
    and p.vr_public_link_expires_at > pg_catalog.statement_timestamp();
$$;

create or replace function public.get_public_vr_scenes(p_project_id uuid)
returns table(id uuid, project_id uuid, scene_type text, title text, description text,
  simlab_project_url text, webxr_url text, video_url text, cover_image_url text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.project_id, s.scene_type, s.title, s.description,
    s.simlab_project_url, s.webxr_url, s.video_url, s.cover_image_url
  from public.vr_scenes s
  join public.projects p on p.id = s.project_id
  where s.project_id = p_project_id and p.wants_vr = true
    and p.vr_public_link_expires_at > pg_catalog.statement_timestamp()
  order by s.created_at asc;
$$;

create or replace function public.get_public_vr_appointments(p_scene_id uuid)
returns table(id uuid, vr_scene_id uuid, scheduled_at timestamptz,
  location_preference text, status text, vr_link text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.vr_scene_id, a.scheduled_at, a.location_preference, a.status, a.vr_link
  from public.vr_appointments a
  join public.vr_scenes s on s.id = a.vr_scene_id
  join public.projects p on p.id = s.project_id
  where a.vr_scene_id = p_scene_id and a.status = 'scheduled' and p.wants_vr = true
    and p.vr_public_link_expires_at > pg_catalog.statement_timestamp()
  order by a.scheduled_at asc;
$$;

revoke all on function public.get_public_vr_project(uuid), public.get_public_vr_scenes(uuid),
  public.get_public_vr_appointments(uuid) from public;
grant execute on function public.get_public_vr_project(uuid), public.get_public_vr_scenes(uuid),
  public.get_public_vr_appointments(uuid) to anon, authenticated;

commit;
