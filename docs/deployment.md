# Deployment and operations

## 1. Supabase
1. Create a **dedicated** Supabase project for DailyQuiz (do not reuse an unrelated project).
2. `npx supabase login`, `npx supabase link --project-ref <ref>`.
3. Migrations 0001 to 0008 are in `supabase/migrations/`. For an **existing** project that already has 0001 to 0007, apply only `20260101000008_product_analytics.sql` (SQL Editor or `db push`); `supabase/all_migrations.sql` is for empty projects only. Review: `npx supabase migration list --linked` then `npx supabase db push --linked --dry-run`; apply with `npx supabase db push --linked`.
4. Auth settings: Site URL = production URL; redirect allow-list = `http://localhost:3000/auth/callback`, `https://<prod-domain>/auth/callback` (and specific preview URLs; no unrestricted wildcard). Enable email confirmation.
5. Create a normal account via the app, then run `supabase/provision_first_admin.sql` in the SQL editor with that email.
6. Optional dev data: `supabase/seed.sql` (sample drafts only; never in production).

## 2. GitHub
`gh auth status`, `git remote -v`, create the repo, push `main`. CI (`.github/workflows/ci.yml`) runs unit tests, typecheck, lint, build, and the database integration suites.

## 3. Vercel
Import the repo (Next.js auto-detected). Set env vars (Production/Preview/Development): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`. Never add a service-role key. Never set `NEXT_PUBLIC_DEMO_OFFLINE` (offline demo mode, unsigned session cookie).

## 4. Smoke test (record evidence in PROJECT_STATUS.md)
Check the Privacy notice matches what is collected. Sign up/in/out (including the optional "preparing for" answer), reset password, learner denied at /admin, admin creates+verifies 10 questions, publishes a quiz, learner starts/answers/refreshes/submits, review, leaderboards, history/calendar, CSV import.

## Recovery
- Backups: depend on Supabase plan (PITR on paid plans). Export schema/data with `supabase db dump`.
- Roll back a deployment in Vercel (Promote a prior deployment). Fix DB problems with a *new* migration, never by editing an applied one.
- Leaked credential: rotate in Supabase dashboard (JWT/API keys), update Vercel env, redeploy.
- Reconcile points: `select a.id from attempts a left join points_ledger l on l.attempt_id=a.id where a.status='finalized' and l.id is null;` must return no rows, and `sum(l.points)` must equal `sum(a.score)` per user.
- After adding functions in a new migration, re-apply the grant block from migration 0007 and run the security suite.
