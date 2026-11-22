# Architecture

Next.js 15 (App Router, React 19) on Vercel -> Supabase (Auth + PostgreSQL). The database is the source of truth for time, scores, points, roles and eligibility; the browser only displays.

## Data flow
Browser -> Server Component / Server Action (zod-validated) -> `@supabase/ssr` client with the user's session -> `SECURITY DEFINER` RPC (`set search_path = ''`, checks `auth.uid()`, role and ownership) -> tables protected by RLS and minimal grants. No service-role key exists anywhere in the app.

## Key decisions (see also docs/decisions)
- **Snapshots, not question versions.** `quiz_questions.snap_*` is filled at publication and the quiz is then frozen by triggers; reviews read only the snapshot, so editing/archiving the bank never changes history.
- **Answer keys unreachable.** `questions` and `quiz_questions` have no grants for API roles; learners get answer-free content via `get_attempt_content` and keys only via `get_my_quiz_review` after finalization (and reveal policy).
- **Clock:** all logic reads `private.clock()` (= `now()` in production). Tests replace only this function to pin time.
- **Availability by timestamps**, not by a job: window = 06:00 IST on `quiz_date` to 00:00 IST next day (exclusive), derived by trigger from `quiz_date`.
- **Finalization** is one routine (`private.finalize_attempt_core`): row lock, idempotent, scores from the snapshot key, writes exactly one `points_ledger` row. Expired attempts are finalized lazily on the owner's requests and on leaderboard/admin reads, so no scheduler is required.
- **RPC-backed projections instead of views** for leaderboards/content: avoids view-security pitfalls.
- Options are `[{"text": "..."}]` (4 distinct, non-empty); `correct_index` 0-3.

## Ranking policy
Shared competition ranks (1,2,2,4). Daily: score desc, time asc, finalized_at asc. Weekly/All-time: total points desc, total correct desc, earliest latest-finalization asc. Display order within a tie is by user id and never changes rank. Weeks are Mon-Sun by IST quiz date. Only finalized attempts of active accounts count.

## Metric definitions
- *Registered users*: rows in `profiles`. *Active users (7d)*: distinct users with an attempt started in the last 7 days.
- *Attempts started*: all attempts. *Finalized*: status finalized. *Timed out*: finalized with `finalization_type = 'timeout'` (including abandoned, zero-answer attempts).
- Average/median/highest score and score distribution: finalized attempts only (timed-out included, scored on saved answers).
- *Correct rate* per question: correct answers / finalized attempts of that quiz.

## Product analytics (migration 0008)
A minimal first-party event log (`public.events`: `app_open`, `quiz_start`, `quiz_submit`, plus learner and IST date; no free text, no device data) answers one question: do learners come back and finish a quiz on 4+ days a week? Learners write only through `track_event` (unknown names ignored, one `app_open` per learner per IST day); the table has RLS and no grants, so it is unreadable directly. `admin_get_retention` returns aggregates only for learners who joined in the last 28 IST days: next-day return, return within 7 days, average quiz days per week, and learners with 4+ quiz days. The app calls `track_event` best-effort (`src/lib/track.ts`); a failure never affects the page. Rows are deleted with the profile (`on delete cascade`).

## Offline demo layer (development only)
When `NEXT_PUBLIC_DEMO_OFFLINE=true` and a `dq_demo` cookie is present, `createClient()` returns a marker client and `rpc()` dispatches to an in-memory implementation of the same RPC contracts (`src/lib/demo/store.ts`) instead of Supabase. Pages, actions and components are unchanged. Data lives in the Node process and resets on restart. See docs/security.md for the risk.

## Question import
CSV import is validated twice: in the browser for row-level feedback (`src/lib/csv.mjs`) and again in `admin_import_questions`. The import page offers a downloadable template built by `buildQuestionCsvTemplate`, which is unit-tested against the same validator so the template can never drift from the accepted format.

## Leaderboards
One shared server component (`src/features/leaderboards/LeaderboardView.tsx`) renders the leaderboard for both the learner page (`/leaderboards`) and the admin page (`/admin/leaderboards`); each page passes its own `basePath`. Data still comes only from the `get_leaderboard` RPC, which is the same for admins and learners (admins see the same public fields as everyone: display name, rank, points, correct count, time).

## Frontend conventions
One stylesheet (`src/app/globals.css`) with design tokens for a single colour theme (Poppins display + Inter body); server components fetch via `rpc()`; client components only for the quiz player, navigation and forms. See docs/design-system.md.

## Not implemented (by design, documented)
Practice mode, institutions and institution leaderboards, global search, bulk-invite Edge Function, Playwright e2e, reminders, topic-based quizzes. None are shown in the UI.
