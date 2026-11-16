-- 0004 Learner RPCs. All are SECURITY DEFINER with search_path = '' and check auth.uid() themselves.
-- Error codes are stable strings (DQ_*) raised with SQLSTATE P0001; the app maps them to user messages.

create or replace function private.attempt_json(a public.attempts) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'attempt_id', a.id, 'quiz_id', a.quiz_id, 'quiz_date', a.quiz_date, 'status', a.status,
    'finalization_type', a.finalization_type, 'started_at', a.started_at, 'deadline_at', a.deadline_at,
    'finalized_at', a.finalized_at, 'score', a.score, 'correct_count', a.correct_count,
    'incorrect_count', a.incorrect_count, 'unanswered_count', a.unanswered_count,
    'time_taken_seconds', a.time_taken_seconds, 'points_awarded', a.points_awarded,
    'server_now', private.clock())
$$;

create or replace function private.finalize_user_expired(p_uid uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_n integer := 0;
begin
  for v_id in select id from public.attempts
              where user_id = p_uid and status = 'in_progress' and deadline_at <= private.clock()
              order by deadline_at for update
  loop
    perform private.finalize_attempt_core(v_id, 'timeout');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Idempotent recovery: finalize the caller's overdue attempts (browser closed, offline, etc.).
create or replace function public.finalize_my_expired_attempts() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active_user();
begin
  return private.finalize_user_expired(v_uid);
end $$;

-- Read-only view of today's official quiz and the caller's attempt. Never returns questions.
create or replace function public.get_daily_quiz_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_now timestamptz := private.clock();
  v_today date := private.ist_today();
  v_q public.quizzes;
  v_a public.attempts;
  v_avail text := 'none';
begin
  perform private.finalize_user_expired(v_uid);
  select * into v_q from public.quizzes where quiz_date = v_today and status in ('scheduled', 'published');
  if found then
    v_avail := case when v_now < v_q.starts_at then 'upcoming' when v_now < v_q.ends_at then 'open' else 'closed' end;
    select * into v_a from public.attempts where user_id = v_uid and quiz_id = v_q.id;
  end if;
  return jsonb_build_object(
    'server_now', v_now, 'ist_date', v_today, 'availability', v_avail,
    'quiz', case when v_q.id is null then null else jsonb_build_object(
      'id', v_q.id, 'title', v_q.title, 'description', v_q.description, 'quiz_date', v_q.quiz_date,
      'starts_at', v_q.starts_at, 'ends_at', v_q.ends_at, 'question_count', 10,
      'duration_seconds', v_q.duration_seconds) end,
    'attempt', case when v_a.id is null then null else private.attempt_json(v_a) end);
end $$;

-- Start (or resume / return existing result for) today's official attempt. Safe under concurrent calls.
create or replace function public.start_daily_attempt() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_now timestamptz := private.clock();
  v_q public.quizzes;
  v_a public.attempts;
begin
  perform private.finalize_user_expired(v_uid);
  select * into v_q from public.quizzes
   where status in ('scheduled', 'published') and starts_at <= v_now and v_now < ends_at;
  if not found then perform private.fail('DQ_QUIZ_NOT_OPEN'); end if;

  insert into public.attempts (quiz_id, user_id, quiz_date, started_at, deadline_at)
  values (v_q.id, v_uid, v_q.quiz_date, v_now,
          least(v_now + make_interval(secs => v_q.duration_seconds), v_q.ends_at))
  on conflict (user_id, quiz_id) do nothing;

  select * into v_a from public.attempts where user_id = v_uid and quiz_id = v_q.id;
  return private.attempt_json(v_a);
end $$;

-- Answer-free content for an in-progress attempt, plus the caller's saved selections.
create or replace function public.get_attempt_content(p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_a public.attempts;
begin
  select * into v_a from public.attempts where id = p_attempt_id and user_id = v_uid;
  if not found then perform private.fail('DQ_ATTEMPT_NOT_FOUND'); end if;
  if v_a.status = 'in_progress' and v_a.deadline_at <= private.clock() then
    v_a := private.finalize_attempt_core(v_a.id, 'timeout');
  end if;
  if v_a.status <> 'in_progress' then
    return jsonb_build_object('attempt', private.attempt_json(v_a), 'questions', '[]'::jsonb, 'answers', '{}'::jsonb);
  end if;
  return jsonb_build_object(
    'attempt', private.attempt_json(v_a),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', qq.id, 'order', qq.display_order, 'prompt', qq.snap_prompt, 'category', qq.snap_category,
        'options', (select jsonb_agg(o ->> 'text' order by ord) from jsonb_array_elements(qq.snap_options) with ordinality t(o, ord))
      ) order by qq.display_order), '[]'::jsonb)
      from public.quiz_questions qq where qq.quiz_id = v_a.quiz_id),
    'answers', (select coalesce(jsonb_object_agg(aa.quiz_question_id::text, aa.selected_option), '{}'::jsonb)
                from public.attempt_answers aa where aa.attempt_id = v_a.id));
