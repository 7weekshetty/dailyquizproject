-- 0001 Foundation: private schema, clock, profiles, role protection, audit log.
-- Conventions
--   * public.*   : tables (RLS on, no default grants) and the RPC surface exposed through PostgREST.
--   * private.*  : internal helpers, never exposed. Only private.is_admin() is executable by API roles (needed by RLS).
--   * Every table revokes the Supabase default grants first, then grants the minimum back.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- All time-sensitive logic reads private.clock(), never now() directly, so tests can pin time
-- by replacing this one function in a test database. Production keeps the plain definition.
create or replace function private.clock() returns timestamptz
language sql stable set search_path = '' as $$ select pg_catalog.now() $$;

create or replace function private.ist_today() returns date
language sql stable set search_path = '' as $$
  select (private.clock() at time zone 'Asia/Kolkata')::date
$$;

create or replace function private.fail(code text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', code using errcode = 'P0001';
end $$;

-- SECURITY DEFINER: fires under the invoking API role, which must not be able to execute private.clock() itself.
create or replace function private.touch_updated_at() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := private.clock();
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  role text not null default 'learner' check (role in ('learner', 'admin')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role) where role = 'admin';
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid() and p.role = 'admin' and p.account_status = 'active'
  )
$$;

create policy profiles_select on public.profiles for select to authenticated
  using (user_id = auth.uid() or private.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (user_id = auth.uid() and account_status = 'active')
  with check (user_id = auth.uid());

-- Defence in depth: API roles can never change identity, role or status, even if a grant is widened later.
-- Trusted SECURITY DEFINER functions run as the table owner and are allowed.
create or replace function private.protect_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and
     (new.user_id is distinct from old.user_id
      or new.role is distinct from old.role
      or new.account_status is distinct from old.account_status) then
    raise exception 'DQ_FORBIDDEN' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function private.protect_profile();

-- Profile creation at registration. Role is ALWAYS learner; client metadata is never trusted for it.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  v_name := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if v_name = '' then
    v_name := btrim(split_part(coalesce(new.email, ''), '@', 1));
  end if;
  if v_name = '' then v_name := 'Learner'; end if;
  insert into public.profiles (user_id, display_name)
  values (new.id, left(v_name, 60));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Guards used by RPCs.
create or replace function private.require_active_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
begin
  if v_uid is null then perform private.fail('DQ_NOT_AUTHENTICATED'); end if;
  select account_status into v_status from public.profiles where user_id = v_uid;
  if v_status is null then perform private.fail('DQ_NO_PROFILE'); end if;
  if v_status <> 'active' then perform private.fail('DQ_ACCOUNT_SUSPENDED'); end if;
  return v_uid;
end $$;

create or replace function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then perform private.fail('DQ_NOT_AUTHENTICATED'); end if;
  if not private.is_admin() then perform private.fail('DQ_FORBIDDEN'); end if;
  return v_uid;
end $$;

-- ---------------------------------------------------------------- audit log
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_action_idx on public.audit_logs (action, created_at desc);
alter table public.audit_logs enable row level security;   -- no policies: API roles see nothing
revoke all on public.audit_logs from anon, authenticated;

create or replace function private.audit_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'DQ_APPEND_ONLY' using errcode = 'P0001';
end $$;
create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function private.audit_immutable();

create or replace function private.write_audit(p_action text, p_entity_type text, p_entity_id text, p_metadata jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata, created_at)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb), private.clock())
$$;
