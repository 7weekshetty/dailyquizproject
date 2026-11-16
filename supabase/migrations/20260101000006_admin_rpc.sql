-- 0006 Admin RPCs. Every function begins with private.require_admin(); a hidden button is never authorization.
-- Mutations write to the append-only audit log. Invalid input surfaces as DQ_INVALID_INPUT (no SQL internals).

create or replace function private.slugify(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(btrim(p)), '[^a-z0-9]+', '-', 'g'), '-')
$$;

-- ---------------------------------------------------------------- categories
create or replace function public.admin_save_category(p_id uuid, p_name text, p_description text, p_is_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_slug text := private.slugify(p_name);
begin
  perform private.require_admin();
  if v_slug = '' then perform private.fail('DQ_INVALID_INPUT'); end if;
  if p_id is null then
    insert into public.categories (name, slug, description, is_active)
    values (btrim(p_name), v_slug, nullif(btrim(p_description), ''), coalesce(p_is_active, true))
    returning id into v_id;
    perform private.write_audit('category.create', 'category', v_id::text, jsonb_build_object('name', btrim(p_name)));
  else
    update public.categories set name = btrim(p_name), slug = v_slug, description = nullif(btrim(p_description), ''),
           is_active = coalesce(p_is_active, is_active)
     where id = p_id returning id into v_id;
    if v_id is null then perform private.fail('DQ_NOT_FOUND'); end if;
    perform private.write_audit('category.update', 'category', v_id::text,
            jsonb_build_object('name', btrim(p_name), 'is_active', p_is_active));
  end if;
  return v_id;
exception
  when unique_violation then raise exception 'DQ_DUPLICATE' using errcode = 'P0001';
  when check_violation or not_null_violation then raise exception 'DQ_INVALID_INPUT' using errcode = 'P0001';
end $$;

create or replace function public.admin_get_categories() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug,
      'description', c.description, 'is_active', c.is_active,
      'question_count', (select count(*) from public.questions q where q.category_id = c.id)) order by c.name), '[]'::jsonb)
    from public.categories c);
end $$;

-- ---------------------------------------------------------------- questions
create or replace function private.options_from_array(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('text', btrim(e)) order by ord), '[]'::jsonb)
  from jsonb_array_elements_text(p) with ordinality t(e, ord)
$$;

