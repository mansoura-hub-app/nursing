-- v12: web push for exam reminders
create table if not exists public.push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  ua text check (ua is null or char_length(ua) <= 300),
  created_at timestamptz default now()
);
create index if not exists push_subs_user_idx on public.push_subs (user_id);
create table if not exists public.push_keys (name text primary key, value text not null);
create table if not exists public.push_sent (
  course_id bigint not null references public.courses(id) on delete cascade,
  kind text not null, exam_at timestamptz not null, sent_at timestamptz default now(),
  primary key (course_id, kind, exam_at)
);
alter table public.push_subs enable row level security;
alter table public.push_keys enable row level security;
alter table public.push_sent enable row level security;
revoke all on public.push_keys, public.push_sent from anon, authenticated;
revoke all on public.push_subs from anon;
grant select, delete on public.push_subs to authenticated;
drop policy if exists "own subs read" on public.push_subs;
drop policy if exists "own subs delete" on public.push_subs;
drop policy if exists "members only" on public.push_subs;
create policy "own subs read" on public.push_subs for select to authenticated using (user_id = (select auth.uid()));
create policy "own subs delete" on public.push_subs for delete to authenticated using (user_id = (select auth.uid()));
create policy "members only" on public.push_subs as restrictive for all to authenticated using ((select public.is_member())) with check ((select public.is_member()));
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text, p_ua text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_member() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.push_subs (user_id, endpoint, p256dh, auth, ua) values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua;
end $$;
revoke execute on function public.save_push_sub(text,text,text,text) from public, anon;
grant execute on function public.save_push_sub(text,text,text,text) to authenticated;
insert into public.push_keys (name, value) values ('cron_secret', md5(random()::text || clock_timestamp()::text) || md5(clock_timestamp()::text || random()::text)) on conflict do nothing;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
select cron.unschedule('exam-push') where exists (select 1 from cron.job where jobname = 'exam-push');
select cron.schedule('exam-push', '*/10 * * * *', $cron$ select net.http_post(url := 'https://jvoiwfhhelblkclfzbne.supabase.co/functions/v1/exam-push', headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.push_keys where name = 'cron_secret')), body := '{"mode":"cron"}'::jsonb, timeout_milliseconds := 25000) $cron$);

-- service_role (used only by the exam-push function) needs explicit grants
grant select, insert, update, delete on public.push_keys, public.push_sent to service_role;
grant select, delete on public.push_subs to service_role;
grant select on public.courses, public.profiles to service_role;
