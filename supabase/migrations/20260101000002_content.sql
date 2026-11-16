-- 0002 Content: categories, questions (answer key protected), quizzes, quiz_questions (immutable snapshots).
-- Learners have NO grants on questions / quiz_questions: answer keys are only reachable through RPCs.

-- ---------------------------------------------------------------- categories
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or char_length(description) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger categories_touch before update on public.categories
  for each row execute function private.touch_updated_at();
alter table public.categories enable row level security;
revoke all on public.categories from anon, authenticated;
grant select on public.categories to authenticated;
create policy categories_select on public.categories for select to authenticated
  using (is_active or private.is_admin());

-- ---------------------------------------------------------------- questions
-- options: JSON array of exactly four distinct, non-empty objects {"text": "..."}.
create or replace function private.valid_options(o jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select pg_catalog.jsonb_typeof(o) = 'array'
     and pg_catalog.jsonb_array_length(o) = 4
     and not exists (
       select 1 from pg_catalog.jsonb_array_elements(o) e
       where pg_catalog.jsonb_typeof(e) <> 'object'
          or pg_catalog.jsonb_typeof(e -> 'text') is distinct from 'string'
          or pg_catalog.btrim(e ->> 'text') = ''
     )
     and (select pg_catalog.count(distinct pg_catalog.lower(pg_catalog.btrim(e ->> 'text')))
          from pg_catalog.jsonb_array_elements(o) e) = 4
$$;

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 1000),
  options jsonb not null check (private.valid_options(options)),
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation text not null check (char_length(btrim(explanation)) between 1 and 2000),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  source_reference text check (source_reference is null or source_reference ~ '^https://[^\s]+$'),
  source_published_on date,
  event_date date,
  verification_status text not null default 'draft'
    check (verification_status in ('draft', 'pending_verification', 'verified', 'archived')),
  verified_by uuid references public.profiles (user_id),
  verified_at timestamptz,
  verification_notes text check (verification_notes is null or char_length(verification_notes) <= 1000),
  version integer not null default 1,
  created_by uuid references public.profiles (user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((verification_status = 'verified') = (verified_at is not null))
);
create index questions_status_idx on public.questions (verification_status, updated_at desc);
create index questions_category_idx on public.questions (category_id);
alter table public.questions enable row level security;   -- no policies and no grants for API roles
revoke all on public.questions from anon, authenticated;

create or replace function private.questions_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_changed boolean;
begin
  v_changed := new.prompt is distinct from old.prompt
            or new.options is distinct from old.options
            or new.correct_index is distinct from old.correct_index
            or new.explanation is distinct from old.explanation
            or new.difficulty is distinct from old.difficulty
            or new.category_id is distinct from old.category_id
            or new.source_reference is distinct from old.source_reference;
  if v_changed then
    new.version := old.version + 1;
    -- Editing verified content always requires verification again.
    if old.verification_status = 'verified' and new.verification_status = 'verified' then
      new.verification_status := 'draft';
      new.verified_by := null;
      new.verified_at := null;
    end if;
  end if;
  -- 'verified' may only be reached from 'pending_verification' with a reviewer recorded.
  if new.verification_status = 'verified' and old.verification_status is distinct from 'verified' then
    if old.verification_status <> 'pending_verification' or new.verified_by is null then
      raise exception 'DQ_INVALID_TRANSITION' using errcode = 'P0001';
    end if;
  end if;
  if new.verification_status <> 'verified' then
    new.verified_by := null;
    new.verified_at := null;
  end if;
  return new;
end $$;
create trigger questions_guard before update on public.questions
  for each row execute function private.questions_guard();
create trigger questions_touch before update on public.questions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- quizzes
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  quiz_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'archived')),
  published_at timestamptz,
  scoring_version integer not null default 1,
  points_per_correct integer not null default 10 check (points_per_correct = 10),
  duration_seconds integer not null default 300 check (duration_seconds = 300),
  reveal_policy text not null default 'after_finalization' check (reveal_policy in ('after_finalization', 'after_quiz_close')),
  created_by uuid references public.profiles (user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((status in ('scheduled', 'published')) <= (published_at is not null))
);
-- One live official quiz per IST date. Archived/draft rows do not occupy the date.
create unique index quizzes_one_live_per_date on public.quizzes (quiz_date) where status in ('scheduled', 'published');
create index quizzes_date_idx on public.quizzes (quiz_date desc);
alter table public.quizzes enable row level security;
revoke all on public.quizzes from anon, authenticated;
-- No direct grants: learners read quiz metadata through RPCs; admins through admin RPCs.

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete restrict,
  display_order smallint not null check (display_order between 1 and 10),
  -- Immutable snapshot, filled at publication. Results/reviews are reproduced from here, never from questions.
  snap_prompt text,
  snap_options jsonb,
  snap_correct_index smallint,
  snap_explanation text,
  snap_source_reference text,
  snap_difficulty text,
  snap_category text,
  unique (quiz_id, display_order),
  unique (quiz_id, question_id),
  unique (id, quiz_id)
);
alter table public.quiz_questions enable row level security;
revoke all on public.quiz_questions from anon, authenticated;

