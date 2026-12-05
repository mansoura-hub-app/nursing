-- v14: group-checked file access. Students can only sign/list a file when they can read a row (materials or subject_items) that points to it.
create or replace function public.can_read_file(p_name text) returns boolean language sql stable security invoker set search_path = public as $$
  select exists (select 1 from public.materials m where m.url like '%/materials/' || p_name)
      or exists (select 1 from public.subject_items i where i.url like '%/materials/' || p_name)
$$;
grant execute on function public.can_read_file(text) to authenticated;
drop policy if exists "materials files read" on storage.objects;
create policy "materials files read" on storage.objects for select to authenticated using (bucket_id = 'materials' and ((select public.is_staff()) or public.can_read_file(name)));