end $$;

-- Persist one selection. p_selected = null clears it. Returns {saved, reason?, server_now}.
create or replace function public.save_attempt_answer(p_attempt_id uuid, p_quiz_question_id uuid, p_selected integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_a public.attempts;
begin
  select * into v_a from public.attempts where id = p_attempt_id and user_id = v_uid for update;
  if not found then perform private.fail('DQ_ATTEMPT_NOT_FOUND'); end if;
  if v_a.status <> 'in_progress' then
    return jsonb_build_object('saved', false, 'reason', 'finalized', 'server_now', private.clock());
  end if;
  if private.clock() >= v_a.deadline_at then
    perform private.finalize_attempt_core(v_a.id, 'timeout');
    return jsonb_build_object('saved', false, 'reason', 'expired', 'server_now', private.clock());
  end if;
  if not exists (select 1 from public.quiz_questions where id = p_quiz_question_id and quiz_id = v_a.quiz_id) then
    perform private.fail('DQ_INVALID_QUESTION');
  end if;
  if p_selected is null then
    delete from public.attempt_answers where attempt_id = v_a.id and quiz_question_id = p_quiz_question_id;
  else
    if p_selected not between 0 and 3 then perform private.fail('DQ_INVALID_INPUT'); end if;
    insert into public.attempt_answers (attempt_id, quiz_id, quiz_question_id, selected_option, answered_at)
    values (v_a.id, v_a.quiz_id, p_quiz_question_id, p_selected, private.clock())
    on conflict (attempt_id, quiz_question_id)
    do update set selected_option = excluded.selected_option, answered_at = excluded.answered_at;
  end if;
  return jsonb_build_object('saved', true, 'server_now', private.clock());
end $$;

-- Final submission. Idempotent: repeated calls return the same finalized result.
create or replace function public.finalize_attempt(p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_a public.attempts;
begin
  perform 1 from public.attempts where id = p_attempt_id and user_id = v_uid;
  if not found then perform private.fail('DQ_ATTEMPT_NOT_FOUND'); end if;
  v_a := private.finalize_attempt_core(p_attempt_id, 'manual');
  return private.attempt_json(v_a);
end $$;

-- Review: correct answers and explanations only after finalization and when the reveal policy permits.
create or replace function public.get_my_quiz_review(p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_a public.attempts;
  v_q public.quizzes;
  v_reveal boolean;
begin
  select * into v_a from public.attempts where id = p_attempt_id and user_id = v_uid;
  if not found then perform private.fail('DQ_ATTEMPT_NOT_FOUND'); end if;
  if v_a.status = 'in_progress' and v_a.deadline_at <= private.clock() then
    v_a := private.finalize_attempt_core(v_a.id, 'timeout');
  end if;
  if v_a.status <> 'finalized' then perform private.fail('DQ_NOT_FINALIZED'); end if;
  select * into v_q from public.quizzes where id = v_a.quiz_id;
  v_reveal := v_q.reveal_policy = 'after_finalization' or private.clock() >= v_q.ends_at;
  return jsonb_build_object(
    'attempt', private.attempt_json(v_a),
    'quiz', jsonb_build_object('id', v_q.id, 'title', v_q.title, 'quiz_date', v_q.quiz_date, 'ends_at', v_q.ends_at),
    'revealed', v_reveal,
    'questions', case when not v_reveal then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', qq.id, 'order', qq.display_order, 'prompt', qq.snap_prompt, 'category', qq.snap_category,
        'options', (select jsonb_agg(o ->> 'text' order by ord) from jsonb_array_elements(qq.snap_options) with ordinality t(o, ord)),
        'selected_option', aa.selected_option, 'correct_index', qq.snap_correct_index,
        'is_correct', coalesce(aa.is_correct, false), 'explanation', qq.snap_explanation,
        'source_reference', qq.snap_source_reference) order by qq.display_order), '[]'::jsonb)
      from public.quiz_questions qq
      left join public.attempt_answers aa on aa.quiz_question_id = qq.id and aa.attempt_id = v_a.id
      where qq.quiz_id = v_a.quiz_id) end);