-- Quiz structure is only editable while the quiz is a draft.
create or replace function private.quiz_questions_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_quiz uuid := coalesce(new.quiz_id, old.quiz_id);
  v_status text;
begin
  select status into v_status from public.quizzes where id = v_quiz;
  if v_status is not null and v_status <> 'draft' then
    raise exception 'DQ_QUIZ_LOCKED' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger quiz_questions_guard before insert or update or delete on public.quiz_questions
  for each row execute function private.quiz_questions_guard();

-- Publication readiness. Returns a list of human-readable problems; empty means publishable.
create or replace function private.quiz_publication_errors(p_quiz_id uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q public.quizzes;
  v_errs text[] := '{}';
  v_n integer;
  v_bad integer;
begin
  select * into v_q from public.quizzes where id = p_quiz_id;
  if not found then return array['Quiz not found']; end if;
  select count(*) into v_n from public.quiz_questions where quiz_id = p_quiz_id;
  if v_n <> 10 then v_errs := v_errs || format('Exactly 10 questions are required (found %s)', v_n); end if;
  select count(*) into v_bad
  from public.quiz_questions qq join public.questions q on q.id = qq.question_id
  where qq.quiz_id = p_quiz_id and q.verification_status <> 'verified';
  if v_bad > 0 then v_errs := v_errs || format('%s question(s) are not verified', v_bad); end if;
  select count(*) into v_bad
  from public.quiz_questions qq join public.questions q on q.id = qq.question_id
  where qq.quiz_id = p_quiz_id and q.source_reference is null;
  if v_bad > 0 then v_errs := v_errs || format('%s question(s) have no source reference', v_bad); end if;
  select count(*) into v_bad
  from public.quiz_questions qq join public.questions q on q.id = qq.question_id
                                join public.categories c on c.id = q.category_id
  where qq.quiz_id = p_quiz_id and not c.is_active;
  if v_bad > 0 then v_errs := v_errs || format('%s question(s) belong to an inactive category', v_bad); end if;
  if v_q.ends_at <= private.clock() then v_errs := v_errs || 'The quiz window has already closed'::text; end if;
  if exists (select 1 from public.quizzes o where o.quiz_date = v_q.quiz_date and o.id <> v_q.id and o.status in ('scheduled', 'published')) then
    v_errs := v_errs || 'Another quiz is already scheduled or published for this date'::text;
  end if;
  return v_errs;
end $$;

create or replace function private.quizzes_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_errs text[];
begin
  -- Window is always derived from the IST quiz date: opens 06:00 IST, closes 00:00 IST next day (exclusive).
  new.starts_at := ((new.quiz_date + time '06:00') at time zone 'Asia/Kolkata');
  new.ends_at := (((new.quiz_date + 1) + time '00:00') at time zone 'Asia/Kolkata');
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'DQ_INVALID_TRANSITION' using errcode = 'P0001'; end if;
    return new;
  end if;

  if old.status <> 'draft' then
    -- Published history is not rewritten.
    if new.quiz_date is distinct from old.quiz_date
       or new.points_per_correct is distinct from old.points_per_correct
       or new.duration_seconds is distinct from old.duration_seconds
       or new.scoring_version is distinct from old.scoring_version
       or new.reveal_policy is distinct from old.reveal_policy
       or new.published_at is distinct from old.published_at then
      raise exception 'DQ_QUIZ_LOCKED' using errcode = 'P0001';
    end if;
    if old.status = 'archived' and new.status <> 'archived' then
      raise exception 'DQ_INVALID_TRANSITION' using errcode = 'P0001';
    end if;
    if old.status in ('scheduled', 'published') and new.status not in (old.status, 'archived', 'published') then
      raise exception 'DQ_INVALID_TRANSITION' using errcode = 'P0001';
    end if;
    if old.status = 'published' and new.status = 'scheduled' then
      raise exception 'DQ_INVALID_TRANSITION' using errcode = 'P0001';
    end if;
    return new;
  end if;

  -- draft -> scheduled/published: validate in the database and freeze snapshots.
  if new.status in ('scheduled', 'published') then
    v_errs := private.quiz_publication_errors(old.id);
    -- The date-conflict check inside quiz_publication_errors compares against OTHER rows, so it is valid here.
    if array_length(v_errs, 1) > 0 then
      raise exception 'DQ_PUBLICATION_INVALID: %', array_to_string(v_errs, '; ') using errcode = 'P0001';
    end if;
    update public.quiz_questions qq set
      snap_prompt = q.prompt,
      snap_options = q.options,
      snap_correct_index = q.correct_index,
      snap_explanation = q.explanation,
      snap_source_reference = q.source_reference,
      snap_difficulty = q.difficulty,
      snap_category = c.name
    from public.questions q join public.categories c on c.id = q.category_id
    where qq.quiz_id = old.id and q.id = qq.question_id;
    new.published_at := private.clock();
  end if;
  return new;
end $$;
create trigger quizzes_guard before insert or update on public.quizzes
  for each row execute function private.quizzes_guard();
create trigger quizzes_touch before update on public.quizzes
  for each row execute function private.touch_updated_at();
