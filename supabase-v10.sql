-- v10: subjects (المواد) with their own sections: material / summary / question
create table if not exists public.subjects (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 120),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  description text check (description is null or char_length(description) <= 500),
  ord int not null default 0,
  created_at timestamptz default now()
);
create table if not exists public.subject_items (
  id bigint generated always as identity primary key,
  subject_id bigint not null references public.subjects(id) on delete cascade,
  section text not null check (section in ('material','summary','question')),
  title text not null check (char_length(title) between 1 and 300),
  body text check (body is null or char_length(body) <= 20000),
  url text check (url is null or (url ~* '^https://' and char_length(url) <= 2000)),
  ord int not null default 0,
  created_at timestamptz default now(),
  created_by uuid references public.profiles(id) on delete set null
);
create index if not exists subject_items_idx on public.subject_items (subject_id, section, ord, id);
create index if not exists subjects_ord_idx on public.subjects (ord, id);
create index if not exists subject_items_creator_idx on public.subject_items (created_by);
alter table public.subjects enable row level security;
alter table public.subject_items enable row level security;
drop policy if exists "subjects read" on public.subjects;
drop policy if exists "subjects staff" on public.subjects;
drop policy if exists "subject_items read" on public.subject_items;
drop policy if exists "subject_items staff" on public.subject_items;
drop policy if exists "members only" on public.subjects;
drop policy if exists "members only" on public.subject_items;
create policy "subjects read" on public.subjects for select to authenticated using (true);
create policy "subjects staff" on public.subjects for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "subject_items read" on public.subject_items for select to authenticated using (true);
create policy "subject_items staff" on public.subject_items for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "members only" on public.subjects as restrictive for all to authenticated using ((select public.is_member())) with check ((select public.is_member()));
create policy "members only" on public.subject_items as restrictive for all to authenticated using ((select public.is_member())) with check ((select public.is_member()));
revoke all on public.subjects, public.subject_items from anon;
grant select, insert, update, delete on public.subjects, public.subject_items to authenticated;
