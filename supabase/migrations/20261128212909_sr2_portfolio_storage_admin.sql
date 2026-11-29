-- SR2: preserve public image delivery; only administrators may mutate portfolio objects.
-- Read-only production inventory verified 2026-11-28. No bucket or visibility changes.
begin;
alter policy portfolio_images_authenticated_insert on storage.objects
  with check (bucket_id = 'portfolio-images' and public.is_admin());
alter policy portfolio_images_authenticated_update on storage.objects
  using (bucket_id = 'portfolio-images' and public.is_admin())
  with check (bucket_id = 'portfolio-images' and public.is_admin());
alter policy portfolio_images_authenticated_delete on storage.objects
  using (bucket_id = 'portfolio-images' and public.is_admin());
-- Restrictive guards AND with every permissive policy, including future broad policies.
create policy sr2_portfolio_insert_guard on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'portfolio-images' or public.is_admin());
create policy sr2_portfolio_update_guard on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'portfolio-images' or public.is_admin())
  with check (bucket_id <> 'portfolio-images' or public.is_admin());
create policy sr2_portfolio_delete_guard on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'portfolio-images' or public.is_admin());
create policy sr2_portfolio_anon_insert_guard on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'portfolio-images');
create policy sr2_portfolio_anon_update_guard on storage.objects as restrictive for update to anon
  using (bucket_id <> 'portfolio-images') with check (bucket_id <> 'portfolio-images');
create policy sr2_portfolio_anon_delete_guard on storage.objects as restrictive for delete to anon
  using (bucket_id <> 'portfolio-images');
commit;
