# DailyQuiz Project Status

_Last updated: 2026-11-22_ (see also `UPDATES.md` for the detailed change log and open items)

## Current phase
Phases 0–9 implemented and verified **locally**. Phase 10 (GitHub / Supabase production / Vercel) is **not done** and is blocked on owner decisions (see External setup).

## Repository audit (Phase 0)
- Folder contained only the spec. No git repo, source, migrations, Supabase or Vercel config.
- Toolchain: Node 24, npm 11, git 2.55, gh 2.102 (logged in as `ai-trisha`). **No Docker, no psql.**
- Connected Supabase account has one project, "Trisha LMS v2.0" (ap-south-1) — unrelated; **not touched**. Vercel team: "Trisha AI".
- Local git repo initialised (`main`); nothing committed or pushed yet.

## Architecture decisions
See `docs/architecture.md`. Highlights: RPC-only access to answer data, quiz snapshots frozen at publication, `private.clock()` for testable time, lazy finalization (no scheduler), RPCs instead of views.

## Completed (implemented + locally tested)
- Next.js 15 / React 19 / strict TS app, single CSS design system, responsive shell, accessible quiz player (server-authoritative timer, retry-safe saves, confirm dialog).
- Auth: signup/login/logout/forgot/reset/callback, protected routes, suspended-account handling, open-redirect guard.
- Database (8 migrations, incl. 0008 analytics below): profiles + protected roles, categories (20 seeded), questions + verification workflow, quizzes + immutable snapshots + DB publication validation, attempts/answers/points ledger/notifications, learner RPCs, leaderboards (daily/weekly/all-time, own rank), dashboard/streaks/calendar, admin RPCs, audit log, grant hardening.
- Admin UI: overview, Quiz Studio, question bank, CSV import (all-or-nothing), verification queue, categories, users, attempts, analytics, audit logs.

## Added since 2026-11-16 (uncommitted; local only)
- **Design:** single colour theme (2026-11-22): deep-blue gradient page, navy surfaces, white text and headings, yellow #FFF500 for primary buttons and small emphasis touches (the light/dark toggle was removed); Poppins display + Inter body fonts; UI polish (motion, depth, sidebar user block, medals, loading skeletons). Tokens and contrast rules: `docs/design-system.md`. Text-on-fill contrast is at least 4.5:1 (WCAG AA), see the table in that file.
- **Landing page:** headline "One Quiz. Every Day." and six highlight cards (a sample question card was tried and removed).
- **Quiz and results UX:** safer start (dashboard opens the rules page), score reveal after submit, correct/wrong dots and "Needs review" filter, keyboard shortcuts, timer ramp, leave-page warning, sticky mobile action bar; improved error and not-found pages; profile shows own stats.
- **Admin leaderboards:** admins now have a Leaderboards entry in the admin sidebar (`/admin/leaderboards`, same daily/weekly/all-time view as learners).
- **Question import:** admins can download a CSV template (header plus two valid example rows) from the import page.
- **Signup:** optional "What are you preparing for?" stored in account metadata.
- **Analytics (migration 0008):** `events` table, `track_event`, admin-only `admin_get_retention`, "Habit and retention" panel on the admin overview. Privacy notice updated to match (2026-11-22).
- **Offline demo mode (development only):** `NEXT_PUBLIC_DEMO_OFFLINE=true` gives one-click Administrator and Student logins and in-memory sample data with no Supabase. Unsigned cookie: never deploy. Optional real accounts: `supabase/demo_accounts.sql`.

## Not implemented (intentionally; not shown in UI)
Practice mode, institutions/institution leaderboards, global search, bulk-invite Edge Function, Playwright E2E, rate limiting, password-reset/invite email flow verification against a real Supabase, reminders, topic-based quizzes.

