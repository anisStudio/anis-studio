-- SR2: one source of truth, public.settings(id=1). No setting/data updates.
-- BEFORE INSERT triggers also protect SECURITY DEFINER / service-role Edge writes.
-- Admin identity is verified by public.is_admin(), never by supplied payload/source.
begin;
create schema sr2_private;
revoke all on schema sr2_private from public, anon, authenticated, service_role;
create table sr2_private.submission_windows (
  bucket text primary key,
  expires_at timestamptz not null,
  hits integer not null check (hits > 0)
);
alter table sr2_private.submission_windows enable row level security;
revoke all on table sr2_private.submission_windows from public, anon, authenticated, service_role;

create function sr2_private.assert_department(p_department text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_enabled boolean;
begin
  -- Share lock serializes accepted inserts with an administrator changing the switch.
  select case p_department
    when 'lrc' then s.lrc_public_visible
    when 'interiors' then s.interiors_public_visible
    when 'web_atelier' then s.web_atelier_public_visible
    else false end into v_enabled
  from public.settings s where s.id = 1 for share;
  if v_enabled is distinct from true then
    raise exception using errcode = '42501', message = 'department_unavailable';
  end if;
end;
$$;

create function sr2_private.consume(p_scope text, p_identity text, p_limit integer, p_seconds integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_now timestamptz := clock_timestamp(); v_hits integer;
  v_key text := p_scope || ':' || pg_catalog.md5(lower(btrim(coalesce(p_identity, ''))));
begin
  delete from sr2_private.submission_windows where expires_at < v_now;
  insert into sr2_private.submission_windows as b (bucket, expires_at, hits)
  values (v_key, v_now + pg_catalog.make_interval(secs => p_seconds), 1)
  on conflict (bucket) do update set
    hits = case when b.expires_at <= v_now then 1 else b.hits + 1 end,
    expires_at = case when b.expires_at <= v_now then excluded.expires_at else b.expires_at end
  where b.expires_at <= v_now or b.hits < p_limit
  returning hits into v_hits;
  if v_hits is null then
    raise exception using errcode = 'P0001', message = 'submission_rate_limited';
  end if;
end;
$$;

create function sr2_private.guard_intake() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_department text; v_email text;
begin
  if public.is_admin() then return new; end if;
  case tg_table_name
    when 'lrc_inquiries' then
      -- Generic contact stays independent; explicitly department-linked contacts obey that switch.
      case new.source
        when 'web' then v_department := 'lrc';
        when 'contact' then v_department := null;
        when 'contact:lrc' then v_department := 'lrc';
        when 'contact:interiors' then v_department := 'interiors';
        when 'contact:web_atelier' then v_department := 'web_atelier';
        else raise exception using errcode='23514', message='invalid_inquiry_source';
      end case;
      if char_length(btrim(coalesce(new.name,''))) not between 2 and 200
        or char_length(coalesce(new.email,'')) not between 3 and 320
        or new.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
        or char_length(btrim(coalesce(new.description,''))) not between 1 and 10000
        or char_length(coalesce(new.product,'')) not between 1 and 1000
        or char_length(coalesce(new.phone,'')) > 100
        or coalesce(new.language,'') not in ('hr','en') then
        raise exception using errcode='23514', message='invalid_inquiry_fields';
      end if;
      new.status := 'new'; new.created_at := pg_catalog.now();
      v_email := new.email;
    when 'clients', 'carpenters' then
      v_department := 'interiors'; v_email := new.email;
      if char_length(coalesce(v_email,'')) not between 3 and 320
        or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
        or pg_catalog.octet_length(pg_catalog.to_jsonb(new)::text) > 20000 then
        raise exception using errcode='23514', message='invalid_inquiry_fields';
      end if;
    when 'projects' then
      v_department := 'interiors';
      select c.email into v_email from public.clients c where c.id = new.client_id;
      if v_email is null then
        select c.email into v_email from public.carpenters c where c.id = new.carpenter_id;
      end if;
    when 'project_files' then
      perform sr2_private.assert_department('interiors');
      -- Serialize metadata attachments and reject nonexistent / duplicate objects.
      perform 1 from public.projects p where p.id = new.project_id for update;
      if new.storage_bucket <> 'project-files'
        or not exists (select 1 from storage.objects o where o.bucket_id = 'project-files' and o.name = new.storage_path)
        or exists (select 1 from public.project_files f where f.project_id = new.project_id and f.storage_path = new.storage_path)
        or (select count(*) from public.project_files f where f.project_id = new.project_id) >= 10 then
        raise exception using errcode='23514', message='invalid_project_attachment';
      end if;
      return new;
    when 'web_atelier_inquiries' then
      v_department := 'web_atelier';
      -- Existing Turnstile + email rate-limit gateway remains in force.
    when 'department_reservations' then
      v_department := new.department;
      -- Existing booking gateway, limits and idempotency remain in force.
    when 'vr_appointments' then
      v_department := 'interiors';
    else raise exception 'unsupported_intake_table';
  end case;
  if v_department is not null then perform sr2_private.assert_department(v_department); end if;
  if tg_table_name = 'lrc_inquiries' then
    if new.source = 'web' then
      if not exists(select 1 from public.settings where id=1 and is_lrc_form_enabled is true) then
        raise exception using errcode='42501', message='department_unavailable';
      end if;
    end if;
  end if;
  if tg_table_name in ('lrc_inquiries', 'clients', 'carpenters', 'projects') then
    if v_email is null then raise exception 'invalid_inquiry_identity'; end if;
    -- Atomic per-table counters: 5 per email / 15min; 200 per table / hour.
    perform sr2_private.consume(tg_table_name || ':global', 'all', 200, 3600);
    perform sr2_private.consume(tg_table_name || ':email', v_email, 5, 900);
  end if;
  return new;
end;
$$;

create trigger sr2_intake_guard before insert on public.lrc_inquiries for each row execute function sr2_private.guard_intake();
create trigger sr2_intake_guard before insert on public.clients for each row execute function sr2_private.guard_intake();
create trigger sr2_intake_guard before insert on public.carpenters for each row execute function sr2_private.guard_intake();
create trigger sr2_intake_guard before insert on public.projects for each row execute function sr2_private.guard_intake();
create trigger sr2_intake_guard before insert on public.project_files for each row execute function sr2_private.guard_intake();
create trigger sr2_intake_guard before insert on public.web_atelier_inquiries for each row execute function sr2_private.guard_intake();
create trigger sr2_intake_guard before insert on public.department_reservations for each row execute function sr2_private.guard_intake();
create trigger sr2_intake_guard before insert on public.vr_appointments for each row execute function sr2_private.guard_intake();
-- Logged-in nonadmins can use the same submission path, without reading other inquiries.
-- The same intentionally public settings row must also be readable after nonadmin login.
alter policy settings_anon_select on public.settings to anon, authenticated;
alter policy "Anyone can submit inquiries" on public.lrc_inquiries to anon, authenticated;

create function sr2_private.can_upload_project_file(p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_project uuid; v_token uuid;
begin
  if public.is_admin() then return true; end if;
  if p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]+$' or char_length(p_name) > 1024 then return false; end if;
  begin
    v_project := split_part(p_name, '/', 1)::uuid;
    v_token := split_part(p_name, '/', 2)::uuid;
  exception when invalid_text_representation then return false;
  end;
  perform sr2_private.assert_department('interiors');
  -- Lock the grant to make the ten-object ceiling safe under concurrent uploads.
  perform 1 from public.project_upload_grants g
    join public.projects p on p.id = g.project_id
    where g.token = v_token and g.project_id = v_project
      and g.expires_at > pg_catalog.now() and p.status = 'inquiry' for update of g;
  if not found then return false; end if;
  return (select count(*) < 10 from storage.objects o
    where o.bucket_id = 'project-files' and split_part(o.name, '/', 1) = v_project::text);
end;
$$;
-- Private schema is not exposed by PostgREST. Only this boolean policy helper is callable.
revoke all on all functions in schema sr2_private from public, anon, authenticated, service_role;
grant usage on schema sr2_private to anon, authenticated;
grant execute on function sr2_private.can_upload_project_file(text) to anon, authenticated;
alter policy project_files_anon_insert on storage.objects to anon, authenticated
  with check (bucket_id = 'project-files' and sr2_private.can_upload_project_file(name));
create policy sr2_project_upload_guard on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'project-files' or sr2_private.can_upload_project_file(name));
-- Pin the confirmed Advisor search_path warning without changing the function body.
alter function public.review_request_templates_set_updated_at() set search_path = '';
commit;
