# DailyQuiz: Updates log

Last updated: 2026-11-22 (revised after the contrast, documentation and privacy work). This file records what has changed, what is still open, and what I think needs attention even though nobody asked for it yet.

**State of the work:** all changes below are **uncommitted** on the `main` branch (about 34 changed or new files). Nothing has been committed or pushed, and nothing has been deployed.

**How things were verified:** type check (`npm run typecheck`), lint, the 20 unit tests, and the 47 database integration tests all pass. Pages were fetched in offline demo mode and checked for errors. **No change has been looked at in a real browser**, and `npm run build` has not been run since these changes.

---

## 1. Done so far

### 1.1 Running the project
- Started the dev server (`npm run dev`) on http://localhost:3000.
- Confirmed the project does not need WSL or Docker Desktop. Database tests use the `embedded-postgres` npm package. Two stray Docker mentions were reworded in `PROJECT_STATUS.md` and the build spec.

### 1.2 Typography and color theme
- Inter loaded as a variable font in `src/app/layout.tsx`; weight separates levels: headings 750, sub-headings 600, body 400.
- Theme in `src/app/globals.css`: greyish-black base, golden-brown accent for headings, links and emphasis, white body text. The site is now dark only (light theme and system-preference switch removed).

### 1.3 Landing page (`src/app/(public)/page.tsx`)
- Headline changed to "One Quiz. Every Day."
- Highlights grew from 4 to 6 cards, each with an icon: added "Daily, weekly and all-time ranks" and "Built for every learner".
- Added a "Daily learning habit" tag and a solid gold fallback for the gradient headline (including forced-colors mode).
- Header: "Sign in" is now a plain link so "Create account" is the single highlighted button.

### 1.4 Demo accounts and offline demo mode
- `supabase/demo_accounts.sql`: script that creates two pre-confirmed accounts in a real Supabase project (`demo.admin@example.com`, `demo.student@example.com`, password `Demo@12345`). **It has not been run.**
- Login page shows a "Demo logins" box; clicking an account fills the form and signs in (`src/features/auth/AuthForms.tsx`).
- **Offline demo mode** (works with no Supabase connection), switched on by `NEXT_PUBLIC_DEMO_OFFLINE=true` in `.env.local`:
  - `src/lib/demo/store.ts`: in-memory sample data (8 learners, 16 questions, 7 daily quizzes, attempts, notifications, audit logs) that mirrors the real database functions, including admin edits.
  - `src/lib/demo/session.ts`: cookie-based fake session (`dq_demo`).
  - Wiring in `src/lib/rpc.ts`, `src/lib/session.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/middleware.ts`, `src/features/auth/actions.ts`, `src/features/profiles/actions.ts`, and `src/app/auth/signout/route.ts`.
  - Fetched all 9 learner pages and all 16 admin pages with a demo cookie; all loaded without errors.

### 1.5 UI polish pass (mostly `src/app/globals.css`)
- Depth, gradients, hover and press motion, page fade-in (disabled for reduced motion), gold focus rings on form fields.
- Sidebar: active-item accent bar, user block with avatar initial, name and role.
- Tables: row hover, own row highlighted gold; leaderboard ranks 1 to 3 get gold, silver and bronze medals; type tabs became a segmented control.
- Quiz: gold timer pill, gradient progress bar, larger answer rows.
- Calendar: today and in-progress days outlined.
- Sign-in and sign-up card glow.
- Loading skeletons for learner and admin sections (`loading.tsx` files).

### 1.6 Fixes from the design and interaction reviews
- Dashboard hero button is now "Open today's quiz" and goes to the page that shows the rules first, so a mis-tap cannot use up the one attempt.
- Hover slide and gold border limited to real buttons (`button.option`), fixing a regression I introduced where non-clickable answer rows on the results page looked clickable.
- Submitting now goes straight to the results page, which opens with a large score, a message, and leaderboard and dashboard buttons.
- Results page: numbered correct/wrong/skipped dots that jump to each question, plus an "All questions / Needs review" filter.
- Quiz player: timer turns amber at 60 seconds and red and pulsing in the last 10; browser warning when leaving mid-attempt; keyboard shortcuts (A to D or 1 to 4 to answer, arrow keys or N and P to move); Previous and Next stay at the bottom on phones; "Blue = answered" hint changed to "Gold = answered".
- Error and not-found pages: they already existed (my earlier claim that they were missing was wrong). I replaced them with versions that add "Back to dashboard" and "Try again" actions. Revert with git if you prefer the originals.
- Stat cards: numbers are white by default; only the key figure is gold.
- Profile page now shows total points, quizzes completed, streak and accuracy.

