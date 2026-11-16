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

## Not implemented (by design, documented)
Practice mode, institutions and institution leaderboards, global search, bulk-invite Edge Function, Playwright e2e. None are shown in the UI.