## Tests executed
| Test | Command | Result | Date | Notes |
|---|---|---|---|---|
| Unit (IST, ranking, scoring, streaks, CSV incl. import template) | `npm test` | 21/21 pass | 2026-11-22 | template test added 2026-11-22 |
| Integration: lifecycle | `node --test tests/integration/lifecycle.test.mjs` | 12/12 pass | 2026-11-16 | real PostgreSQL 18 embedded; concurrent starts, deadline cap, timeout, idempotent finalize |
| Integration: leaderboards/dashboard | `.../leaderboard.test.mjs` | 10/10 pass | 2026-11-16 | ties 1,2,2,4; Mon–Sun IST; own rank outside page |
| Integration: security/RLS | `.../security.test.mjs` | 11/11 pass | 2026-11-16 | |
| Integration: admin | `.../admin.test.mjs` | 10/10 pass | 2026-11-16 | includes seed.sql |
| Integration: analytics | `.../analytics.test.mjs` | 4/4 pass | 2026-11-22 | track_event, daily app_open dedupe, no direct access, retention report |
| Integration: all suites, single command | `npm run test:integration` | 47/47 pass | 2026-11-22 | resolves the earlier "hung once" caveat for this run |
| Typecheck / Lint | `npm run typecheck`, `npm run lint` | clean | 2026-11-16 | |
| Build | `npm run build` (placeholder env) | success, 34 routes | 2026-11-16 | before final small edits; re-run in CI |
Caveat: integration tests use an emulated Supabase (stub `auth` schema, roles, default privileges), **not** a real Supabase project. Running them all via one `npm run test:integration` invocation hung once on this machine (stray server from a failed boot, since fixed); suites were run individually. Not yet re-verified as a single command.

## Database migrations
| Migration | Purpose | Local (embedded PG) | Remote |
|---|---|---|---|
| 0001 foundation | profiles, role protection, audit, clock | applied+tested | applied (SQL Editor) |
| 0002 content | categories, questions, quizzes, snapshots | applied+tested | applied |
| 0003 attempts_ledger | attempts, answers, ledger, finalize core | applied+tested | applied |
| 0004 learner_rpc | start/save/finalize/review/history/calendar/notifications | applied+tested | applied |
| 0005 leaderboards_dashboard | boards, ranks, streaks, metrics | applied+tested | applied |
| 0006 admin_rpc | admin content/user/metrics RPCs | applied+tested | applied |
| 0007 grants_and_reference_data | grant reset, 20 categories | applied+tested | applied (SQL Editor) |
| 0008 product_analytics | events table, track_event, admin_get_retention | applied+tested | applied by owner via SQL Editor 2026-11-22; verified by anon probe (functions exist, anon denied, events table unreadable) |

## Deployment
| Environment | Status | Verification |
|---|---|---|
| GitHub | pushed: 7weekshetty/dailyquizproject (private), main | CI green on the two fix commits before 48ec335; run for 48ec335 not yet confirmed |
| Supabase (hosted, project ref mbrlibimokxwgybpacer) | all 7 migrations applied via SQL Editor (supabase/all_migrations.sql); Supabase migration history NOT recorded | Verified by probe: anon key gets permission denied on RPCs and tables; Auth email signup enabled, confirmation required |
| Vercel | project dailyquizproject (public Supabase env vars set for Production/Development; Preview not set) (team "Sathwik Shetty's projects"), Git-connected. Deployment of 48ec335 Ready. Deployment Protection ON (private); smoke-tested via bypass secret | Verified live: public pages 200, protected routes 307 to /login, /auth/signout POST 303, /auth/callback unsafe next sanitized. NOT verified: any signed-in flow (no Supabase) |
| CI | workflow written, **never run** | — |

## Security review
See `docs/security.md`. Automated checks pass locally. Not yet verified: behaviour against real Supabase Auth, PostgREST schema cache, real JWTs.

## Deployment check: single theme, yellow buttons, admin leaderboards (2026-11-22, commit d85ae23)
- GitHub CI success; Vercel status success (auto-deployed from main). Live probe of https://dailyquizproject.vercel.app: / 200 without the theme toggle, with "One Quiz. Every Day."; /login, /signup, /privacy, /terms, /how-it-works 200; Privacy and Terms no longer show the legal-review banner; /dashboard and /admin/leaderboards 307 to /login when signed out; served CSS has no data-theme rules, heading #FFFFFF and primary #FFF500. No database change in this release, so nothing was applied to Supabase. Not exercised: signed-in flows and the visual result in a browser. Legal review of Privacy/Terms is still outstanding.

## Deployment check: theme and brand update (2026-11-22, commit 9643018)
- GitHub CI success; Vercel status success (auto-deployed from main). Live probe of https://dailyquizproject.vercel.app: / 200 with the light theme default, "One Quiz. Every Day." and the theme toggle; /login 200; /privacy 200; /dashboard 307 to /login when signed out; served CSS contains Poppins, the light gradient, the dark light-blue (#6CB2FF) and the softened yellow (#FFE14D). No database change in this release, so nothing was applied to Supabase. Not exercised: signed-in flows and the visual result in a browser.