### 1.8 Contrast, documentation and privacy (latest round)
- **Contrast fixed:** button gold `#a87530` to `#8f6120` (white on it 5.4:1), hover `#9a6925` (4.8:1), button and hero gradients darkened so every stop is at least 4.5:1, hero's white overlay reduced to 8%, avatar gradient darkened. Also found and fixed: white text on the red danger button (2.3:1) now uses dark text (8.0:1). Ratios recorded in `docs/design-system.md`.
- **Docs updated to match the project:** `README.md` (demo mode, design system), `.env.example` (demo flag, commented out), `docs/architecture.md` (analytics, demo layer, frontend conventions), `docs/security.md` (events table, demo-mode risk, analytics privacy), `docs/deployment.md` (apply only migration 0008 to the existing project, never set the demo flag, privacy check in smoke test), `PROJECT_STATUS.md` (new features, migration 0008, tests, risks), new `docs/design-system.md`.
- **Privacy notice rewritten** (`src/app/(public)/privacy/page.tsx`): now covers the optional "preparing for" answer, the three activity records, how data is used, essential cookies only, retention, and that administrators see only combined totals. Still a draft pending legal review.
- **Working agreement:** documentation is updated in the same change as the code it describes.

### 1.11 Pushed and deployed (2026-11-22)
- GitHub: commits through a1af80a on main; CI green. Vercel (Git-connected) deployed automatically: live site serves the new landing page, /login 200, protected routes redirect to /login. Supabase: no new migration beyond 0008 (already applied). Signed-in production flows still unverified.

### 1.10 CSV template for question import
- Admin > Question bank > Import CSV now has a **Download CSV template** button (`src/features/admin/forms.tsx`). The file (`dailyquiz-question-import-template.csv`) has the exact required header and two example rows using a real active category, with a UTF-8 byte-order mark so Excel shows non-English text correctly. The page also lists the active category names and the allowed values (correct option A to D or 1 to 4; difficulty easy, medium or hard; optional https source link). Admins should delete the two example rows before importing, or they are imported as drafts.
- Template builder: `buildQuestionCsvTemplate` in `src/lib/csv.mjs`; a unit test checks it passes the same validation as an uploaded file. No database change.

### 1.9 Connected the local app to the hosted Supabase project
- Offline demo mode was switched off in `.env.local` (line commented out; re-enable it to use the demo again) and the dev server restarted. Signed-out visits to protected pages redirect to `/login`; the demo cookie is ignored.
- Probe of project mbrlibimokxwgybpacer: Auth healthy, migrations 0001 to 0007 in place. Migration 0008 was then applied by the owner in the SQL Editor and re-probed: `track_event` and `admin_get_retention` exist, anon is denied, and the `events` table is unreadable to anon.
- The assistant's Supabase connector only sees the unrelated "Trisha LMS v2.0" project (left untouched), so the owner applied 0008 in the SQL Editor (the CLI cannot log in non-interactively in this environment; a personal access token would be required).
- With demo mode off, the demo-login buttons are hidden; sign in with your real admin account, or run `supabase/demo_accounts.sql` to create the two demo accounts.

### 1.7 Signup and analytics (from the UX strategy)
- Signup asks "What are you preparing for?" (optional) and stores the answer in the account's metadata; no database change needed.
- **Migration `supabase/migrations/20260101000008_product_analytics.sql`**: `events` table (app opened, quiz started, quiz submitted; no free text), `track_event` function, and an admin-only `admin_get_retention` report. `supabase/all_migrations.sql` was regenerated to include it.
- App records events from the dashboard and the start and submit actions (`src/lib/track.ts`); failures never affect the page.
- Admin overview has a new "Habit and retention" section (next-day return, 7-day return, quiz days per week, learners with 4 or more quiz days).
- New tests in `tests/integration/analytics.test.mjs`; the security test now covers the new admin function.

---

## 2. Yet to be done (requested or recommended earlier, not started)

