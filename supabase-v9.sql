-- Nursing v9: security hardening + owner dashboard backend (run once)

-- 1) anon (publishable key) gets nothing on tables/functions
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- 2) settings + audit (no direct access from the app)
create table if not exists public.app_settings (key text primary key, value text not null default '', updated_at timestamptz default now());
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
insert into public.app_settings(key,value) values ('signup_mode','approval'),('join_code',''),('banner',''),('maintenance','off') on conflict do nothing;
create table if not exists public.owner_audit (id bigint generated always as identity primary key, at timestamptz default now(), action text not null, detail text);
alter table public.owner_audit enable row level security;
revoke all on public.owner_audit from anon, authenticated;

-- 3) approval of new members
alter table public.profiles add column if not exists approved boolean not null default false;
update public.profiles set approved = true where role in ('admin','comanager');
create unique index if not exists one_admin_only on public.profiles (role) where role = 'admin';

create or replace function public.is_member() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and (approved or role in ('admin','comanager')));
$$;

create or replace function public.guard_role() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then raise exception 'role change not allowed'; end if;
  if new.approved is distinct from old.approved and auth.uid() is not null and not public.is_admin() then raise exception 'approval change not allowed'; end if;
  if new.id is distinct from old.id then raise exception 'id change not allowed'; end if;
  return new;
end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare m text; c text; isowner boolean; ph text; nm text;
begin
  nm := left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),'بدون اسم'), 80);
  ph := left(new.raw_user_meta_data->>'phone', 20);
  isowner := exists (select 1 from public.owner_config o where o.phone = ph) and not exists (select 1 from public.profiles where role = 'admin');
  select value into m from public.app_settings where key = 'signup_mode';
  if not isowner then
    if m = 'closed' then raise exception 'signup closed'; end if;
    if m = 'code' then
      select value into c from public.app_settings where key = 'join_code';
      if coalesce(c,'') = '' or coalesce(new.raw_user_meta_data->>'code','') is distinct from c then raise exception 'bad join code'; end if;
    end if;
  end if;
  insert into public.profiles (id, name, phone, role, approved)
  values (new.id, nm, ph, case when isowner then 'admin' else 'student' end, isowner or coalesce(m,'approval') in ('open','code'));
  return new;
end $$;

-- a restrictive policy on every table: only approved members (or staff) touch data
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('profiles','app_settings','owner_audit','owner_config') loop
    execute format('drop policy if exists "members only" on public.%I', t);
    execute format('create policy "members only" on public.%I as restrictive for all to authenticated using (public.is_member()) with check (public.is_member())', t);
  end loop;
end $$;
drop policy if exists "members only files" on storage.objects;
create policy "members only files" on storage.objects as restrictive for all to authenticated using (bucket_id <> 'materials' or public.is_member()) with check (bucket_id <> 'materials' or public.is_member());

-- 4) public settings the login screen/app may read (no secrets)
create or replace function public.public_settings() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'signup_mode', (select value from public.app_settings where key='signup_mode'),
    'banner', (select value from public.app_settings where key='banner'),
    'maintenance', (select value from public.app_settings where key='maintenance'));
$$;
grant execute on function public.public_settings() to anon, authenticated;

-- 5) input size limits (new/updated rows)
alter table public.profiles add constraint profiles_len check (length(name) <= 80 and length(coalesce(phone,'')) <= 20 and length(coalesce(year,'')) <= 40 and length(coalesce(grp,'')) <= 40) not valid;
alter table public.tasks add constraint tasks_len check (length(title) <= 200 and length(coalesce(details,'')) <= 2000) not valid;
alter table public.announcements add constraint ann_len check (length(title) <= 200 and length(coalesce(body,'')) <= 4000) not valid;
alter table public.materials add constraint mat_len check (length(title) <= 200 and length(coalesce(course,'')) <= 100 and length(coalesce(url,'')) <= 1000 and (url is null or url ~* '^https://')) not valid;
alter table public.summaries add constraint sum_len check (length(title) <= 200 and length(body) <= 10000) not valid;
alter table public.study_sessions add constraint ses_len check (length(title) <= 120 and length(coalesce(place,'')) <= 120 and length(coalesce(note,'')) <= 500) not valid;
alter table public.courses add constraint courses_len check (length(name) <= 100 and length(coalesce(doctor,'')) <= 100 and length(coalesce(exam_info,'')) <= 1000) not valid;
alter table public.questions add constraint q_len check (length(q) <= 1000 and length(coalesce(explain,'')) <= 2000) not valid;
alter table public.cards add constraint cards_len check (length(front) <= 1000 and length(back) <= 2000) not valid;

-- 6) indexes on foreign keys and common sorts
create index if not exists i_completions_task on public.completions (task_id);
create index if not exists i_poll_votes_user on public.poll_votes (user_id);
create index if not exists i_topic_done_user on public.topic_done (user_id);
create index if not exists i_wrong_q on public.wrong_questions (question_id);
create index if not exists i_card_prog_card on public.card_progress (card_id);
create index if not exists i_sess_members_user on public.session_members (user_id);
create index if not exists i_sessions_user on public.study_sessions (user_id);
create index if not exists i_summaries_user on public.summaries (user_id);
create index if not exists i_notes_mat on public.material_notes (material_id);
create index if not exists i_materials_created on public.materials (created_at desc);
create index if not exists i_tasks_due on public.tasks (due_at);
create index if not exists i_profiles_role on public.profiles (role);

