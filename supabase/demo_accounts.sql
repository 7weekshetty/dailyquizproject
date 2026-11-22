-- DEMO ONLY. Run once in the Supabase SQL editor (as postgres). Idempotent.
-- Creates two pre-confirmed accounts so the demo buttons on the login page work:
--   Administrator: demo.admin@example.com   / Demo@12345
--   Student:       demo.student@example.com / Demo@12345
-- Remove them before any real launch (see the delete statements at the bottom).

create extension if not exists pgcrypto with schema extensions;

do $$
declare
  r record;
  v_id uuid;
begin
  for r in select * from (values
    ('demo.admin@example.com',   'Demo Admin'),
    ('demo.student@example.com', 'Demo Student')
  ) as t(email, name)
  loop
    if exists (select 1 from auth.users where email = r.email) then continue; end if;
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.email,
      extensions.crypt('Demo@12345', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('display_name', r.name, 'email_verified', true), now(), now(),
      '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, 'email',
            jsonb_build_object('sub', v_id::text, 'email', r.email, 'email_verified', true), now(), now(), now());
  end loop;
end $$;

-- The profile row is created by the on_auth_user_created trigger as 'learner'; promote the admin.
update public.profiles set role = 'admin'
 where user_id = (select id from auth.users where email = 'demo.admin@example.com')
returning user_id, display_name, role, account_status;

-- To remove the demo accounts later:
--   delete from auth.users where email in ('demo.admin@example.com', 'demo.student@example.com');
