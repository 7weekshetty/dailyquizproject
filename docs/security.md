# Security model

| Resource | Anonymous | Learner | Admin |
|---|---|---|---|
| profiles | none | select own; update `display_name` only (column grant + RLS + trigger) | select all; role/status only via audited RPCs |
| categories | none | select active | via RPC |
| questions, quiz_questions, quizzes | none (no grants) | none (RPC only, answer-free) | via RPC |
| attempts, attempt_answers (selected only), points_ledger, notifications | none | select own | select via RLS |
| audit_logs | none | none | read via RPC; append-only (trigger) |
| events (analytics) | none | none directly; write own activity only via `track_event` | aggregate report only via `admin_get_retention` |

- Grants and RLS are reviewed together; Supabase default grants are revoked per table, and function EXECUTE is reset in migration 0007 (anon executes nothing; authenticated only the public RPC surface + `private.is_admin`).
- Roles never come from client input: the signup trigger always creates `learner`.
- Suspended accounts are rejected by every learner RPC and excluded from leaderboards; a suspended admin loses admin power.
- Append-only: `points_ledger`, `audit_logs`; finalized attempts/answers are immutable; published quizzes are locked.
- Tested in `tests/integration/security.test.mjs` (RLS on all tables, key unreadability, no direct writes, cross-user denial, admin RPC denial, grant audit, self-promotion).

## Offline demo mode (development only)
`NEXT_PUBLIC_DEMO_OFFLINE=true` replaces Supabase with in-memory data and an **unsigned** `dq_demo` cookie: anyone who sets `dq_demo=admin` becomes an administrator. It must never be set in Vercel or any deployed environment. The demo email and password strings are also present in the client bundle (`src/features/auth/AuthForms.tsx`) even when the flag is off; they only work if the demo accounts exist (`supabase/demo_accounts.sql`, non-production projects only, delete afterwards). Open item: refuse to enable the mode in production builds.

## Analytics and privacy
`events` stores three event names with learner id and IST date, nothing else, and cascades on profile delete. Administrators get aggregates only. The Privacy notice (`src/app/(public)/privacy/page.tsx`) must be kept in line with whatever is recorded here.

## Known limitations
- No global rate limiting (serverless); add a shared mechanism (e.g. Vercel WAF rate-limit rules) before public launch.
- `npm audit` reports advisories in Next's bundled PostCSS (moderate); the suggested fix is a major upgrade (Next 16) and is deferred.
- Privacy/terms pages are drafts pending legal review (the in-app caution banner was removed at the owner's request on 2026-11-22, so the pages now look final; the review is still outstanding) (DPDP Act 2023, minors/parental consent). Account deletion and leaderboard treatment are undefined; FKs currently restrict deletion of users with attempts.
- Leaderboards require sign-in (not anonymous-public).
