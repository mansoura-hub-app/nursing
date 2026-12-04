-- v11: only the owner (admin) creates, edits or deletes subjects. Staff still manage items inside subjects.
drop policy if exists "subjects staff" on public.subjects;
drop policy if exists "subjects owner" on public.subjects;
create policy "subjects owner" on public.subjects for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'));
