-- 0003 Attempts, answers, points ledger, notifications, and the single finalization routine.
-- API roles may only SELECT their own rows. Every mutation goes through SECURITY DEFINER RPCs.

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id),
  user_id uuid not null references public.profiles (user_id),
  quiz_date date not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'finalized')),
  finalization_type text check (finalization_type in ('manual', 'timeout')),
  started_at timestamptz not null,
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  finalized_at timestamptz,
  score integer check (score between 0 and 100),
  correct_count integer check (correct_count >= 0),
  incorrect_count integer check (incorrect_count >= 0),
  unanswered_count integer check (unanswered_count >= 0),
  time_taken_seconds numeric(9, 3) check (time_taken_seconds >= 0),
  points_awarded integer check (points_awarded between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, quiz_id),            -- one consumed attempt per user per official quiz
  unique (id, quiz_id),
  check (deadline_at > started_at),
  check ((status = 'finalized') = (finalized_at is not null)),
  check ((status = 'finalized') = (finalization_type is not null)),
  check (status = 'in_progress' or (score is not null and correct_count is not null and incorrect_count is not null
         and unanswered_count is not null and time_taken_seconds is not null and points_awarded = score))
);
create index attempts_user_idx on public.attempts (user_id, quiz_date desc);
create index attempts_quiz_final_idx on public.attempts (quiz_id, status);
create index attempts_due_idx on public.attempts (deadline_at) where status = 'in_progress';
create index attempts_date_rank_idx on public.attempts (quiz_date, score desc, time_taken_seconds, finalized_at) where status = 'finalized';
alter table public.attempts enable row level security;
revoke all on public.attempts from anon, authenticated;
grant select on public.attempts to authenticated;
create policy attempts_select_own on public.attempts for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

create or replace function private.attempts_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'DQ_APPEND_ONLY' using errcode = 'P0001';
  end if;
  if old.status = 'finalized' then
    raise exception 'DQ_ATTEMPT_FINALIZED' using errcode = 'P0001';
  end if;
  if new.user_id <> old.user_id or new.quiz_id <> old.quiz_id or new.started_at <> old.started_at
     or new.deadline_at <> old.deadline_at or new.quiz_date <> old.quiz_date then
    raise exception 'DQ_FORBIDDEN' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger attempts_guard before update or delete on public.attempts
  for each row execute function private.attempts_guard();
create trigger attempts_touch before update on public.attempts
  for each row execute function private.touch_updated_at();

create table public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null,
  quiz_id uuid not null,
  quiz_question_id uuid not null,
  selected_option smallint not null check (selected_option between 0 and 3),
  is_correct boolean,          -- set only by finalization; null while the attempt is in progress
  answered_at timestamptz not null default now(),
  unique (attempt_id, quiz_question_id),
  -- Composite FKs: an answer can only reference a question that belongs to the attempt's own quiz.
  foreign key (attempt_id, quiz_id) references public.attempts (id, quiz_id) on delete cascade,
  foreign key (quiz_question_id, quiz_id) references public.quiz_questions (id, quiz_id)
);
alter table public.attempt_answers enable row level security;
revoke all on public.attempt_answers from anon, authenticated;
grant select (id, attempt_id, quiz_question_id, selected_option, answered_at) on public.attempt_answers to authenticated;
create policy attempt_answers_select_own on public.attempt_answers for select to authenticated
  using (exists (select 1 from public.attempts a where a.id = attempt_id and (a.user_id = auth.uid() or private.is_admin())));

create or replace function private.attempt_answers_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_status text;
  v_deadline timestamptz;
  v_attempt uuid := coalesce(new.attempt_id, old.attempt_id);
begin
  select status, deadline_at into v_status, v_deadline from public.attempts where id = v_attempt;
  if v_status = 'finalized' then
    raise exception 'DQ_ATTEMPT_FINALIZED' using errcode = 'P0001';
  end if;
  -- Finalization only fills is_correct; any other change must happen before the deadline.
  if tg_op = 'UPDATE' and new.selected_option = old.selected_option and new.quiz_question_id = old.quiz_question_id then
    return new;
  end if;
  if private.clock() >= v_deadline then
    raise exception 'DQ_ATTEMPT_EXPIRED' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger attempt_answers_guard before insert or update or delete on public.attempt_answers
  for each row execute function private.attempt_answers_guard();

