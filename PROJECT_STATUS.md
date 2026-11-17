# DailyQuiz Project Status

_Last updated: 2026-11-16_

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
- Database (7 migrations): profiles + protected roles, categories (20 seeded), questions + verification workflow, quizzes + immutable snapshots + DB publication validation, attempts/answers/points ledger/notifications, learner RPCs, leaderboards (daily/weekly/all-time, own rank), dashboard/streaks/calendar, admin RPCs, audit log, grant hardening.
- Admin UI: overview, Quiz Studio, question bank, CSV import (all-or-nothing), verification queue, categories, users, attempts, analytics, audit logs.

## Not implemented (intentionally; not shown in UI)
Practice mode, institutions/institution leaderboards, global search, bulk-invite Edge Function, Playwright E2E, rate limiting, password-reset/invite email flow verification against a real Supabase.

## Tests executed
| Test | Command | Result | Date | Notes |
|---|---|---|---|---|
| Unit (IST, ranking, scoring, streaks, CSV) | `npm test` | 20/20 pass | 2026-11-16 | |
| Integration: lifecycle | `node --test tests/integration/lifecycle.test.mjs` | 12/12 pass | 2026-11-16 | real PostgreSQL 18 embedded; concurrent starts, deadline cap, timeout, idempotent finalize |
| Integration: leaderboards/dashboard | `.../leaderboard.test.mjs` | 10/10 pass | 2026-11-16 | ties 1,2,2,4; Mon–Sun IST; own rank outside page |
| Integration: security/RLS | `.../security.test.mjs` | 11/11 pass | 2026-11-16 | |
| Integration: admin | `.../admin.test.mjs` | 10/10 pass | 2026-11-16 | includes seed.sql |
| Typecheck / Lint | `npm run typecheck`, `npm run lint` | clean | 2026-11-16 | |
| Build | `npm run build` (placeholder env) | success, 34 routes | 2026-11-16 | before final small edits; re-run in CI |
Caveat: integration tests use an emulated Supabase (stub `auth` schema, roles, default privileges), **not** a real Supabase project. Running them all via one `npm run test:integration` invocation hung once on this machine (stray server from a failed boot, since fixed); suites were run individually. Not yet re-verified as a single command.

## Database migrations
| Migration | Purpose | Local (embedded PG) | Remote |
|---|---|---|---|
| 0001 foundation | profiles, role protection, audit, clock | applied+tested | **not applied** |
| 0002 content | categories, questions, quizzes, snapshots | applied+tested | not applied |
| 0003 attempts_ledger | attempts, answers, ledger, finalize core | applied+tested | not applied |
| 0004 learner_rpc | start/save/finalize/review/history/calendar/notifications | applied+tested | not applied |
| 0005 leaderboards_dashboard | boards, ranks, streaks, metrics | applied+tested | not applied |
| 0006 admin_rpc | admin content/user/metrics RPCs | applied+tested | not applied |
| 0007 grants_and_reference_data | grant reset, 20 categories | applied+tested | not applied |

## Deployment
| Environment | Status | Verification |
|---|---|---|
| GitHub | pushed: 7weekshetty/dailyquizproject (private), main | CI green on the two fix commits before 48ec335; run for 48ec335 not yet confirmed |
| Supabase (hosted, project ref mbrlibimokxwgybpacer) | all 7 migrations applied via SQL Editor (supabase/all_migrations.sql); Supabase migration history NOT recorded | Verified by probe: anon key gets permission denied on RPCs and tables; Auth email signup enabled, confirmation required |
| Vercel | project dailyquizproject (public Supabase env vars set for Production/Development; Preview not set) (team "Sathwik Shetty's projects"), Git-connected. Deployment of 48ec335 Ready. Deployment Protection ON (private); smoke-tested via bypass secret | Verified live: public pages 200, protected routes 307 to /login, /auth/signout POST 303, /auth/callback unsafe next sanitized. NOT verified: any signed-in flow (no Supabase) |
| CI | workflow written, **never run** | — |

## Security review
See `docs/security.md`. Automated checks pass locally. Not yet verified: behaviour against real Supabase Auth, PostgREST schema cache, real JWTs.

## Real-project verification (reported by owner, not independently observed)
- Owner signed up with email, confirmed via SQL (email link failed in their browser: PKCE needs the same browser), promoted the account to admin via SQL, and reports it worked.
- NOT yet exercised in a browser by anyone: quiz player, admin forms, CSV import, publishing, leaderboards on the real project.
- Owner reports (not observed by me): after setting Supabase Site URL / redirect URLs, a sign-up with a plus-alias test address worked and the confirmation link opened the app. Password-reset email flow NOT yet tested. Token-hash (cross-browser) callback support not implemented.
- Vercel Deployment Protection changed to previews-only on request: production is PUBLIC (anonymous /login returns 200, /dashboard redirects to the app login). Open sign-up on a public site with unreviewed privacy/terms and no rate limiting is a launch risk. A bypass secret created for smoke testing should be revoked in Vercel settings.

## Known issues and risks
- Found and fixed during Vercel deploy: /reset-password prerendered and required env at build; middleware failed open without Supabase env (now fails closed); /auth/* returned 500 without env (now redirect).
- Supabase not connected anywhere (local Docker on hold; hosted project pending). supabase/all_migrations.sql (generated by scripts/build-combined-sql.mjs) applies cleanly on fresh embedded Postgres but is untested on real Supabase.
- `npm audit`: 8 advisories (7 moderate, 1 high) via Next's bundled PostCSS and dev tooling; not yet triaged individually.
- No rate limiting; privacy/terms are unreviewed drafts; account deletion undefined.
- UI pages were type-checked and built but **not exercised in a browser** (no Supabase project to run against); a11y/responsive review not performed.

## External setup required (owner decisions)
1. **Supabase:** create a dedicated DailyQuiz project (may incur cost) — do not reuse "Trisha LMS v2.0". Then apply migrations.
2. **GitHub:** confirm owner/name for the repo (active gh account is `ai-trisha`).
3. **Vercel:** confirm team ("Trisha AI") and project name/domain.
4. First admin provisioning (`supabase/provision_first_admin.sql`) and Auth redirect URLs.

## Next actions
Decisions above → local commit/push → CI green → `db push` → Vercel deploy → production smoke test → record evidence here.

## Verified definition-of-done
Only items covered by the test table above are verified (scoring, one attempt, deadline cap, server timer logic, key protection, RLS/grants, ledger once, leaderboards, publication validation, audit). Everything involving real Supabase/GitHub/Vercel, browser flows, and accessibility is **unverified**.