## Deployment check after push (2026-11-22)
- Commit a1af80a (CSV template): GitHub CI success; Vercel commit status "success". Live probe of https://dailyquizproject.vercel.app: / 200 and shows the new headline "One Quiz. Every Day.", /login 200, /dashboard 307 to /login when signed out. Not exercised: any signed-in flow on production, including the CSV template download.
- No new database migration since 0008, so there was nothing further to apply to Supabase.

## Local connection to the hosted Supabase project (2026-11-22)
- Local `.env.local` points at project ref mbrlibimokxwgybpacer with offline demo mode switched OFF (the flag line is commented out). Probe results: Auth health 200; anon key gets "permission denied" on `get_leaderboard` (migrations 0001 to 0007 present, grants intact); `track_event` was initially "not found in schema cache"; after the owner applied migration 0008 the same probe shows `track_event`, `admin_get_retention` and `events` present with anon denied.
- The Supabase connector available to the assistant lists only the unrelated "Trisha LMS v2.0" project, not DailyQuiz, so the assistant cannot apply migrations to the DailyQuiz project. Migration 0008 was applied by the owner in the SQL Editor. The Supabase CLI cannot log in non-interactively here; a personal access token would be needed for CLI use.
- No signed-in flow against the hosted project has been exercised by the assistant yet.

## Real-project verification (reported by owner, not independently observed)
- Owner signed up with email, confirmed via SQL (email link failed in their browser: PKCE needs the same browser), promoted the account to admin via SQL, and reports it worked.
- NOT yet exercised in a browser by anyone: quiz player, admin forms, CSV import, publishing, leaderboards on the real project.
- Owner reports (not observed by me): after setting Supabase Site URL / redirect URLs, a sign-up with a plus-alias test address worked and the confirmation link opened the app. Password-reset email flow NOT yet tested. Token-hash (cross-browser) callback support not implemented.
- Vercel Deployment Protection changed to previews-only on request: production is PUBLIC (anonymous /login returns 200, /dashboard redirects to the app login). Open sign-up on a public site with unreviewed privacy/terms and no rate limiting is a launch risk. A bypass secret created for smoke testing should be revoked in Vercel settings.

## Known issues and risks
- Found and fixed during Vercel deploy: /reset-password prerendered and required env at build; middleware failed open without Supabase env (now fails closed); /auth/* returned 500 without env (now redirect).
- Supabase not connected anywhere (the hosted Supabase project is the database; no local Docker or WSL stack is used). supabase/all_migrations.sql (generated by scripts/build-combined-sql.mjs) applies cleanly on fresh embedded Postgres but is untested on real Supabase.
- `npm audit`: 8 advisories (7 moderate, 1 high) via Next's bundled PostCSS and dev tooling; not yet triaged individually.
- No rate limiting; privacy/terms are unreviewed drafts (privacy notice now describes the activity log and optional preparing-for answer; the "draft, no legal review" banners on Privacy and Terms were removed from the pages on 2026-11-22 at the owner's request, but legal review is still outstanding); account deletion undefined; no automatic expiry of activity events.
- Offline demo mode is unsafe if ever deployed (unsigned admin cookie; demo credentials present in the client bundle). Not yet guarded against production builds. See docs/security.md.
- Pushed to GitHub on 2026-11-22: CI (unit tests, typecheck, lint, build, database integration suites) passed on commit 053164d. Production deploy on Vercel not yet checked.
- UI pages (including all 2026-11-22 changes) were type-checked and fetched in offline demo mode but **not exercised in a browser** (no Supabase project to run against); a11y/responsive review not performed.

## External setup required (owner decisions)
1. **Supabase:** create a dedicated DailyQuiz project (may incur cost) — do not reuse "Trisha LMS v2.0". Then apply migrations.
2. **GitHub:** confirm owner/name for the repo (active gh account is `ai-trisha`).
3. **Vercel:** confirm team ("Trisha AI") and project name/domain.
4. First admin provisioning (`supabase/provision_first_admin.sql`) and Auth redirect URLs.

## Next actions
Decisions above → local commit/push → CI green → `db push` → Vercel deploy → production smoke test → record evidence here.

## Verified definition-of-done
Only items covered by the test table above are verified (scoring, one attempt, deadline cap, server timer logic, key protection, RLS/grants, ledger once, leaderboards, publication validation, audit). Everything involving real Supabase/GitHub/Vercel, browser flows, and accessibility is **unverified**.