-- ---------------------------------------------------------------- points ledger (append-only)
create table public.points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id),
  quiz_id uuid not null references public.quizzes (id),
  attempt_id uuid not null unique references public.attempts (id),   -- one official award per attempt
  quiz_date date not null,
  points integer not null check (points between 0 and 100),
  event_type text not null default 'daily_quiz_award' check (event_type in ('daily_quiz_award')),
  created_at timestamptz not null default now()
);
create index points_ledger_user_idx on public.points_ledger (user_id, quiz_date);
create index points_ledger_date_idx on public.points_ledger (quiz_date, user_id);
alter table public.points_ledger enable row level security;
revoke all on public.points_ledger from anon, authenticated;
grant select on public.points_ledger to authenticated;
create policy points_ledger_select_own on public.points_ledger for select to authenticated
  using (user_id = auth.uid() or private.is_admin());
create trigger points_ledger_append_only before update or delete on public.points_ledger
  for each row execute function private.audit_immutable();

-- ---------------------------------------------------------------- notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id),
  type text not null check (type in ('attempt_timed_out')),
  title text not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------- finalization core
-- The only place where scores, correctness, points and official elapsed time are computed.
-- Idempotent and serialised per attempt via the row lock. Never called directly by API roles.
create or replace function private.finalize_attempt_core(p_attempt_id uuid, p_reason text)
returns public.attempts
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.attempts;
  v_q public.quizzes;
  v_now timestamptz := private.clock();
  v_effective_end timestamptz;
  v_reason text;
  v_total integer;
  v_correct integer;
  v_incorrect integer;
  v_score integer;
begin
  select * into v_a from public.attempts where id = p_attempt_id for update;
  if not found then perform private.fail('DQ_ATTEMPT_NOT_FOUND'); end if;
  if v_a.status = 'finalized' then return v_a; end if;   -- safe retry

  select * into v_q from public.quizzes where id = v_a.quiz_id;
  v_effective_end := least(v_now, v_a.deadline_at);
  -- A "manual" submit that arrives at/after the deadline is a timeout; the official time is capped at the deadline.
  v_reason := case when v_now >= v_a.deadline_at then 'timeout' else p_reason end;

  update public.attempt_answers aa
     set is_correct = (aa.selected_option = qq.snap_correct_index)
    from public.quiz_questions qq
   where qq.id = aa.quiz_question_id and aa.attempt_id = v_a.id;

  select count(*) into v_total from public.quiz_questions where quiz_id = v_a.quiz_id;
  select count(*) filter (where is_correct), count(*) filter (where not is_correct)
    into v_correct, v_incorrect
    from public.attempt_answers where attempt_id = v_a.id;
  v_score := v_correct * v_q.points_per_correct;

  update public.attempts set
    status = 'finalized',
    finalization_type = v_reason,
    submitted_at = case when v_reason = 'manual' then v_effective_end end,
    finalized_at = v_now,
    score = v_score,
    correct_count = v_correct,
    incorrect_count = v_incorrect,
    unanswered_count = v_total - v_correct - v_incorrect,
    time_taken_seconds = round(extract(epoch from (v_effective_end - v_a.started_at))::numeric, 3),
    points_awarded = v_score
  where id = v_a.id
  returning * into v_a;

  insert into public.points_ledger (user_id, quiz_id, attempt_id, quiz_date, points, created_at)
  values (v_a.user_id, v_a.quiz_id, v_a.id, v_a.quiz_date, v_score, v_now)
  on conflict (attempt_id) do nothing;

  if v_reason = 'timeout' then
    insert into public.notifications (user_id, type, title, body, metadata, created_at)
    values (v_a.user_id, 'attempt_timed_out', 'Your quiz attempt has ended',
            'Time ran out, so your saved answers were scored automatically. Open your results to review.',
            jsonb_build_object('attempt_id', v_a.id, 'quiz_date', v_a.quiz_date), v_now);
  end if;
  return v_a;
end $$;

-- Finalize every overdue attempt (bounded, skip-locked). Called lazily by leaderboard/admin reads so
-- boards never miss an expired attempt even if its owner never returns. No scheduler required.
create or replace function private.finalize_due_attempts(p_limit integer default 200) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_n integer := 0;
begin
  for v_id in
    select id from public.attempts
    where status = 'in_progress' and deadline_at <= private.clock()
    order by deadline_at limit p_limit for update skip locked
  loop
    perform private.finalize_attempt_core(v_id, 'timeout');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