create or replace function public.admin_save_question(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_admin();
  v_id uuid;
  v_old public.questions;
  v_opts jsonb;
  v_src text := nullif(btrim(coalesce(p ->> 'source_reference', '')), '');
begin
  if jsonb_typeof(p -> 'options') is distinct from 'array' then perform private.fail('DQ_INVALID_INPUT'); end if;
  v_opts := private.options_from_array(p -> 'options');
  if p_id is null then
    insert into public.questions (category_id, prompt, options, correct_index, explanation, difficulty,
        source_reference, source_published_on, event_date, created_by)
    values ((p ->> 'category_id')::uuid, btrim(p ->> 'prompt'), v_opts, (p ->> 'correct_index')::smallint,
        btrim(p ->> 'explanation'), p ->> 'difficulty', v_src,
        nullif(p ->> 'source_published_on', '')::date, nullif(p ->> 'event_date', '')::date, v_uid)
    returning id into v_id;
    perform private.write_audit('question.create', 'question', v_id::text, '{}');
  else
    select * into v_old from public.questions where id = p_id for update;
    if not found then perform private.fail('DQ_NOT_FOUND'); end if;
    if v_old.verification_status = 'archived' then perform private.fail('DQ_INVALID_TRANSITION'); end if;
    update public.questions set
        category_id = (p ->> 'category_id')::uuid, prompt = btrim(p ->> 'prompt'), options = v_opts,
        correct_index = (p ->> 'correct_index')::smallint, explanation = btrim(p ->> 'explanation'),
        difficulty = p ->> 'difficulty', source_reference = v_src,
        source_published_on = nullif(p ->> 'source_published_on', '')::date,
        event_date = nullif(p ->> 'event_date', '')::date,
        verification_status = case when verification_status = 'pending_verification' then 'draft' else verification_status end
      where id = p_id returning id into v_id;
    perform private.write_audit('question.update', 'question', v_id::text,
        jsonb_build_object('was_verified', v_old.verification_status = 'verified',
                           'content_changed', exists (select 1 from public.questions n where n.id = p_id and n.version > v_old.version)));
    if (select correct_index from public.questions where id = p_id) <> v_old.correct_index then
      perform private.write_audit('question.correct_answer_changed', 'question', v_id::text,
          jsonb_build_object('from_index', v_old.correct_index, 'to_index', (p ->> 'correct_index')::int));
    end if;
  end if;
  return v_id;
exception
  when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation
       or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
    raise exception 'DQ_INVALID_INPUT' using errcode = 'P0001';
end $$;

-- action: submit (draft->pending), withdraw (pending->draft), archive, restore (archived->draft)
create or replace function public.admin_set_question_status(p_id uuid, p_action text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.questions;
  v_new text;
begin
  perform private.require_admin();
  select * into v_q from public.questions where id = p_id for update;
  if not found then perform private.fail('DQ_NOT_FOUND'); end if;
  v_new := case
    when p_action = 'submit' and v_q.verification_status = 'draft' then 'pending_verification'
    when p_action = 'withdraw' and v_q.verification_status = 'pending_verification' then 'draft'
    when p_action = 'archive' and v_q.verification_status <> 'archived' then 'archived'
    when p_action = 'restore' and v_q.verification_status = 'archived' then 'draft'
    else null end;
  if v_new is null then perform private.fail('DQ_INVALID_TRANSITION'); end if;
  update public.questions set verification_status = v_new where id = p_id;
  perform private.write_audit('question.' || p_action, 'question', p_id::text, jsonb_build_object('to', v_new));
  return v_new;
end $$;

create or replace function public.verify_question(p_id uuid, p_decision text, p_notes text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_admin();
  v_q public.questions;
begin
  if p_decision not in ('approve', 'reject') then perform private.fail('DQ_INVALID_INPUT'); end if;
  select * into v_q from public.questions where id = p_id for update;
  if not found then perform private.fail('DQ_NOT_FOUND'); end if;
  if v_q.verification_status <> 'pending_verification' then perform private.fail('DQ_INVALID_TRANSITION'); end if;
  if p_decision = 'approve' then
    -- Editorial policy: a verified question must cite an HTTPS source.
    if v_q.source_reference is null then perform private.fail('DQ_SOURCE_REQUIRED'); end if;
    update public.questions set verification_status = 'verified', verified_by = v_uid, verified_at = private.clock(),
           verification_notes = left(p_notes, 1000) where id = p_id;
  else
    update public.questions set verification_status = 'draft', verification_notes = left(p_notes, 1000) where id = p_id;
  end if;
  perform private.write_audit('question.verify.' || p_decision, 'question', p_id::text, jsonb_build_object('version', v_q.version));
  return case when p_decision = 'approve' then 'verified' else 'draft' end;
end $$;

create or replace function public.get_admin_question_bank(p_filters jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_f jsonb := coalesce(p_filters, '{}');
  v_limit integer := least(greatest(coalesce((v_f ->> 'limit')::int, 25), 1), 100);
  v_offset integer := greatest(coalesce((v_f ->> 'offset')::int, 0), 0);
  v_q text := nullif(btrim(coalesce(v_f ->> 'q', '')), '');
  v_total integer;
  v_rows jsonb;
begin
  perform private.require_admin();
  select count(*) into v_total from public.questions q
   where (v_q is null or q.prompt ilike '%' || replace(replace(v_q, '%', '\%'), '_', '\_') || '%')
     and (v_f ->> 'category_id' is null or q.category_id = (v_f ->> 'category_id')::uuid)
     and (v_f ->> 'difficulty' is null or q.difficulty = v_f ->> 'difficulty')
     and (v_f ->> 'status' is null or q.verification_status = v_f ->> 'status');
  select coalesce(jsonb_agg(r order by r.updated_at desc), '[]'::jsonb) into v_rows from (
    select q.id, q.category_id, c.name as category_name, q.prompt,
           (select jsonb_agg(o ->> 'text' order by ord) from jsonb_array_elements(q.options) with ordinality t(o, ord)) as options,
           q.correct_index, q.explanation, q.difficulty, q.source_reference, q.source_published_on, q.event_date,
           q.verification_status, q.verified_at, q.verification_notes, q.version, q.updated_at
    from public.questions q join public.categories c on c.id = q.category_id
    where (v_q is null or q.prompt ilike '%' || replace(replace(v_q, '%', '\%'), '_', '\_') || '%')
      and (v_f ->> 'category_id' is null or q.category_id = (v_f ->> 'category_id')::uuid)
      and (v_f ->> 'difficulty' is null or q.difficulty = v_f ->> 'difficulty')
      and (v_f ->> 'status' is null or q.verification_status = v_f ->> 'status')
    order by q.updated_at desc limit v_limit offset v_offset) r;
  return jsonb_build_object('total', v_total, 'rows', v_rows);
exception when invalid_text_representation then raise exception 'DQ_INVALID_INPUT' using errcode = 'P0001';
end $$;

create or replace function public.get_question_verification_queue(p_filters jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return public.get_admin_question_bank(coalesce(p_filters, '{}') || jsonb_build_object('status', 'pending_verification'));
end $$;

-- All-or-nothing CSV import. p_rows: [{category, question, options[4], correct_index, explanation, source_url, difficulty}].
-- Returns {ok:false, errors:[{row,field,message}]} without inserting anything when any row is invalid.
create or replace function public.admin_import_questions(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_admin();
  v_errs jsonb := '[]'::jsonb;
  v_row jsonb;
  v_i integer := 0;
  v_cat uuid;
  v_n integer := 0;
  v_correct integer;
  v_prepared jsonb := '[]'::jsonb;
  v_src text;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then perform private.fail('DQ_INVALID_INPUT'); end if;
  if jsonb_array_length(p_rows) > 250 then perform private.fail('DQ_TOO_MANY_ROWS'); end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;   -- row number as in the spreadsheet (header = 1)
    select id into v_cat from public.categories where lower(name) = lower(btrim(coalesce(v_row ->> 'category', ''))) and is_active;
    if v_cat is null then v_errs := v_errs || jsonb_build_object('row', v_i + 1, 'field', 'category', 'message', 'Unknown or inactive category'); end if;
    if btrim(coalesce(v_row ->> 'question', '')) = '' or char_length(v_row ->> 'question') > 1000 then
      v_errs := v_errs || jsonb_build_object('row', v_i + 1, 'field', 'question', 'message', 'Question is required (max 1000 chars)'); end if;
    if jsonb_typeof(v_row -> 'options') is distinct from 'array'
       or not private.valid_options(private.options_from_array(v_row -> 'options')) then
      v_errs := v_errs || jsonb_build_object('row', v_i + 1, 'field', 'options', 'message', 'Exactly four distinct, non-empty options are required'); end if;
    begin v_correct := (v_row ->> 'correct_index')::int; exception when others then v_correct := -1; end;
    if v_correct not between 0 and 3 then
      v_errs := v_errs || jsonb_build_object('row', v_i + 1, 'field', 'correct_option', 'message', 'correct_option must be A-D or 1-4'); end if;
    if btrim(coalesce(v_row ->> 'explanation', '')) = '' then
      v_errs := v_errs || jsonb_build_object('row', v_i + 1, 'field', 'explanation', 'message', 'Explanation is required'); end if;
    v_src := nullif(btrim(coalesce(v_row ->> 'source_url', '')), '');
    if v_src is not null and v_src !~ '^https://[^\s]+$' then
      v_errs := v_errs || jsonb_build_object('row', v_i + 1, 'field', 'source_url', 'message', 'source_url must be an HTTPS URL'); end if;
    if coalesce(v_row ->> 'difficulty', '') not in ('easy', 'medium', 'hard') then
      v_errs := v_errs || jsonb_build_object('row', v_i + 1, 'field', 'difficulty', 'message', 'difficulty must be easy, medium or hard'); end if;
    v_prepared := v_prepared || jsonb_build_object('category_id', v_cat);
  end loop;
  if jsonb_array_length(v_errs) > 0 then return jsonb_build_object('ok', false, 'errors', v_errs, 'inserted', 0); end if;

  insert into public.questions (category_id, prompt, options, correct_index, explanation, difficulty, source_reference, created_by)
  select (select id from public.categories where lower(name) = lower(btrim(r ->> 'category'))),
         btrim(r ->> 'question'), private.options_from_array(r -> 'options'), (r ->> 'correct_index')::smallint,
         btrim(r ->> 'explanation'), r ->> 'difficulty', nullif(btrim(coalesce(r ->> 'source_url', '')), ''), v_uid
  from jsonb_array_elements(p_rows) r;
  get diagnostics v_n = row_count;
  perform private.write_audit('question.import', 'question', null, jsonb_build_object('rows', v_n));
  return jsonb_build_object('ok', true, 'errors', '[]'::jsonb, 'inserted', v_n);
end $$;

-- ---------------------------------------------------------------- quizzes
create or replace function public.admin_save_quiz(p_id uuid, p_title text, p_description text, p_quiz_date date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_admin();
  v_id uuid;
begin
  if p_quiz_date is null then perform private.fail('DQ_INVALID_INPUT'); end if;
  if p_id is null then
    insert into public.quizzes (title, description, quiz_date, starts_at, ends_at, created_by)
    values (btrim(p_title), nullif(btrim(p_description), ''), p_quiz_date, now(), now() + interval '1 day', v_uid)
    returning id into v_id;
    perform private.write_audit('quiz.create', 'quiz', v_id::text, jsonb_build_object('quiz_date', p_quiz_date));
  else
    update public.quizzes set title = btrim(p_title), description = nullif(btrim(p_description), ''), quiz_date = p_quiz_date
     where id = p_id returning id into v_id;
    if v_id is null then perform private.fail('DQ_NOT_FOUND'); end if;
    perform private.write_audit('quiz.update', 'quiz', v_id::text, jsonb_build_object('quiz_date', p_quiz_date));
  end if;
  return v_id;
exception
  when check_violation or not_null_violation then raise exception 'DQ_INVALID_INPUT' using errcode = 'P0001';
end $$;

-- Replace the ordered question list of a DRAFT quiz atomically. p_question_ids order = display order.
create or replace function public.admin_set_quiz_questions(p_quiz_id uuid, p_question_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_n integer := coalesce(array_length(p_question_ids, 1), 0);
begin
  perform private.require_admin();
  select status into v_status from public.quizzes where id = p_quiz_id for update;
  if v_status is null then perform private.fail('DQ_NOT_FOUND'); end if;
  if v_status <> 'draft' then perform private.fail('DQ_QUIZ_LOCKED'); end if;
  if v_n > 10 then perform private.fail('DQ_INVALID_INPUT'); end if;
  if (select count(distinct x) from unnest(p_question_ids) x) <> v_n then perform private.fail('DQ_DUPLICATE_QUESTION'); end if;
  if (select count(*) from public.questions where id = any (p_question_ids) and verification_status = 'verified') <> v_n then
    perform private.fail('DQ_QUESTION_NOT_VERIFIED');
  end if;
  delete from public.quiz_questions where quiz_id = p_quiz_id;
  insert into public.quiz_questions (quiz_id, question_id, display_order)
  select p_quiz_id, q, ord from unnest(p_question_ids) with ordinality t(q, ord);
  perform private.write_audit('quiz.set_questions', 'quiz', p_quiz_id::text, jsonb_build_object('count', v_n));
  return v_n;
end $$;

create or replace function public.validate_quiz_publication(p_quiz_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_errs text[];
begin
  perform private.require_admin();
  v_errs := private.quiz_publication_errors(p_quiz_id);
  return jsonb_build_object('ok', coalesce(array_length(v_errs, 1), 0) = 0, 'errors', to_jsonb(v_errs));
end $$;

create or replace function public.publish_daily_quiz(p_quiz_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quizzes;
begin
  perform private.require_admin();
  select * into v_q from public.quizzes where id = p_quiz_id for update;
  if not found then perform private.fail('DQ_NOT_FOUND'); end if;
  if v_q.status <> 'draft' then perform private.fail('DQ_INVALID_TRANSITION'); end if;
  -- Window membership, not status, decides availability, so a 'scheduled' quiz opens by itself at 06:00 IST.
  update public.quizzes set status = case when private.clock() < starts_at then 'scheduled' else 'published' end
   where id = p_quiz_id returning * into v_q;
  perform private.write_audit('quiz.publish', 'quiz', p_quiz_id::text,
      jsonb_build_object('quiz_date', v_q.quiz_date, 'status', v_q.status));
  return jsonb_build_object('id', v_q.id, 'status', v_q.status, 'quiz_date', v_q.quiz_date);
exception
  when unique_violation then raise exception 'DQ_DATE_CONFLICT' using errcode = 'P0001';
end $$;

create or replace function public.admin_archive_quiz(p_quiz_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.quizzes set status = 'archived' where id = p_quiz_id and status <> 'archived';
  if not found then perform private.fail('DQ_INVALID_TRANSITION'); end if;
  perform private.write_audit('quiz.archive', 'quiz', p_quiz_id::text, '{}');
  return 'archived';
end $$;

create or replace function public.admin_get_quizzes(p_filters jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_f jsonb := coalesce(p_filters, '{}');
  v_limit integer := least(greatest(coalesce((v_f ->> 'limit')::int, 50), 1), 200);
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(r order by r.quiz_date desc), '[]'::jsonb) from (
    select q.id, q.title, q.quiz_date, q.status, q.starts_at, q.ends_at, q.published_at,
           (select count(*) from public.quiz_questions x where x.quiz_id = q.id) as question_count,
           (select count(*) from public.attempts a where a.quiz_id = q.id) as attempts_started,
           (select count(*) from public.attempts a where a.quiz_id = q.id and a.status = 'finalized') as attempts_finalized
    from public.quizzes q
    where v_f ->> 'status' is null or q.status = v_f ->> 'status'
    order by q.quiz_date desc limit v_limit) r);
end $$;

create or replace function public.admin_get_quiz(p_quiz_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_q public.quizzes;
begin
  perform private.require_admin();
  select * into v_q from public.quizzes where id = p_quiz_id;
  if not found then perform private.fail('DQ_NOT_FOUND'); end if;
  return jsonb_build_object(
    'quiz', to_jsonb(v_q),
    'validation', jsonb_build_object('errors', to_jsonb(case when v_q.status = 'draft' then private.quiz_publication_errors(v_q.id) else '{}'::text[] end)),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object(
        'quiz_question_id', qq.id, 'question_id', qq.question_id, 'order', qq.display_order,
        'prompt', coalesce(qq.snap_prompt, q.prompt), 'category', coalesce(qq.snap_category, c.name),
        'options', (select jsonb_agg(o ->> 'text' order by ord) from jsonb_array_elements(coalesce(qq.snap_options, q.options)) with ordinality t(o, ord)),
        'correct_index', coalesce(qq.snap_correct_index, q.correct_index),
        'explanation', coalesce(qq.snap_explanation, q.explanation),
        'verification_status', q.verification_status, 'frozen', qq.snap_prompt is not null) order by qq.display_order), '[]'::jsonb)
      from public.quiz_questions qq join public.questions q on q.id = qq.question_id
      join public.categories c on c.id = q.category_id where qq.quiz_id = v_q.id));
end $$;

-- ---------------------------------------------------------------- users
create or replace function public.admin_get_users(p_filters jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_f jsonb := coalesce(p_filters, '{}');
  v_limit integer := least(greatest(coalesce((v_f ->> 'limit')::int, 25), 1), 100);
  v_offset integer := greatest(coalesce((v_f ->> 'offset')::int, 0), 0);
  v_q text := nullif(btrim(coalesce(v_f ->> 'q', '')), '');
begin
  perform private.require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.profiles p where v_q is null or p.display_name ilike '%' || replace(replace(v_q, '%', '\%'), '_', '\_') || '%'),
    'rows', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) from (
      select p.user_id, p.display_name, p.role, p.account_status, p.created_at,
             (select count(*) from public.attempts a where a.user_id = p.user_id) as attempts,
             (select coalesce(sum(points), 0) from public.points_ledger l where l.user_id = p.user_id) as total_points
      from public.profiles p
      where v_q is null or p.display_name ilike '%' || replace(replace(v_q, '%', '\%'), '_', '\_') || '%'
      order by p.created_at desc limit v_limit offset v_offset) r));
end $$;

create or replace function private.active_admin_count() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.profiles where role = 'admin' and account_status = 'active'
$$;

create or replace function public.admin_set_account_status(p_user_id uuid, p_status text, p_reason text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_admin();
  v_p public.profiles;
begin
  if p_status not in ('active', 'suspended') then perform private.fail('DQ_INVALID_INPUT'); end if;
  select * into v_p from public.profiles where user_id = p_user_id for update;
  if not found then perform private.fail('DQ_NOT_FOUND'); end if;
  if p_status = 'suspended' and v_p.role = 'admin' and v_p.account_status = 'active' and private.active_admin_count() <= 1 then
    perform private.fail('DQ_LAST_ADMIN');
  end if;
  update public.profiles set account_status = p_status where user_id = p_user_id;
  perform private.write_audit(case when p_status = 'suspended' then 'user.suspend' else 'user.reactivate' end,
      'user', p_user_id::text, jsonb_build_object('reason', left(p_reason, 300), 'by_self', v_uid = p_user_id));
  return p_status;
end $$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profiles;
begin
  perform private.require_admin();
  if p_role not in ('learner', 'admin') then perform private.fail('DQ_INVALID_INPUT'); end if;
  select * into v_p from public.profiles where user_id = p_user_id for update;
  if not found then perform private.fail('DQ_NOT_FOUND'); end if;
  if p_role = 'learner' and v_p.role = 'admin' and v_p.account_status = 'active' and private.active_admin_count() <= 1 then
    perform private.fail('DQ_LAST_ADMIN');
  end if;
  update public.profiles set role = p_role where user_id = p_user_id;
  perform private.write_audit('user.role_change', 'user', p_user_id::text, jsonb_build_object('from', v_p.role, 'to', p_role));
  return p_role;
end $$;

-- ---------------------------------------------------------------- metrics (definitions: docs/architecture.md)
create or replace function public.admin_get_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := private.ist_today();
begin
  perform private.require_admin();
  perform private.finalize_due_attempts(500);
  return jsonb_build_object(
    'registered_users', (select count(*) from public.profiles),
    'active_users_7d', (select count(distinct user_id) from public.attempts where started_at >= private.clock() - interval '7 days'),
    'live_quizzes', (select count(*) from public.quizzes where status in ('scheduled', 'published')),
    'question_bank_total', (select count(*) from public.questions where verification_status <> 'archived'),
    'questions_verified', (select count(*) from public.questions where verification_status = 'verified'),
    'attempts_started', (select count(*) from public.attempts),
    'attempts_finalized', (select count(*) from public.attempts where status = 'finalized'),
    'attempts_timed_out', (select count(*) from public.attempts where finalization_type = 'timeout'),
    'average_score', (select round(avg(score)::numeric, 1) from public.attempts where status = 'finalized'),
    'highest_score', (select max(score) from public.attempts where status = 'finalized'),
    'trend', (select coalesce(jsonb_agg(jsonb_build_object('date', d::date,
          'started', (select count(*) from public.attempts a where a.quiz_date = d::date),
          'finalized', (select count(*) from public.attempts a where a.quiz_date = d::date and a.status = 'finalized')) order by d), '[]'::jsonb)
        from generate_series((v_today - 13)::timestamp, v_today::timestamp, interval '1 day') d),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'quiz_date', quiz_date, 'status', status) order by quiz_date), '[]'::jsonb)
        from (select * from public.quizzes where status in ('scheduled', 'published') and quiz_date >= v_today order by quiz_date limit 5) u),
    'recent_activity', (select coalesce(jsonb_agg(jsonb_build_object('action', action, 'entity_type', entity_type, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
        from (select * from public.audit_logs order by id desc limit 10) a));
end $$;

create or replace function public.admin_get_analytics(p_days integer default 30) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 180);
  v_today date := private.ist_today();
begin
  perform private.require_admin();
  perform private.finalize_due_attempts(500);
  return jsonb_build_object(
    'days', v_days,
    'participation', (select coalesce(jsonb_agg(jsonb_build_object('date', d::date,
          'started', (select count(*) from public.attempts a where a.quiz_date = d::date),
          'finalized', (select count(*) from public.attempts a where a.quiz_date = d::date and a.status = 'finalized'),
          'timed_out', (select count(*) from public.attempts a where a.quiz_date = d::date and a.finalization_type = 'timeout'),
          'average_score', (select round(avg(score)::numeric, 1) from public.attempts a where a.quiz_date = d::date and a.status = 'finalized')) order by d), '[]'::jsonb)
        from generate_series((v_today - (v_days - 1))::timestamp, v_today::timestamp, interval '1 day') d),
    'registrations', (select coalesce(jsonb_agg(jsonb_build_object('date', d::date,
          'count', (select count(*) from public.profiles p where (p.created_at at time zone 'Asia/Kolkata')::date = d::date)) order by d), '[]'::jsonb)
        from generate_series((v_today - (v_days - 1))::timestamp, v_today::timestamp, interval '1 day') d),
    'score_distribution', (select coalesce(jsonb_agg(jsonb_build_object('score', s, 'count',
          (select count(*) from public.attempts a where a.status = 'finalized' and a.score = s)) order by s), '[]'::jsonb)
        from generate_series(0, 100, 10) s),
    'median_score', (select percentile_cont(0.5) within group (order by score) from public.attempts where status = 'finalized'),
    'average_time_seconds', (select round(avg(time_taken_seconds)::numeric, 1) from public.attempts where status = 'finalized'),
    'question_performance', (select coalesce(jsonb_agg(r order by r.attempts desc, r.correct_rate), '[]'::jsonb) from (
        select qq.snap_prompt as prompt, qq.snap_category as category, qz.quiz_date,
               count(aa.id)::integer as answered,
               (select count(*) from public.attempts a where a.quiz_id = qq.quiz_id and a.status = 'finalized')::integer as attempts,
               round(100.0 * count(aa.id) filter (where aa.is_correct)
                     / nullif((select count(*) from public.attempts a where a.quiz_id = qq.quiz_id and a.status = 'finalized'), 0), 1) as correct_rate
        from public.quiz_questions qq join public.quizzes qz on qz.id = qq.quiz_id and qz.status <> 'draft'
        left join public.attempt_answers aa on aa.quiz_question_id = qq.id
        group by qq.id, qq.snap_prompt, qq.snap_category, qz.quiz_date, qq.quiz_id
        order by qz.quiz_date desc limit 200) r),
    'category_performance', (select coalesce(jsonb_agg(r order by r.category), '[]'::jsonb) from (
        select qq.snap_category as category,
               round(100.0 * count(aa.id) filter (where aa.is_correct)
                     / nullif(sum((select count(*) from public.attempts a where a.quiz_id = qq.quiz_id and a.status = 'finalized')), 0), 1) as correct_rate
        from public.quiz_questions qq join public.quizzes qz on qz.id = qq.quiz_id and qz.status <> 'draft'
        left join public.attempt_answers aa on aa.quiz_question_id = qq.id
        group by qq.snap_category) r));
end $$;

create or replace function public.admin_get_attempts(p_filters jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_f jsonb := coalesce(p_filters, '{}');
  v_limit integer := least(greatest(coalesce((v_f ->> 'limit')::int, 25), 1), 100);
  v_offset integer := greatest(coalesce((v_f ->> 'offset')::int, 0), 0);
begin
  perform private.require_admin();
  perform private.finalize_due_attempts(500);
  return jsonb_build_object(
    'total', (select count(*) from public.attempts a where v_f ->> 'quiz_id' is null or a.quiz_id = (v_f ->> 'quiz_id')::uuid),
    'rows', (select coalesce(jsonb_agg(r order by r.started_at desc), '[]'::jsonb) from (
      select a.id, p.display_name, a.quiz_date, a.status, a.finalization_type, a.score, a.correct_count, a.incorrect_count,
             a.unanswered_count, a.time_taken_seconds, a.started_at, a.finalized_at
      from public.attempts a join public.profiles p on p.user_id = a.user_id
      where v_f ->> 'quiz_id' is null or a.quiz_id = (v_f ->> 'quiz_id')::uuid
      order by a.started_at desc limit v_limit offset v_offset) r));
exception when invalid_text_representation then raise exception 'DQ_INVALID_INPUT' using errcode = 'P0001';
end $$;

create or replace function public.get_admin_audit_logs(p_filters jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_f jsonb := coalesce(p_filters, '{}');
  v_limit integer := least(greatest(coalesce((v_f ->> 'limit')::int, 50), 1), 200);
  v_offset integer := greatest(coalesce((v_f ->> 'offset')::int, 0), 0);
begin
  perform private.require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.audit_logs where v_f ->> 'action' is null or action like (v_f ->> 'action') || '%'),
    'rows', (select coalesce(jsonb_agg(r order by r.id desc), '[]'::jsonb) from (
      select l.id, l.created_at, l.action, l.entity_type, l.entity_id, l.metadata, p.display_name as actor
      from public.audit_logs l left join public.profiles p on p.user_id = l.actor_user_id
      where v_f ->> 'action' is null or l.action like (v_f ->> 'action') || '%'
      order by l.id desc limit v_limit offset v_offset) r));
end $$;

-- Cheap role probe for the app shell / route guards (the database stays authoritative).
create or replace function public.get_my_profile() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then perform private.fail('DQ_NOT_AUTHENTICATED'); end if;
  return (select jsonb_build_object('user_id', user_id, 'display_name', display_name, 'role', role, 'account_status', account_status)
          from public.profiles where user_id = v_uid);
end $$;

create or replace function public.admin_get_question(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_r jsonb;
begin
  perform private.require_admin();
  select jsonb_build_object('id', q.id, 'category_id', q.category_id, 'category_name', c.name, 'prompt', q.prompt,
           'options', (select jsonb_agg(o ->> 'text' order by ord) from jsonb_array_elements(q.options) with ordinality t(o, ord)),
           'correct_index', q.correct_index, 'explanation', q.explanation, 'difficulty', q.difficulty,
           'source_reference', q.source_reference, 'source_published_on', q.source_published_on, 'event_date', q.event_date,
           'verification_status', q.verification_status, 'verification_notes', q.verification_notes, 'version', q.version)
    into v_r from public.questions q join public.categories c on c.id = q.category_id where q.id = p_id;
  if v_r is null then perform private.fail('DQ_NOT_FOUND'); end if;
  return v_r;
end $$;
