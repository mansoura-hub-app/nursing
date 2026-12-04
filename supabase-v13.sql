-- v13: groups (A-D) and sections, group targeting on all content
alter table public.profiles add column if not exists grp_code text, add column if not exists section text;
alter table public.profiles drop constraint if exists profiles_grp_code_ok;
alter table public.profiles add constraint profiles_grp_code_ok check (grp_code is null or grp_code in ('A','B','C','D'));
alter table public.profiles drop constraint if exists profiles_section_ok;
alter table public.profiles add constraint profiles_section_ok check (section is null or (section in ('A1','A2','A3','B1','B2','C1','C2','C3','D1','D2') and left(section,1) = grp_code));
create or replace function public.profiles_section_guard() returns trigger language plpgsql as $$
begin
  if new.grp_code is distinct from old.grp_code and new.section is not null and left(new.section,1) is distinct from new.grp_code then new.section := null; end if;
  return new;
end $$;
drop trigger if exists profiles_section_guard_trg on public.profiles;
create trigger profiles_section_guard_trg before update on public.profiles for each row execute function public.profiles_section_guard();
create or replace function public.my_grp() returns text language sql stable security definer set search_path = public as $$ select grp_code from public.profiles where id = auth.uid(); $$;
revoke execute on function public.my_grp() from public, anon;
grant execute on function public.my_grp() to authenticated;
create or replace function public.targets_ok(t text[]) returns boolean language sql immutable as $$ select t is null or (cardinality(t) > 0 and t <@ array['A','B','C','D']) $$;
do $$ declare t text; begin
  foreach t in array array['courses','subjects','subject_items','announcements','tasks','decks','glossary','checklists','cases','links','polls','rotations','study_sessions','summaries','quizzes','lectures','materials','topics'] loop
    execute format('alter table public.%I add column if not exists targets text[] default array[''A'',''B'',''C'',''D'']', t);
    execute format('update public.%I set targets = array[''A'',''B'',''C'',''D''] where targets is null', t);
    execute format('alter table public.%I drop constraint if exists %I', t, t||'_targets_ok');
    execute format('alter table public.%I add constraint %I check (public.targets_ok(targets))', t, t||'_targets_ok');
    execute format('create index if not exists %I on public.%I using gin (targets)', t||'_targets_idx', t);
    execute format('drop policy if exists "group targets" on public.%I', t);
    execute format('create policy "group targets" on public.%I as restrictive for select to authenticated using ((select public.is_staff()) or targets && array[(select public.my_grp())])', t);
  end loop;
end $$;
-- children inherit from their parent
drop policy if exists "group targets" on public.cards;
create policy "group targets" on public.cards as restrictive for select to authenticated using ((select public.is_staff()) or exists (select 1 from public.decks d where d.id = deck_id));
drop policy if exists "group targets" on public.questions;
create policy "group targets" on public.questions as restrictive for select to authenticated using ((select public.is_staff()) or exists (select 1 from public.quizzes q where q.id = quiz_id));
create or replace function public.set_my_group(p_grp text, p_section text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_grp not in ('A','B','C','D') or p_section is null or left(p_section,1) <> p_grp or p_section not in ('A1','A2','A3','B1','B2','C1','C2','C3','D1','D2') then raise exception 'invalid group/section'; end if;
  update public.profiles set grp_code = p_grp, section = p_section where id = auth.uid();
end $$;
revoke execute on function public.set_my_group(text,text) from public, anon;
grant execute on function public.set_my_group(text,text) to authenticated;
-- final step: no default target, every item must choose
do $$ declare t text; begin
  foreach t in array array['courses','subjects','subject_items','announcements','tasks','decks','glossary','checklists','cases','links','polls','rotations','study_sessions','summaries','quizzes','lectures','materials','topics'] loop
    execute format('alter table public.%I alter column targets drop default', t);
    execute format('alter table public.%I alter column targets set not null', t);
  end loop;
end $$;
