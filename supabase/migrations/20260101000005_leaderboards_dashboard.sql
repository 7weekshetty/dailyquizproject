-- 0005 Leaderboards, ranks, dashboard metrics, streaks.
--
-- Ranking policy (shared competition ranks, e.g. 1,2,2,4; display order breaks remaining ties by user_id
-- but never changes rank):
--   Daily     : score desc, time_taken_seconds asc, finalized_at asc
--   Weekly /
--   All-time  : total points desc, total correct desc, latest contributing finalized_at asc
-- Only FINALIZED official attempts from ACTIVE accounts count. Practice never contributes (it does not exist yet).
-- Weeks are Monday..Sunday by IST quiz_date, i.e. Monday 00:00 IST (inclusive) to next Monday 00:00 IST (exclusive).

create or replace function private.lb_daily(p_date date)
returns table (user_id uuid, rank integer, display_name text, points integer, correct_count integer,
               time_taken_seconds numeric, finalized_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.user_id,
         (rank() over (order by a.score desc, a.time_taken_seconds asc, a.finalized_at asc))::integer,
         p.display_name, a.score, a.correct_count, a.time_taken_seconds, a.finalized_at
  from public.attempts a
  join public.points_ledger l on l.attempt_id = a.id
  join public.profiles p on p.user_id = a.user_id
  where a.quiz_date = p_date and a.status = 'finalized' and p.account_status = 'active'
$$;

-- p_start inclusive, p_end exclusive; null = unbounded.
create or replace function private.lb_period(p_start date, p_end date)
returns table (user_id uuid, rank integer, display_name text, points integer, correct_count integer,
               time_taken_seconds numeric, finalized_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.user_id,
         (rank() over (order by sum(l.points) desc, sum(a.correct_count) desc, max(a.finalized_at) asc))::integer,
         p.display_name, sum(l.points)::integer, sum(a.correct_count)::integer, null::numeric, max(a.finalized_at)
  from public.points_ledger l
  join public.attempts a on a.id = l.attempt_id and a.status = 'finalized'
  join public.profiles p on p.user_id = l.user_id
  where p.account_status = 'active'
    and (p_start is null or l.quiz_date >= p_start)
    and (p_end is null or l.quiz_date < p_end)
  group by l.user_id, p.display_name
$$;

create or replace function private.lb_rows(p_type text, p_date date)
returns table (user_id uuid, rank integer, display_name text, points integer, correct_count integer,
               time_taken_seconds numeric, finalized_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_ws date;
begin
  if p_type = 'daily' then
    return query select * from private.lb_daily(p_date);
  elsif p_type = 'weekly' then
    v_ws := date_trunc('week', p_date)::date;   -- ISO week: Monday
    return query select * from private.lb_period(v_ws, v_ws + 7);
  elsif p_type = 'alltime' then
    return query select * from private.lb_period(null, null);
  else
    perform private.fail('DQ_INVALID_INPUT');
  end if;
end $$;

-- Public-safe leaderboard: only display name, rank, points and totals. Also returns the caller's own row
-- (`me`) even when outside the visible page. Page size is capped at 100.
create or replace function public.get_leaderboard(
  p_type text, p_date date default null, p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_date date := coalesce(p_date, private.ist_today());
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_start date;
  v_end date;
  v_result jsonb;
begin
  if p_type not in ('daily', 'weekly', 'alltime') then perform private.fail('DQ_INVALID_INPUT'); end if;
  perform private.finalize_due_attempts(200);
  if p_type = 'weekly' then v_start := date_trunc('week', v_date)::date; v_end := v_start + 7;
  elsif p_type = 'daily' then v_start := v_date; v_end := v_date + 1; end if;

  with lb as materialized (select * from private.lb_rows(p_type, v_date))
  select jsonb_build_object(
    'type', p_type, 'period_start', v_start, 'period_end', v_end, 'server_now', private.clock(),
    'total', (select count(*) from lb),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object(
               'rank', r.rank, 'display_name', r.display_name, 'points', r.points,
               'correct_count', r.correct_count, 'time_taken_seconds', r.time_taken_seconds,
               'is_me', r.user_id = v_uid) order by r.rank, r.user_id), '[]'::jsonb)
             from (select * from lb order by rank, user_id limit v_limit offset v_offset) r),
    'me', (select jsonb_build_object('rank', m.rank, 'display_name', m.display_name, 'points', m.points,
                                     'correct_count', m.correct_count, 'time_taken_seconds', m.time_taken_seconds)
           from lb m where m.user_id = v_uid))
  into v_result;
  return v_result;
end $$;

-- Equivalent lookup for dashboards: the caller's own rank for a board/period.
create or replace function public.get_my_rank(p_type text, p_date date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_date date := coalesce(p_date, private.ist_today());
begin
  if p_type not in ('daily', 'weekly', 'alltime') then perform private.fail('DQ_INVALID_INPUT'); end if;
  perform private.finalize_due_attempts(200);
  return (select jsonb_build_object('rank', m.rank, 'points', m.points, 'participants',
            (select count(*) from private.lb_rows(p_type, v_date)))
          from private.lb_rows(p_type, v_date) m where m.user_id = v_uid);
end $$;

-- ---------------------------------------------------------------- streaks
-- Participation day = IST quiz_date of a finalized official attempt. Mirrors computeStreaks() in src/lib/domain.mjs.
create or replace function private.streaks(p_uid uuid, p_today date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with d as (
    select distinct quiz_date from public.attempts where user_id = p_uid and status = 'finalized'
  ), g as (
    select quiz_date, quiz_date - (row_number() over (order by quiz_date))::integer as grp from d
  ), runs as (
    select count(*)::integer as len, max(quiz_date) as last_day from g group by grp
  )
  select jsonb_build_object(
    'current', coalesce((select len from runs where last_day >= p_today - 1 order by last_day desc limit 1), 0),
    'longest', coalesce((select max(len) from runs), 0))
$$;

create or replace function public.get_my_dashboard_metrics() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_today date := private.ist_today();
begin
  perform private.finalize_user_expired(v_uid);
  perform private.finalize_due_attempts(200);
  return jsonb_build_object(
    'server_now', private.clock(),
    'total_points', (select coalesce(sum(points), 0) from public.points_ledger where user_id = v_uid),
    'quizzes_completed', (select count(*) from public.attempts where user_id = v_uid and status = 'finalized'),
    'average_score', (select round(avg(score)::numeric, 1) from public.attempts where user_id = v_uid and status = 'finalized'),
    'accuracy_percent', (select case when sum(correct_count + incorrect_count + unanswered_count) > 0
        then round(100.0 * sum(correct_count) / sum(correct_count + incorrect_count + unanswered_count), 1) end
        from public.attempts where user_id = v_uid and status = 'finalized'),
    'streak', private.streaks(v_uid, v_today),
    'daily_rank', (select jsonb_build_object('rank', m.rank, 'points', m.points) from private.lb_daily(v_today) m where m.user_id = v_uid),
    'weekly_rank', (select jsonb_build_object('rank', m.rank, 'points', m.points)
                    from private.lb_period(date_trunc('week', v_today)::date, date_trunc('week', v_today)::date + 7) m where m.user_id = v_uid),
    'alltime_rank', (select jsonb_build_object('rank', m.rank, 'points', m.points) from private.lb_period(null, null) m where m.user_id = v_uid),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('attempt_id', r.id, 'quiz_date', r.quiz_date, 'score', r.score,
                 'correct_count', r.correct_count) order by r.quiz_date desc), '[]'::jsonb)
               from (select id, quiz_date, score, correct_count from public.attempts
                     where user_id = v_uid and status = 'finalized' order by quiz_date desc limit 14) r));
end $$;

-- Daily points for the caller over the last N IST days (zero-filled so the chart is honest about gaps).
create or replace function public.get_my_official_activity(p_days integer default 14) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_days integer := least(greatest(coalesce(p_days, 14), 1), 90);
  v_today date := private.ist_today();
begin
  perform private.finalize_user_expired(v_uid);
  return (select coalesce(jsonb_agg(jsonb_build_object('date', d::date, 'points', coalesce(l.points, 0),
            'participated', l.points is not null) order by d), '[]'::jsonb)
          from generate_series((v_today - (v_days - 1))::timestamp, v_today::timestamp, interval '1 day') d
          left join public.points_ledger l on l.user_id = v_uid and l.quiz_date = d::date);
end $$;
