-- 0007 Least-privilege function grants + production-safe reference data (categories only).
--
-- Supabase grants EXECUTE on new functions to anon/authenticated by default and Postgres grants it to PUBLIC.
-- Reset everything, then grant back only the intended RPC surface. Re-run this block (in a NEW migration) whenever
-- functions are added; tests/integration/security.test.mjs fails if anything leaks.

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig, n.nspname
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.prokind = 'f'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- RLS policies call this helper as the invoking role.
grant execute on function private.is_admin() to authenticated;
-- CHECK constraints call this as the inserting role (a trusted definer) but keep it callable for the owner only.

-- Public RPC surface: authenticated users only. Each function re-checks identity/role internally.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f'
  loop
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

-- Reference data: category taxonomy from the product specification (editable by admins afterwards).
insert into public.categories (name, slug) values
  ('General Knowledge', 'general-knowledge'),
  ('Current Affairs', 'current-affairs'),
  ('Indian History', 'indian-history'),
  ('Indian Geography', 'indian-geography'),
  ('Indian Polity and Constitution', 'indian-polity-and-constitution'),
  ('Indian Economy', 'indian-economy'),
  ('Science and Technology', 'science-and-technology'),
  ('Environment and Ecology', 'environment-and-ecology'),
  ('Logical Reasoning', 'logical-reasoning'),
  ('Quantitative Aptitude', 'quantitative-aptitude'),
  ('English Vocabulary and Grammar', 'english-vocabulary-and-grammar'),
  ('Computer Awareness', 'computer-awareness'),
  ('Sports', 'sports'),
  ('Art and Culture', 'art-and-culture'),
  ('Important Days and Events', 'important-days-and-events'),
  ('International Affairs', 'international-affairs'),
  ('Awards and Honours', 'awards-and-honours'),
  ('Books and Authors', 'books-and-authors'),
  ('Space and Astronomy', 'space-and-astronomy'),
  ('Education and Examination Awareness', 'education-and-examination-awareness')
on conflict (slug) do nothing;

notify pgrst, 'reload schema';