| Item | Why it is not done | What it needs |
|---|---|---|
| ~~Apply migration 0008 to the hosted Supabase project~~ | DONE 2026-11-22 by the owner | Still to do: sign in against the real project and confirm events are recorded and the retention panel appears (it shows once an admin loads the overview) |
| Create the two demo accounts in hosted Supabase (optional) | Not needed for offline demo mode | Run `supabase/demo_accounts.sql` in the SQL Editor, and only on a non-production project |
| Reminders (email or WhatsApp) | Needs a delivery channel and sender setup | Decision on channel, plus consent and unsubscribe handling |
| Topic and exam-based quizzes | Needs a content plan and schema changes | Use the "preparing for" answer to choose or tag quizzes |
| Institution leaderboards | Needs a definition of institutions and how learners join | Product decision, then schema and UI |
| Practice mode (from the spec) | Not built before | Unranked, isolated from points, leaderboards and streaks |
| Rate limiting, bulk-invite function, Playwright end-to-end tests | Listed as not done in `PROJECT_STATUS.md` | Separate tasks |
| Password-reset email flow verification | Never tested against real Supabase | Test after the email and redirect settings are confirmed |
| Cross-browser email confirmation links | Token-hash callback is not implemented (the link only works in the browser that started sign-up) | Add token-hash handling in the auth callback |

---

## 3. Things not mentioned before that I think need attention

Ordered roughly by importance.

### 3.1 Accessibility: white text on the gold buttons fails the standard (FIXED, see 1.8)
I checked the contrast ratios. WCAG AA needs 4.5:1 for normal text.

| Combination | Ratio |
|---|---|
| White on button color `#a87530` | 4.0 |
| White on the button gradient's lighter top `#b8823a` | 3.3 |
| White on hover color `#bd8639` | 3.2 |
| White on the dashboard hero gradient | about 3.4 |
| Gold accent text on the dark background | 7.2 (fine) |
| Muted grey text on cards | 8.7 (fine) |

Earlier I said the button text was readable; that was optimistic. **Fix applied:** button gold darkened to `#8f6120` (5.4:1), hero and button gradients darkened so every stop passes, lighter gold kept for text on dark backgrounds. Still to check in a browser: the visual result.

### 3.2 Offline demo mode must never reach production
- The demo session cookie is unsigned. With the flag on, anyone can set `dq_demo=admin` and become an administrator.
- The demo email and password strings live in `AuthForms.tsx`, so they ship in the browser bundle even when the flag is off.
- **Fix:** refuse to enable demo mode when `NODE_ENV` is production or the host is a Vercel production deployment; move the credentials behind the flag so they are not bundled; and keep `NEXT_PUBLIC_DEMO_OFFLINE` out of Vercel environment settings.
- `supabase/demo_accounts.sql` creates accounts with a known password. Delete those accounts (the file ends with the statement) if it is ever run on a real project.

### 3.3 Verification gaps
- `npm run build` was not run locally, but GitHub CI (which runs the build, tests, typecheck, lint and the database suites) passed on commit 053164d. The Vercel production deployment has not been checked.
- Open the app in a browser and walk through: login via demo buttons, take the quiz with keyboard shortcuts, the leave-page warning, the mobile sticky bar, the results reveal, and sign-up. I could only check these through page output.
- There are no automated tests for the demo store, the new results filter, or the quiz-player behavior. Playwright tests would cover them.

### 3.4 Housekeeping and documentation (mostly done, see 1.8)
- Nothing is committed. Review the diff and commit in logical pieces (theme, demo mode, UI polish, analytics) rather than one large commit.
- Docs were brought up to date on 2026-11-22. Remaining: keep them in step with every future change.

### 3.5 Privacy and policy (partly done, see 1.8)
- Done: the Privacy notice names the event log, the optional "preparing for" answer, cookies and retention.
- Still open: legal review (DPDP Act 2023, parental consent for under-18s), an account-deletion process, and an age-based cleanup of activity events. The Terms page was not reviewed in this round.

### 3.6 Product and UX follow-ups
- Offline demo mode treats today's quiz as always open, ignoring the 6:00 AM IST rule, and resets when the dev server restarts.
- Reduce the cost of the dashboard's extra call that records "app opened" if traffic grows (it is one small write per learner per day, so it is fine for now).
- The results "Needs review" filter and dots depend on the answers being revealed; check how they behave when a quiz's reveal policy hides answers until midnight.
- Consider regional-language content and a light-weight mode for slow connections, since the audience is mobile-first and in India.
- Streaks and daily rankings can add pressure for school-age learners; review the wording of low-score and lost-streak moments.
- The landing-page sample question card was added and then removed on 2026-11-22 (owner's call: not needed on the opening page). Revisit only if visitor testing shows people do not understand what the quiz looks like.

### 3.7 Hosted Supabase and deployment items carried over from `PROJECT_STATUS.md`
- Migration history is not recorded in Supabase (migrations were pasted by hand), so `supabase db push` will not know what is applied.
- Site URL and redirect URLs, and email delivery limits, still need to be confirmed for production sign-up emails.
- Public production setting and sign-up confirmation were recorded earlier; the password-reset path remains untested.