end $$;

create or replace function public.get_my_quiz_history(p_limit integer default 20, p_before date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
begin
  perform private.finalize_user_expired(v_uid);
  return (select coalesce(jsonb_agg(r order by r.quiz_date desc), '[]'::jsonb) from (
    select a.id as attempt_id, a.quiz_date, q.title, a.status, a.finalization_type, a.score, a.correct_count,
           a.incorrect_count, a.unanswered_count, a.points_awarded, a.time_taken_seconds, a.finalized_at
    from public.attempts a join public.quizzes q on q.id = a.quiz_id
    where a.user_id = v_uid and (p_before is null or a.quiz_date < p_before)
    order by a.quiz_date desc limit v_limit) r);
end $$;

-- Month calendar of the caller's own participation. States: completed, in_progress, missed, available, upcoming.
create or replace function public.get_my_quiz_calendar(p_year integer, p_month integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_first date;
  v_next date;
begin
  if p_year not between 2000 and 2200 or p_month not between 1 and 12 then perform private.fail('DQ_INVALID_INPUT'); end if;
  perform private.finalize_user_expired(v_uid);
  v_first := make_date(p_year, p_month, 1);
  v_next := (v_first + interval '1 month')::date;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'date', q.quiz_date, 'attempt_id', a.id, 'score', a.score,
      'state', case
        when a.status = 'finalized' then 'completed'
        when a.status = 'in_progress' then 'in_progress'
        when private.clock() >= q.ends_at then 'missed'
        when private.clock() >= q.starts_at then 'available'
        else 'upcoming' end) order by q.quiz_date), '[]'::jsonb)
    from public.quizzes q
    left join public.attempts a on a.quiz_id = q.id and a.user_id = v_uid
    where q.quiz_date >= v_first and q.quiz_date < v_next
      and (q.status in ('scheduled', 'published') or a.id is not null));
end $$;

-- ---------------------------------------------------------------- notifications
create or replace function public.get_my_notifications(p_limit integer default 20, p_before timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
begin
  perform private.finalize_user_expired(v_uid);
  return jsonb_build_object(
    'unread', (select count(*) from public.notifications where user_id = v_uid and read_at is null),
    'items', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb) from (
      select id, type, title, body, metadata, read_at, created_at from public.notifications
      where user_id = v_uid and (p_before is null or created_at < p_before)
      order by created_at desc limit v_limit) n));
end $$;

create or replace function public.mark_my_notification_read(p_notification_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active_user();
begin
  update public.notifications set read_at = coalesce(read_at, private.clock())
   where id = p_notification_id and user_id = v_uid;
  return found;
end $$;

create or replace function public.mark_all_my_notifications_read() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_active_user();
  v_n integer;
begin
  update public.notifications set read_at = private.clock() where user_id = v_uid and read_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