-- 7) faster policies: evaluate auth functions once per query, not per row
do $$ declare r record; q text; w text; s text; begin
  for r in select * from pg_policies where schemaname = 'public' loop
    q := r.qual; w := r.with_check;
    if (q is not null and q ~ '(auth\.uid\(\)|is_staff\(\)|is_admin\(\)|is_member\(\))' and q !~ 'SELECT auth|SELECT is_|SELECT public') or (w is not null and w ~ '(auth\.uid\(\)|is_staff\(\)|is_admin\(\)|is_member\(\))' and w !~ 'SELECT auth|SELECT is_') then
      if q is not null then q := regexp_replace(q, '(auth\.uid\(\)|is_staff\(\)|is_admin\(\)|is_member\(\))', '( SELECT \1)', 'g'); end if;
      if w is not null then w := regexp_replace(w, '(auth\.uid\(\)|is_staff\(\)|is_admin\(\)|is_member\(\))', '( SELECT \1)', 'g'); end if;
      s := format('alter policy %I on public.%I', r.policyname, r.tablename);
      if q is not null then s := s || ' using (' || q || ')'; end if;
      if w is not null then s := s || ' with check (' || w || ')'; end if;
      execute s;
    end if;
  end loop;
end $$;

-- 8) owner-only functions (admin role AND second-factor session)
create or replace function public.owner_guard() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() and coalesce(auth.jwt()->>'aal','') = 'aal2') then raise exception 'owner only' using errcode = '42501'; end if;
end $$;
create or replace function public.owner_log(a text, d text) returns void language sql security definer set search_path = public as $$
  insert into public.owner_audit(action, detail) values (a, d);
$$;
revoke execute on function public.owner_log(text,text) from authenticated;

create or replace function public.owner_stats() returns jsonb language plpgsql security definer set search_path = public, auth, storage as $$
begin
  perform public.owner_guard();
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'pending', (select count(*) from public.profiles where not approved and role = 'student'),
    'comanagers', (select count(*) from public.profiles where role = 'comanager'),
    'materials', (select count(*) from public.materials),
    'tasks', (select count(*) from public.tasks),
    'announcements', (select count(*) from public.announcements),
    'open_issues', (select count(*) from public.issues where status = 'open'),
    'pending_qa', (select count(*) from public.qa where not approved),
    'pending_summaries', (select count(*) from public.summaries where not approved),
    'pending_sessions', (select count(*) from public.study_sessions where not approved),
    'active_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects where bucket_id = 'materials'));
end $$;

create or replace function public.owner_users() returns table (id uuid, name text, phone text, role text, approved boolean, year text, grp text, created_at timestamptz, last_sign_in_at timestamptz, banned boolean)
language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.owner_guard();
  return query select p.id, p.name, p.phone, p.role, p.approved, p.year, p.grp, p.created_at, u.last_sign_in_at, (u.banned_until is not null and u.banned_until > now())
    from public.profiles p left join auth.users u on u.id = p.id order by p.created_at desc limit 2000;
end $$;

create or replace function public.owner_set_user(uid uuid, new_role text default null, new_approved boolean default null, new_ban boolean default null) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.owner_guard();
  if uid = auth.uid() then raise exception 'cannot change own account here'; end if;
  if new_role is not null then
    if new_role not in ('student','comanager') then raise exception 'bad role'; end if;
    update public.profiles set role = new_role where id = uid;
    perform public.owner_log('role', uid || ' -> ' || new_role);
  end if;
  if new_approved is not null then
    update public.profiles set approved = new_approved where id = uid;
    perform public.owner_log('approve', uid || ' -> ' || new_approved);
  end if;
  if new_ban is not null then
    update auth.users set banned_until = case when new_ban then 'infinity'::timestamptz else null end where id = uid;
    if new_ban then delete from auth.sessions where user_id = uid; end if;
    perform public.owner_log('ban', uid || ' -> ' || new_ban);
  end if;
end $$;

create or replace function public.owner_reset_password(uid uuid, pw text) returns void
language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  perform public.owner_guard();
  if uid = auth.uid() then raise exception 'use account password change'; end if;
  if length(coalesce(pw,'')) < 6 then raise exception 'password too short'; end if;
  update auth.users set encrypted_password = crypt(pw, gen_salt('bf')), updated_at = now() where id = uid;
  delete from auth.sessions where user_id = uid;
  perform public.owner_log('reset_password', uid::text);
end $$;

create or replace function public.owner_delete_user(uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.owner_guard();
  if uid = auth.uid() then raise exception 'cannot delete owner'; end if;
  delete from auth.users where id = uid;
  perform public.owner_log('delete_user', uid::text);
end $$;

create or replace function public.owner_get_settings() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.owner_guard();
  return (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.app_settings);
end $$;

create or replace function public.owner_set_setting(k text, v text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.owner_guard();
  if k not in ('signup_mode','join_code','banner','maintenance') then raise exception 'bad key'; end if;
  if k = 'signup_mode' and v not in ('closed','approval','code','open') then raise exception 'bad mode'; end if;
  if k = 'maintenance' and v not in ('on','off') then raise exception 'bad value'; end if;
  if length(coalesce(v,'')) > 300 then raise exception 'too long'; end if;
  insert into public.app_settings(key, value, updated_at) values (k, coalesce(v,''), now()) on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.owner_log('setting', k || case when k = 'join_code' then '' else ' = ' || left(coalesce(v,''), 60) end);
end $$;

create or replace function public.owner_audit_list() returns table (at timestamptz, action text, detail text) language plpgsql security definer set search_path = public as $$
begin
  perform public.owner_guard();
  return query select a.at, a.action, a.detail from public.owner_audit a order by a.id desc limit 200;
end $$;

create or replace function public.owner_signout_all() returns void language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.owner_guard();
  delete from auth.sessions where user_id <> auth.uid();
  perform public.owner_log('signout_all', '');
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.public_settings() to anon;
revoke execute on function public.owner_log(text,text) from authenticated;
