-- Run ONCE in the Supabase SQL editor (as the postgres role) after the first normal account has signed up and verified its email.
-- Replace the email below. This is deliberately not a migration and not callable from the app.

update public.profiles
   set role = 'admin'
 where user_id = (select id from auth.users where email = 'REPLACE_WITH_ADMIN_EMAIL')
returning user_id, display_name, role, account_status;

insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
select user_id, 'user.role_change', 'user', user_id::text, '{"from":"learner","to":"admin","via":"first-admin provisioning"}'::jsonb
  from public.profiles where role = 'admin' and display_name is not null
   and user_id = (select id from auth.users where email = 'REPLACE_WITH_ADMIN_EMAIL');
