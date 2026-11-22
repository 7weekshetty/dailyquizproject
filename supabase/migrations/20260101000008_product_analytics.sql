-- 0008 Product analytics: a minimal first-party event log and a retention report for admins.
-- Only four numbers matter for the "build a daily habit" outcome: do new learners come back, and how many days a week
-- do they finish a quiz. No free-text, no device data, no third parties. Rows are removed with the learner's profile.

create table public.events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  name text not null check (name in ('app_open', 'quiz_start', 'quiz_submit')),
  ist_date date not null,
  created_at timestamptz not null default now()
);
create index events_user_date_idx on public.events (user_id, ist_date);
-- At most one app_open per learner per IST day, so a busy session does not write a row per page view.
create unique index events_daily_open_uk on public.events (user_id, ist_date) where name = 'app_open';

alter table public.events enable row level security;   -- no policies: API roles see nothing
revoke all on public.events from anon, authenticated;

-- Learners record their own activity through this RPC only. Unknown names are ignored, never trusted.
create or replace function public.track_event(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
begin
  if p_name not in ('app_open', 'quiz_start', 'quiz_submit') then return; end if;
  insert into public.events (user_id, name, ist_date)
  values (v_uid, p_name, (private.clock() at time zone 'Asia/Kolkata')::date)
  on conflict do nothing;
end $$;

-- Retention for learners who joined in the last 28 IST days. "Active" = opened the app or started/submitted a quiz.
create or replace function public.admin_get_retention() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (private.clock() at time zone 'Asia/Kolkata')::date;
  v jsonb;
begin
  perform private.require_admin();
  with u as (
    select user_id, (created_at at time zone 'Asia/Kolkata')::date as d0
      from public.profiles
     where role = 'learner' and (created_at at time zone 'Asia/Kolkata')::date >= v_today - 28
  ),
  act as (select user_id, ist_date from public.events group by user_id, ist_date),
  r as (
    select u.user_id, u.d0,
           exists (select 1 from act a where a.user_id = u.user_id and a.ist_date = u.d0 + 1) as d1,
           exists (select 1 from act a where a.user_id = u.user_id and a.ist_date between u.d0 + 1 and u.d0 + 7) as d7
      from u
  ),
  wk as (
    select user_id, count(distinct ist_date) as days
      from public.events
     where name = 'quiz_submit' and ist_date > v_today - 7
     group by user_id
  )
  select jsonb_build_object(
    'new_learners_28d', (select count(*) from u),
    'd1_eligible', (select count(*) from r where d0 <= v_today - 1),
    'd1_returned', (select count(*) from r where d0 <= v_today - 1 and d1),
    'd7_eligible', (select count(*) from r where d0 <= v_today - 7),
    'd7_returned', (select count(*) from r where d0 <= v_today - 7 and d7),
    'active_quiz_learners_7d', (select count(*) from wk),
    'learners_4plus_days_7d', (select count(*) from wk where days >= 4),
    'avg_quiz_days_7d', (select round(avg(days)::numeric, 1) from wk)
  ) into v;
  return v;
end $$;

-- Grants (see 0007): authenticated may call the RPCs; each re-checks identity/role internally.
revoke all on function public.track_event(text), public.admin_get_retention() from public, anon;
grant execute on function public.track_event(text), public.admin_get_retention() to authenticated, service_role;
