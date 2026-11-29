-- SR3 EMERGENCY REVIEW ONLY. Never apply automatically.
-- Requires explicit production approval: restores pre-SR2 public intake permissions.
-- Keeps portfolio hardening intact. Does not alter settings values or business rows.
-- Prefer fixing forward. The only dropped table contains new transient rate counters.
begin;
-- LRC photo staging shares the private rate-limit schema. Never cascade through accepted assets.
do $$ begin
 if to_regclass('sr2_private.lrc_photo_uploads') is not null then
  raise exception 'LRC photo migration is installed: use the forward-fix/release plan; SR2-only rollback is unsafe';
 end if;
end $$;
drop trigger sr2_intake_guard on public.lrc_inquiries;
drop trigger sr2_intake_guard on public.clients;
drop trigger sr2_intake_guard on public.carpenters;
drop trigger sr2_intake_guard on public.projects;
drop trigger sr2_intake_guard on public.project_files;
drop trigger sr2_intake_guard on public.web_atelier_inquiries;
drop trigger sr2_intake_guard on public.department_reservations;
drop trigger sr2_intake_guard on public.vr_appointments;
drop policy sr2_project_upload_guard on storage.objects;
alter policy project_files_anon_insert on storage.objects to anon with check (bucket_id='project-files');
alter policy settings_anon_select on public.settings to anon;
alter policy "Anyone can submit inquiries" on public.lrc_inquiries to anon;
alter function public.review_request_templates_set_updated_at() reset search_path;
drop function sr2_private.guard_intake();
drop function sr2_private.can_upload_project_file(text);
drop function sr2_private.consume(text,text,integer,integer);
drop function sr2_private.assert_department(text);
drop table sr2_private.submission_windows;
drop schema sr2_private;
commit;
