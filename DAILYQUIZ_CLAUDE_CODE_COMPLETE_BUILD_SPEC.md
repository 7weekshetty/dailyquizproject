# DAILY QUIZ PLATFORM — COMPLETE BUILD SPECIFICATION
## Claude Code implementation brief | Next.js + Supabase + GitHub + Vercel

**Product:** DailyQuiz by fundabuoy  
**Document purpose:** Single source of truth for building the platform from an empty repository, validating it, pushing it to GitHub, maintaining its database in Supabase, and deploying it to Vercel.  
**Audience:** Claude Code acting as product architect, senior full-stack engineer, database engineer, security engineer, QA engineer, and deployment engineer.  
**Status:** Build specification; external account actions require the user's credentials and explicit approval.

---

# 0. EXECUTION CONTRACT — READ FIRST

You are responsible for building a real, working application, not a mock-up, static dashboard, or collection of disconnected screens.

Follow these rules throughout the project:

1. **Inspect before changing.** Inspect the working directory, Git status, existing source, package files, environment examples, migrations, tests, and deployment configuration before making changes. If the repository is empty, initialize the project using this specification.
2. **Preserve valid work.** Do not overwrite useful code, delete data, rewrite Git history, or replace existing migrations without first understanding their purpose.
3. **Use phased implementation.** Build database integrity and authentication before quiz workflows, then scoring, leaderboards, administration, analytics, testing, and deployment.
4. **Database is authoritative.** The browser must never decide official quiz time, score, correctness, points, roles, or eligibility.
5. **Security is part of every feature.** Enforce authorization in PostgreSQL/RLS and trusted server-side operations, not only by hiding UI.
6. **No fake functionality.** Do not display fabricated users, scores, analytics, activity, quiz content, or success messages. A control must work or be clearly marked as not yet available.
7. **No fabricated content.** Do not invent current-affairs questions, sources, facts, or verification claims. Unverified questions must not be published.
8. **Test actual workflows.** A successful TypeScript check or production build is not proof that authentication, RLS, attempts, scoring, or deployment work.
9. **Keep documentation current.** Maintain `PROJECT_STATUS.md`, architecture notes, migration history, setup instructions, and a handover checklist as implementation progresses.
10. **Be honest about external actions.** Do not claim that code was pushed, migrations applied, an account configured, or a deployment completed unless the action was performed and verified.

If credentials or external access are unavailable, finish all local work that can be completed safely, document exact remaining actions, and provide copy-paste commands. Do not request secrets in chat; instruct the user to enter them in local environment files or provider dashboards.

## 0.1 Conflict-resolution rules from the two source specifications

The supplied project blueprint describes the existing DailyQuiz product decisions and a real implementation baseline. The master system prompt supplies broader product, quality, security, and operational requirements. When the two documents differ, use this order:

1. The explicit product rules in this section and Section 1 of this specification.
2. The existing repository's verified behavior and migration history, if an existing repository is being continued.
3. The project blueprint's implementation decisions.
4. The master prompt's broader recommendations.
5. Reversible engineering judgment, documented in `docs/decisions/`.

Important reconciliations:

- **Daily availability:** Use the blueprint's specific window: opens at **06:00 IST** on the quiz date and closes at **00:00 IST the following day**, exclusive. This supersedes the master prompt's generic 00:00 opening suggestion.
- **Attempt deadline:** Earlier of `started_at + 300 seconds` and the quiz closing timestamp.
- **Stack and styling:** Use Next.js 15, React 19, TypeScript, Supabase, and the existing single hand-written CSS design system if continuing the described repository. For a fresh repository, retain this stack and create one coherent CSS system. Do not add Tailwind/shadcn as a second design system unless a documented technical need requires it.
- **Practice mode:** It is a later phase, not part of ranked daily quiz scoring. When implemented, practice attempts must remain isolated from points, leaderboards, and official streaks.
- **Institutions:** Institution administration is optional. Institution leaderboards are gated and must not be presented as active until learner affiliation, approval, eligibility, and ranking rules are implemented.
- **Historical baseline:** The blueprint's reported migrations, features, and deployment describe a prior repository snapshot. They are not proof that this fresh build contains those features or that the old production deployment remains healthy.

---

# 1. PRODUCT DEFINITION AND NON-NEGOTIABLE RULES

## 1.1 Product vision

Build an India-focused daily quiz platform for school students, PUC and college students, competitive and entrance examination aspirants, and quiz enthusiasts.

The platform should create a consistent learning habit through:
- One short official quiz each day.
- Clear explanations after an attempt is finalized.
- Personal performance history and progress.
- Fair competition through Daily, Weekly, and All-Time leaderboards.
- Editorially reviewed educational content.
- A simple and reliable mobile-first experience.

Brand the product as **DailyQuiz by fundabuoy**.

## 1.2 Official daily quiz rules

| Rule | Required behavior |
|---|---|
| Questions | Exactly 10 per published daily quiz |
| Question format | Four options; one correct answer |
| Duration | 5 minutes / 300 seconds |
| Timer authority | Server/database timestamps only |
| Scoring | +10 for each correct answer |
| Incorrect answer | 0 points |
| Unanswered answer | 0 points |
| Maximum score | 100 |
| Negative marking | None |
| Attempts | One consumed attempt per user per official quiz |
| Resume | Resume the same attempt and original deadline only |
| Official timezone | `Asia/Kolkata` |
| Quiz opening | 06:00 IST on quiz date |
| Quiz closing | 00:00 IST on the following date, exclusive |
| Attempt deadline | Earlier of start + 5 minutes and quiz closing |
| Review | Correct answers and explanations only after the user's attempt is finalized and reveal policy permits |
| Daily leaderboard | Official points for the quiz date |
| Weekly leaderboard | Monday 00:00 IST to next Monday 00:00 IST, end exclusive |
| All-Time leaderboard | All eligible official points |
| Ties | Shared competition rank; deterministic display ordering separately |
| Streaks | Motivational only; no bonus points |
| Practice | Unranked and isolated from official points, leaderboards, and streaks |

A user consumes their one attempt when the attempt is created. Abandoning the quiz, closing a browser, losing connectivity, or answering zero questions does not restore the attempt.

## 1.3 Product principles

- Accuracy over quantity.
- Fairness over gamification.
- Server authority over client convenience.
- Clear, age-appropriate language.
- Minimal personal-data collection.
- Affordable, maintainable infrastructure.
- No paid API dependency for core operation.
- No unverified automatic current-affairs publishing.
- Build a stable core before adding advanced features.

---

# 2. TECHNOLOGY STACK AND SYSTEM ARCHITECTURE

## 2.1 Required stack

| Layer | Technology |
|---|---|
| Web framework | Next.js 15 App Router |
| UI | React 19 |
| Language | TypeScript, strict mode |
| Styling | One shared hand-written CSS system |
| Icons | `lucide-react` |
| Authentication | Supabase Auth |
| Database | Supabase PostgreSQL |
| Authorization | PostgreSQL Row Level Security |
| Trusted business logic | PostgreSQL functions/RPC; narrowly scoped server routes when justified |
| Edge function | Supabase Edge Function for bulk invitations, if that feature is enabled |
| Hosting | Vercel |
| Source control | Git + GitHub |
| CI | GitHub Actions |
| Unit tests | Node built-in test runner for portable domain logic |
| Integration tests | Supabase local stack / isolated test project |
| Browser tests | Playwright, if added with a maintainable setup |
| Package manager | npm with committed `package-lock.json` |
| Runtime | Node.js 20.9+ |

Use `@supabase/ssr` and `@supabase/supabase-js` with current compatible versions. Verify the installed versions and official integration patterns before implementation. Do not copy obsolete Supabase auth middleware examples.

## 2.2 Avoid unless justified

Do not add:
- MongoDB.
- Express or a separate backend server.
- Redis.
- A continuously running cron process.
- Paid quiz/content APIs.
- A second styling framework.
- A client-side state library for simple state that React can handle.
- An external analytics service that duplicates the initial database-backed metrics.

A scheduled job may be introduced later for cleanup or notifications, but the quiz must remain correct without a scheduler running.

## 2.3 System architecture

```text
Learner / Administrator Browser
             |
             v
      Vercel / Next.js
      |              |
      |              +---- Server Components / Route Handlers
      |                              |
      v                              v
 Supabase Auth <-------------- Supabase SSR client
                                     |
                                     v
                              Supabase PostgreSQL
                              - Tables
                              - Constraints
                              - RLS policies
                              - Secure RPC functions
                              - Views
                              - Triggers
                                     |
                                     v
                         Authoritative quiz state,
                         answers, scores, points,
                         leaderboards and audit data

GitHub repository
      |
      +---- GitHub Actions: install, test, lint, build
      |
      +---- Vercel Git integration: preview and production deployments

Supabase CLI
      |
      +---- Versioned SQL migrations
      +---- Local development / linked project
      +---- Edge Function deployment
```

The database is the source of truth for all official quiz and ranking data. Next.js provides the presentation layer, authenticated server access, and user experience.

## 2.4 Architectural rules

- Use Server Components by default.
- Use Client Components only for interactive behavior such as quiz selection, timer display, dialogs, and responsive navigation.
- Never send protected answer keys to the browser before reveal.
- Never expose service-role credentials in client code or `NEXT_PUBLIC_*` variables.
- Use database transactions or secure RPC functions for multi-step critical operations.
- Keep domain logic (IST calculations, ranking, CSV parsing, validation) independently testable.
- Avoid fetching entire tables into the browser to calculate analytics or rankings.
- Avoid shared caching for private user data.
- Make every critical mutation safe under retries and concurrent requests.

---

# 3. REPOSITORY AUDIT, INITIALIZATION, AND PROJECT STRUCTURE

## 3.1 Audit first

Before writing code, inspect:

```bash
pwd
git status --short --branch
git remote -v
find . -maxdepth 3 -type f
```

Also inspect:
- `package.json` and lockfile.
- Next.js and TypeScript versions.
- Existing app routes, layouts, components, and styles.
- Supabase client/server setup.
- `middleware.ts` or the current supported session-refresh approach.
- All SQL migrations and migration history.
- RLS policies, grants, triggers, functions, and views.
- Environment variable examples.
- Existing tests and CI workflows.
- Vercel configuration.
- README and status documents.

If an existing DailyQuiz repository is available, compare its state to the blueprint and preserve valid work. Do not blindly recreate the 21 migrations if they already exist. Check the linked migration ledger before applying anything.

## 3.2 Fresh project structure

Use this structure as a guide. Adapt only where the framework or an existing repository makes a clear case for a different layout.

```text
dailyquiz/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── architecture.md
│   ├── database-schema.md
│   ├── security.md
│   ├── api-and-rpc.md
│   ├── testing.md
│   ├── deployment.md
│   ├── operations-runbook.md
│   └── decisions/
├── public/
│   ├── images/
│   └── brand/
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   │   ├── page.tsx
│   │   │   ├── how-it-works/
│   │   │   ├── privacy/
│   │   │   └── terms/
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   ├── signup/
│   │   │   ├── forgot-password/
│   │   │   ├── reset-password/
│   │   │   └── auth/callback/
│   │   ├── (learner)/
│   │   │   ├── dashboard/
│   │   │   ├── daily-quiz/
│   │   │   ├── results/[attemptId]/
│   │   │   ├── quiz-history/
│   │   │   ├── calendar/
│   │   │   ├── leaderboards/
│   │   │   ├── notifications/
│   │   │   └── profile/
│   │   ├── (admin)/
│   │   │   └── admin/
│   │   │       ├── dashboard/
│   │   │       ├── quizzes/
│   │   │       ├── questions/
│   │   │       ├── categories/
│   │   │       ├── verification/
│   │   │       ├── users/
│   │   │       ├── institutions/
│   │   │       ├── analytics/
│   │   │       └── audit-logs/
│   │   ├── api/
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── layout/
│   │   ├── dashboard/
│   │   ├── quiz/
│   │   ├── leaderboard/
│   │   ├── admin/
│   │   └── ui/
│   ├── features/
│   │   ├── auth/
│   │   ├── profiles/
│   │   ├── questions/
│   │   ├── quizzes/
│   │   ├── attempts/
│   │   ├── scoring/
│   │   ├── leaderboards/
│   │   ├── analytics/
│   │   └── institutions/
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts
│   │   │   ├── server.ts
│   │   │   └── middleware.ts
│   │   ├── auth/
│   │   ├── authorization/
│   │   ├── dates/
│   │   ├── leaderboard-logic.mjs
│   │   ├── leaderboard-logic.d.mts
│   │   ├── ist-date.mjs
│   │   ├── ist-date.d.mts
│   │   ├── csv.ts
│   │   ├── validation/
│   │   └── logging/
│   ├── types/
│   └── config/
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   ├── functions/
│   │   └── bulk-invite-users/
│   │       └── index.ts
│   └── seed.sql
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── security/
│   └── e2e/
├── .env.example
├── .gitignore
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── package-lock.json
├── tsconfig.json
├── vercel.json
├── README.md
└── PROJECT_STATUS.md
```

Keep the actual implementation simpler if a module is not needed yet. Do not create empty folders and pretend the feature is implemented.

## 3.3 Required scripts

Provide working scripts with names consistent with the project:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "node --test",
    "test:integration": "node --test tests/integration",
    "test:e2e": "playwright test"
  }
}
```

Only retain scripts whose dependencies and test files actually exist. Add Playwright scripts only after configuring Playwright.

---

# 4. VISUAL DESIGN AND EXPERIENCE

## 4.1 Brand

- Product name: **DailyQuiz**
- Brand attribution: **by fundabuoy**
- Typeface: **Inter** throughout the UI.
- Palette: derive from the official supplied logo when available. Until then, use a restrained, accessible neutral palette with one primary accent and semantic success/warning/error colors.
- Avoid excessive gradients, animations, shadows, and gamification.
- Do not embed links in captions or decorative copy.
- Do not use emoji as a substitute for icons.

If no logo is supplied, use a temporary text-based wordmark and document that final brand colors/logo remain pending. Do not invent an official logo.

## 4.2 Shared design system

Create one global stylesheet: `src/app/globals.css`. Define reusable tokens for:
- Color.
- Typography.
- Spacing.
- Radius.
- Borders.
- Shadows.
- Layout widths.
- Breakpoints.
- Focus rings.
- Light and dark themes if both are supported.

Use consistent classes such as:

```css
.app-shell
.sidebar
.topbar
.main-content
.hero-card
.stat-card
.panel
.primary-button
.secondary-button
.form-field
.data-table
.theme-dark
```

These names are guidance; define a coherent actual class system and reuse it. Do not create a second competing stylesheet or visual system for admin screens.

## 4.3 Responsive behavior

Support:
- Small mobile screens.
- Large mobile screens.
- Tablets.
- Laptops.
- Desktop monitors.

The daily quiz must be fully usable on a narrow phone screen without horizontal scrolling. Tables should adapt to cards or controlled horizontal overflow. Navigation should collapse cleanly.

## 4.4 Accessibility

Target WCAG 2.2 AA where practical:
- Semantic HTML.
- Keyboard navigation.
- Visible focus indicators.
- Labels and accessible descriptions.
- Sufficient contrast.
- Screen-reader announcements for quiz state.
- Do not rely on color alone.
- Respect reduced-motion preferences.
- Do not announce every second of the countdown to screen readers.
- Ensure dialogs trap and restore focus correctly.

---

# 5. USER ROLES, AUTHENTICATION, AND PROFILES

## 5.1 Roles

Minimum roles:
- `learner`
- `admin`

The database is authoritative for role assignment. Users must never be able to promote themselves or alter their own account status.

## 5.2 Learner permissions

Learners can:
- Register, log in, log out, and recover passwords.
- Verify email where configured.
- View and update permitted profile fields.
- View the current Daily Quiz and its availability state.
- Start, resume, and submit one eligible attempt.
- View their own finalized results and permitted answer review.
- View their own quiz history, calendar, metrics, and notifications.
- View public Daily, Weekly, and All-Time leaderboards.
- Retrieve their own rank even if outside the visible top 100.

Learners cannot:
- Change role or account status.
- Read answer keys before reveal.
- Read or modify another user's private data.
- Submit scores, correctness flags, points, or official time.
- Create a second attempt for the same official quiz.
- Change a deadline.
- Modify finalized attempts.
- Access admin APIs or data.

## 5.3 Administrator permissions

Administrators can:
- Access the protected admin dashboard.
- Create and manage categories.
- Create and edit question drafts.
- Import question CSV files.
- Review and verify sources.
- Create, preview, validate, schedule, publish, and archive quizzes.
- View users, attempts, results, and platform analytics.
- Manage institution records if the institution module is enabled.
- Invite learners in bulk if the Edge Function is enabled.
- Review audit logs.
- Export permitted reports.

Every privileged operation must independently check the actor's database role. A hidden button is not authorization.

## 5.4 Authentication

Implement:
- Email/password sign-up and sign-in.
- Sign-out.
- Session refresh and persistence.
- Protected route handling.
- Email verification if configured.
- Forgot-password and reset-password flow.
- Auth callback route.
- Suspended-account handling.
- Clear validation and error messages.

Use Supabase Auth; never build custom password storage. Never log passwords, access tokens, refresh tokens, or secrets.

## 5.5 Profiles

Create `profiles` linked to `auth.users`.

Minimum fields:
- `id` UUID primary key.
- `user_id` UUID unique FK to `auth.users`.
- `display_name` (1–60 characters).
- `role` (`learner` or `admin`) or a protected role relation.
- `account_status` (`active`, `suspended`, and any explicitly supported lifecycle state).
- `created_at`.
- `updated_at`.

Optional fields only where justified:
- `username`.
- `avatar_url`.
- `educational_level`.
- `preferred_categories`.

Collect the minimum data needed. Do not require phone number, date of birth, school, or college for the initial core quiz experience.

A database trigger should create a profile at registration. A separate trigger or restricted update strategy must protect `user_id`, `role`, and `account_status`.

Provision the first administrator through a documented trusted procedure after a normal account is created. Never grant admin based on a signup form, URL parameter, or client metadata.

---

# 6. QUESTION BANK AND CONTENT QUALITY

## 6.1 Initial question model

Every question must contain:
- Question prompt.
- Category.
- Optional subcategory/topic.
- Difficulty: `easy`, `medium`, or `hard`.
- Exactly four non-empty options.
- Exactly one correct option.
- Explanation.
- Source reference (HTTPS URL where available/required).
- Verification status.
- Creation/update metadata.

Use an options JSON array or normalized option table consistently. If using JSONB, validate array length and structure in trusted database logic. Protect correct-answer information from ordinary learner access.

## 6.2 Suggested configurable categories

Seed categories such as:
1. General Knowledge.
2. Current Affairs.
3. Indian History.
4. Indian Geography.
5. Indian Polity and Constitution.
6. Indian Economy.
7. Science and Technology.
8. Environment and Ecology.
9. Logical Reasoning.
10. Quantitative Aptitude.
11. English Vocabulary and Grammar.
12. Computer Awareness.
13. Sports.
14. Art and Culture.
15. Important Days and Events.
16. International Affairs.
17. Awards and Honours.
18. Books and Authors.
19. Space and Astronomy.
20. Education and Examination Awareness.

Administrators must be able to add categories without changing application code. Category creation requires both appropriate SQL grants and RLS policy.

## 6.3 Question editorial standards

Every published question must:
- Have one defensible correct answer.
- Be unambiguous.
- Use plausible, distinct distractors.
- Include a useful explanation.
- Be factually checked.
- Be appropriate for its intended audience and difficulty.
- Avoid accidental answer clues.
- Avoid outdated facts framed as current.
- Include event-date context for time-sensitive facts.

For current affairs, record separately:
- Event date.
- Question creation date.
- Source publication date where known.
- Verification date.
- Source/publisher reference.
- Reviewer.
- Relevant category/topic.

Do not fabricate sources, appointments, rankings, statistics, government announcements, awards, or current events. AI-assisted drafting may be added later, but human editorial verification is mandatory before publication.

## 6.4 Question verification workflow

Question lifecycle:
`draft -> pending_verification -> verified -> archived`

Only verified questions can be selected for an official daily quiz.

When a verified question is edited:
- Reset verification status to unverified.
- Clear `verified_by` and `verified_at`.
- Record the edit in the audit log.
- Require verification again.

Store enough metadata to reproduce the exact question and answer that appeared in a historical attempt. Use immutable question versions or immutable quiz snapshots.

---

# 7. QUIZ AUTHORING, VALIDATION, AND PUBLICATION

## 7.1 Quiz fields

A quiz should include:
- `id`
- `title`
- `description`
- `quiz_date` (official IST calendar date)
- `starts_at`
- `ends_at`
- `status`
- `published_at`
- `created_by`
- scoring configuration/version
- answer reveal policy
- timestamps/version metadata

Statuses:
- `draft`
- `scheduled`
- `published`
- `archived`

Use validated status transitions. A quiz cannot be published by a learner or by an unauthorized admin.

## 7.2 Publication validation

Before publication, the database must validate:

1. Exactly 10 questions are assigned.
2. No question is assigned twice.
3. All 10 questions are verified and active.
4. Each question has non-empty prompt and explanation.
5. Each question has exactly four valid options.
6. Exactly one option is correct.
7. Required source metadata is present according to editorial policy.
8. The quiz date and availability window are valid.
9. No conflicting published quiz exists for the same date.
10. The publisher is an authorized administrator.
11. The scoring policy is valid and immutable for that quiz.
12. A historical quiz with attempts cannot be silently rewritten.

Use a transaction-safe publication RPC. A client-side count check is not sufficient.

## 7.3 Availability window

For quiz date `D` in `Asia/Kolkata`:
- Opens at `D 06:00:00 Asia/Kolkata`.
- Closes at `(D + 1 day) 00:00:00 Asia/Kolkata`, exclusive.

The quiz is available only when:
`now() >= starts_at AND now() < ends_at`

Use `timestamptz` for timestamps. Derive the quiz date explicitly in `Asia/Kolkata`; never rely on server, browser, or database session default timezone.

One published official daily quiz per IST date in the initial release. Enforce this in database logic and/or a partial unique index that matches the intended status semantics.

A valid scheduled quiz must become available based on its timestamps even if a scheduled job did not run. Do not make quiz availability depend solely on a cron process.

## 7.4 CSV question import

Support up to 250 rows per import.

Required CSV header:

```csv
category,question,option_a,option_b,option_c,option_d,correct_option,explanation,source_url,difficulty
```

Rules:
- Category must match an active category.
- `correct_option` accepts A–D or 1–4.
- Difficulty must be `easy`, `medium`, or `hard`.
- Source URL must be HTTPS when provided/required by policy.
- Reject malformed rows with row-specific errors.
- Validate the complete file before committing.
- Import drafts as unverified.
- Avoid partial imports unless explicitly designed and clearly reported.
- Never accept role, verification, or publication status from CSV.

## 7.5 Bulk learner invitation CSV

If bulk invitations are enabled, accept up to 100 learners per import:

```csv
email,display_name
```

Do not accept role or password columns. Use a Supabase Edge Function named `bulk-invite-users`, authenticate the caller, verify the caller is an admin, validate all rows, rate-limit appropriately, and return row-level results. Keep the service-role key inside the Edge Function's server environment only.

---

# 8. DAILY QUIZ ATTEMPT LIFECYCLE

This is the most important user-facing workflow. Implement and test it before cosmetic features.

## 8.1 Starting an attempt

When a learner clicks Start Quiz:

1. Authenticate the user.
2. Confirm account status is active.
3. Derive the current quiz date using `Asia/Kolkata`.
4. Confirm an eligible published quiz exists and is currently open.
5. Check for an existing attempt for that user and quiz.
6. If an active unexpired attempt exists, return it for resume.
7. If an attempt has expired, finalize it before returning its result.
8. If a finalized attempt exists, return the existing result/review state.
9. Otherwise create exactly one attempt atomically.
10. Set `started_at` using database time.
11. Set `deadline_at` to the earlier of `started_at + interval '5 minutes'` and `quiz.ends_at`.
12. Return only permitted quiz content, attempt ID, deadline, and server-time reference.

Enforce uniqueness with a database constraint on the official attempt identity, such as `(user_id, quiz_id)`. Concurrent requests must not create duplicate attempts.

## 8.2 Timer

The browser timer is display-only. The database timestamp is authoritative.

The deadline must not reset when the user:
- Refreshes.
- Opens a new tab.
- Closes and reopens the browser.
- Logs out and back in.
- Changes device.
- Changes the device clock.

On resume, calculate remaining time from the server-provided deadline and a synchronized server-time reference. Do not rely solely on a JavaScript counter.

## 8.3 Answer saving

Persist selected answers through a trusted operation. Validate:
- Authenticated owner.
- Attempt exists and is still active.
- Attempt has not expired.
- Question belongs to the attempt's quiz snapshot.
- Selected option belongs to that question.
- The answer is not being changed after finalization.

Use an upsert/update model with a unique key `(attempt_id, question_id)`. Return a clear saved state and handle temporary network errors without silently discarding the user's selection.

## 8.4 Resume and abandonment

An unfinished attempt can be resumed only before its original deadline. The deadline never resets. If the user abandons the quiz, the attempt remains consumed.

If the user reconnects after expiry, finalize the attempt using the saved answers. Unanswered questions receive zero.

## 8.5 Manual submission

Before submission:
- Show answered count.
- Show unanswered count.
- Ask for confirmation.
- Explain that submission is final and the attempt cannot be restarted.

The finalization operation must:
1. Verify authenticated ownership.
2. Lock the attempt row or otherwise serialize concurrent finalization.
3. Return the already finalized result if this is a safe retry.
4. Validate attempt deadline and quiz rules.
5. Read answer keys from protected database data.
6. Derive correctness server-side.
7. Calculate correct, incorrect, unanswered counts.
8. Calculate score as `correct_count * 10`.
9. Set finalization/submission timestamps.
10. Record official elapsed time from server timestamps.
11. Insert exactly one points ledger row.
12. Commit all state changes atomically.
13. Return the finalized result.

Never accept score, correctness, points, or official elapsed time from the browser.

## 8.6 Timeout finalization and recovery

The system must finalize expired attempts even if the browser closes. Implement a reliable recovery strategy:
- Finalize the current user's expired attempts on authenticated requests to relevant quiz/history/dashboard endpoints.
- Provide an idempotent `finalize_my_expired_attempts` RPC.
- Consider a protected scheduled cleanup only if request-driven cleanup is insufficient.

A scheduler must be authenticated, retry-safe, idempotent, observable, and compatible with the deployment plan. Do not add `node-cron` to a serverless app.

## 8.7 Result reveal

Only after the user's attempt is finalized and the configured reveal policy allows it may the user see:
- Their selected answer.
- Correct answer.
- Explanation.
- Correct/incorrect state.

Do not expose answer keys through:
- Public table reads.
- API payloads.
- Static props.
- Server-rendered HTML.
- Browser bundles.
- Prefetched data.
- Search endpoints.

---

# 9. SCORING, POINTS LEDGER, AND HISTORICAL INTEGRITY

## 9.1 Scoring formula

```text
score = correct_answers * 10
incorrect_answers = 0 points
unanswered_answers = 0 points
maximum_score = 100
```

Store the scoring rule/version with the quiz or an immutable scoring snapshot. Do not change historical scoring rules retroactively.

## 9.2 Points ledger

Create an append-only `points_ledger` with at least:
- `id`
- `user_id`
- `quiz_id`
- `attempt_id`
- `points`
- `event_type`
- `created_at`

Use a unique constraint on `attempt_id` for official award events. Only the trusted finalization operation may insert an award. Learners must have no direct insert/update/delete permission.

The points ledger is the source of truth for aggregate points. If totals are cached later, provide a reconciliation operation and document the cache invalidation strategy.

## 9.3 Historical integrity

Do not let an admin silently change:
- Published question text.
- Options.
- Correct answer.
- Explanation.
- Scoring configuration.
- Quiz membership/order.

after attempts have begun or finalized.

Use immutable question versions or quiz question snapshots. Results and reviews must remain reproducible even if the question bank is later edited or archived.

Corrections to a published question should use a documented correction workflow and audit log. Any score correction must be explicit, authorized, and auditable; never silently rewrite history.

---

# 10. LEADERBOARDS AND RANKING

## 10.1 Leaderboard types

Implement:
1. Daily.
2. Weekly.
3. All-Time.

Only finalized official attempts contribute. Practice attempts never contribute.

## 10.2 Daily

Use the quiz's official `quiz_date` in IST. Display:
- Competition rank.
- Public display name.
- Points.
- Correct answers.
- Completion time where available and appropriate.

The current user must be able to retrieve their own rank even when outside the top 100.

## 10.3 Weekly

Week boundaries:
- Start: Monday 00:00 IST.
- End: following Monday 00:00 IST, exclusive.

Aggregate points from official quiz dates within that period. Convert boundaries explicitly; do not rely on database/server timezone.

## 10.4 All-Time

Aggregate all eligible official points across all time. Do not reset at day/week/month boundaries.

## 10.5 Tie and ordering policy

Use shared competition ranks. Example: `1, 2, 2, 4`.

Daily rank calculation:
1. Higher score.
2. Lower official elapsed time.
3. Earlier server-recorded finalization timestamp.
4. Stable identifier only for deterministic display order, not as a hidden competitive advantage.

For weekly/all-time aggregate boards:
1. Higher total points.
2. More correct answers in the period.
3. Earlier timestamp at which the user reached the final aggregate, if reliably computed.
4. Stable display ordering.

The exact ranking fields must be documented in `docs/architecture.md` and implemented identically in SQL and tests. Where a deterministic display sort is used after shared rank calculation, do not accidentally turn it into a different competition rank.

## 10.6 Privacy and performance

Leaderboard views/functions expose only:
- Display name.
- Approved public avatar, if enabled.
- Rank.
- Aggregate score/points.
- Permitted performance totals.

Never expose email, auth user ID, private profile fields, or private attempt answers. Paginate or cap visible rows. Do not fabricate leaderboard entries for empty states.

---

# 11. LEARNER DASHBOARD, HISTORY, CALENDAR, SEARCH, AND NOTIFICATIONS

## 11.1 Dashboard

Build a useful learner dashboard with:
- Current Daily Quiz status.
- Start/resume/review action depending on attempt state.
- Total official points.
- Quizzes completed.
- Average score.
- Overall accuracy.
- Current streak, if official streak module is enabled.
- Recent activity.
- Daily/weekly rank preview.
- Recent quiz history.

Every metric must be database-derived. Show an empty or “not enough data” state where appropriate.

## 11.2 History and review

Allow the user to view their own:
- Quiz date.
- Quiz title.
- Score.
- Correct/incorrect/unanswered counts.
- Points.
- Completion state.
- Review, if permitted.

Enforce ownership in RPC and RLS, not only in route parameters.

## 11.3 Calendar

Create a month calendar backed by a secure RPC showing the user's official participation state for each date. Use IST date boundaries and avoid leaking other users' participation.

## 11.4 Search

Optional global search should be permission-aware. Search only content the caller is authorized to see. Do not search protected answer keys or private data. Support keyboard shortcut Ctrl/Cmd+K if implemented.

## 11.5 Notifications

If notifications are implemented, include:
- User ownership.
- Type.
- Title/body.
- Read status.
- Created timestamp.
- Safe metadata.

Expose read/mark-read operations through secure RPCs. Do not allow direct cross-user notification access.

---

# 12. STREAKS AND INSTITUTIONS

## 12.1 Official streaks

Streaks are motivational only and never award bonus points.

Define an official participation day as a finalized official daily quiz attempt for that IST quiz date. Calculate streaks from finalized quiz dates, not client activity or login events. Test missed days, timezone boundaries, late finalization, and consecutive-day transitions.

## 12.2 Institutions — optional module

Institution records may include:
- Name.
- Slug.
- City/state.
- Status (`pending`, `approved`, `rejected`, `archived`).
- Created/updated metadata.
- Reviewer and review timestamp.

Admin can create, approve, reject, and edit institution records. Audit all changes.

Do not expose institution leaderboards until all of the following exist:
- Learner institution request/selection.
- Admin approval of learner affiliation.
- Change request workflow.
- Approved institution status.
- A defined active-user eligibility rule.
- Tested institution aggregation and privacy.

Eligibility threshold from the project blueprint: at least **100 active users**. Define active as an approved institution link and at least one finalized official quiz in the previous 30 days. Do not display an institution ranking before the threshold is met.

---

# 13. ADMINISTRATOR EXPERIENCE

## 13.1 Admin navigation

Include functional screens for:
- Overview.
- Quiz Studio.
- Question Bank.
- Source Verification.
- Categories.
- Scheduled Quizzes.
- Published/Archived Quizzes.
- Users.
- Attempts and Results.
- Leaderboards.
- Analytics.
- Institutions (if enabled).
- Audit Logs.
- Settings.

Do not show fake or nonfunctional navigation items. Mark future features as unavailable or omit them.

## 13.2 Admin overview metrics

Show real metrics:
- Registered users.
- Active users with a defined period.
- Published quizzes.
- Question bank count.
- Official attempts started.
- Finalized attempts.
- Timed-out attempts.
- Average and highest score.
- Participation trend.
- Upcoming quizzes.
- Recent admin activity.

Define every metric and calculate it in SQL/trusted server logic.

## 13.3 Quiz Studio

Admin must be able to:
- Create a draft quiz.
- Select exactly 10 verified questions.
- Reorder questions.
- Preview the quiz.
- Validate publication readiness.
- Schedule or publish.
- Archive according to historical rules.
- View participation and question performance.

The interface should not require raw JSON for ordinary quiz authoring.

## 13.4 Question Bank

Admin must be able to:
- Search and filter by category, difficulty, verification status.
- Create and edit drafts.
- Add four options and choose the correct one.
- Add explanation and source reference.
- Import CSV.
- Submit for verification.
- Archive questions.

Show validation errors next to the relevant fields/rows.

## 13.5 Source verification

Provide a verification queue with:
- Question prompt.
- Options.
- Correct answer.
- Explanation.
- Source link.
- Source metadata.
- Verification status.
- Reviewer action.

Only authorized admins can verify. Editing a verified question resets verification.

## 13.6 User administration

Admin can:
- Search users.
- View permitted profile and participation details.
- Suspend/reactivate users.
- Manage roles through a protected and audited workflow.

Never display passwords, tokens, or unnecessary private data. Prevent accidental demotion/deletion of the last active administrator.

## 13.7 Audit logs

Record:
- Quiz creation/edit/publication/archive.
- Question creation/edit/verification.
- Correct-answer changes.
- Scoring changes.
- User suspension/reactivation.
- Role changes.
- Institution decisions.
- Sensitive exports/settings changes.

Include actor, action, entity type/id, timestamp, and safe before/after summary where appropriate. Never log secrets or unnecessary personal data. Audit logs must be append-only to ordinary application users.

---

# 14. DATABASE DESIGN — SUPABASE POSTGRESQL

## 14.1 Core tables

Use normalized tables where they improve integrity. Table names may follow the existing repository conventions, but document any differences.

### `profiles`
- `id`
- `user_id` FK to `auth.users`, unique
- `display_name`
- `role`
- `account_status`
- optional `username`, `avatar_url`, `educational_level`
- `created_at`
- `updated_at`

### `categories`
- `id`
- `name`
- `slug`
- `description`
- `is_active`
- timestamps

### `questions`
- `id`
- `category_id`
- `prompt`
- `options` JSONB array of exactly four objects, or normalized option records
- `correct_index` 0–3, protected
- `explanation`
- `difficulty`
- `source_reference`
- source/event metadata
- `verification_status`
- `verified_by`
- `verified_at`
- `created_by`
- timestamps

### `question_versions` (recommended)
Immutable snapshots of verified question content. Include prompt, options, correct index, explanation, source metadata, version number, author/reviewer, and timestamps. If using snapshots inside quiz membership instead, document that model and prove historical reproducibility.

### `quizzes`
- `id`
- `title`
- `description`
- `quiz_date` (date)
- `starts_at` (`timestamptz`)
- `ends_at` (`timestamptz`)
- `status`
- scoring configuration/version
- answer reveal policy
- `published_at`
- `created_by`
- timestamps

### `quiz_questions`
- `id`
- `quiz_id`
- question/version reference or immutable snapshot
- `display_order`
- unique `(quiz_id, display_order)`
- unique question assignment per quiz

### `attempts`
- `id`
- `quiz_id`
- `user_id`
- `quiz_date`
- `status`
- `started_at`
- `deadline_at`
- `submitted_at`
- `finalized_at`
- `score`
- `correct_count`
- `incorrect_count`
- `unanswered_count`
- `time_taken_seconds`
- `points_awarded`
- timestamps
- unique `(user_id, quiz_id)`

### `attempt_answers`
- `id`
- `attempt_id`
- `question_id` or immutable quiz-question ID
- `selected_option`
- trusted correctness result, if stored
- `answered_at`
- unique `(attempt_id, question_id)`

### `points_ledger`
- `id`
- `user_id`
- `quiz_id`
- `attempt_id`
- `points`
- `event_type`
- `created_at`
- unique official award per attempt

### `audit_logs`
- `id`
- `actor_user_id`
- `action`
- `entity_type`
- `entity_id`
- safe metadata
- `created_at`

### `notifications`
- `id`
- `user_id`
- `type`
- `title`
- `body`
- `metadata`
- `read_at`
- `created_at`

### `institutions` (optional)
- `id`
- `name`
- `slug`
- location fields
- `status`
- review metadata
- timestamps

### `user_institutions` (later phase)
Approved learner-to-institution association with review and change-request metadata.

## 14.2 Views

Create secure views or RPC-backed projections for:
- `published_quiz_content` — answer-free question content only.
- `daily_leaderboard`.
- `weekly_leaderboard`.
- `all_time_leaderboard`.

Leaderboard views must expose only approved public fields. Verify view security semantics and underlying grants; do not assume a view automatically provides the desired RLS behavior.

## 14.3 Required database integrity

Enforce with constraints, triggers, and secure functions:
- Foreign keys and ownership.
- Valid statuses.
- Valid timestamp relationships.
- Exactly 10 questions before publication.
- Four valid options per question.
- Exactly one correct option.
- One published official quiz per IST date.
- One consumed official attempt per user/quiz.
- Answer question belongs to quiz snapshot.
- Selected option belongs to question.
- Nonnegative scores and points.
- Score no greater than 100.
- One points award per finalized attempt.
- No mutation of finalized attempts.
- Historical content integrity.
- Admin-only content management.
- User cannot modify role/account status.

A policy alone is not enough: each exposed table needs appropriate SQL grants **and** RLS policies. Review both.

## 14.4 RLS policy matrix

Document and test every table. Expected baseline:

| Resource | Anonymous | Learner | Admin |
|---|---|---|---|
| Profiles | No private access | Own permitted fields only | Permitted admin view |
| Categories | Active public categories only if needed | Read active | Full managed access |
| Questions | No answer-key access | Answer-free published content only | Full authorized management |
| Quizzes | Published metadata only if public | Published eligible quiz content | Full authorized management |
| Attempts | No | Own attempts only | Authorized review |
| Attempt answers | No | Own answers only; reveal gated | Authorized review |
| Points ledger | No | Own ledger/aggregate | Authorized reporting |
| Audit logs | No | No | Read through protected admin RPC |
| Notifications | No | Own only | No broad access unless justified |
| Institutions | Public approved subset only if required | Approved data only | Admin management |

Prefer RPCs for sensitive mutations and protected data. Revoke direct table mutations where trusted RPCs are the intended interface.

---

# 15. SECURE DATABASE FUNCTIONS / RPC CONTRACT

All privileged functions must:
- Use `SECURITY DEFINER` only when necessary.
- Set a safe `search_path` (prefer `set search_path = ''` and fully qualify objects).
- Explicitly check `auth.uid()`.
- Explicitly check role and ownership.
- Validate every argument.
- Return only permitted columns.
- Be granted only to intended roles.
- Be tested with authenticated users of different roles.
- Avoid dynamic SQL unless parameterized and justified.

Implement these RPCs or equivalent secure operations.

## 15.1 Quiz lifecycle

- `start_daily_attempt()`
- `save_attempt_answer(attempt_id, question_id, selected_option)`
- `finalize_attempt(attempt_id)`
- `finalize_my_expired_attempts()`

## 15.2 Review and history

- `get_my_quiz_review(attempt_id)`
- `get_my_quiz_history(limit, cursor)`
- `get_my_quiz_calendar(year, month)`

## 15.3 Dashboard

- `get_my_dashboard_metrics()`
- `get_my_official_activity(period)`
- `get_my_rank(leaderboard_type, period_key)` or equivalent.

## 15.4 Search and notifications

- `search_my_quiz_content(query)`
- `get_my_notifications(limit, cursor)`
- `mark_my_notification_read(notification_id)`
- `mark_all_my_notifications_read()`
- Notification creation trigger/function where appropriate.

## 15.5 Admin quiz/content

- `get_admin_question_bank(filters, pagination)`
- `get_question_verification_queue(filters, pagination)`
- `verify_question(question_id, decision, notes)`
- `validate_quiz_publication(quiz_id)`
- `publish_daily_quiz(quiz_id)`
- Category create/update/archive functions.

## 15.6 Admin institutions and audit

- `get_admin_institutions(filters, pagination)`
- `admin_create_institution(...)`
- `admin_review_institution(...)`
- `admin_update_approved_institution(...)`
- `get_admin_audit_logs(filters, pagination)`

## 15.7 Additional requirements

- Use `CREATE OR REPLACE` carefully and version migrations.
- Reload PostgREST schema cache when required:
  `NOTIFY pgrst, 'reload schema';`
- Restrict execution grants on trigger/helper functions that should not be callable directly.
- Never trust that a UI role check is enough.
- Do not use service role as a shortcut for ordinary user-scoped operations.

---

# 16. IST DATE AND TIME IMPLEMENTATION

Create a shared, unit-tested date utility module for:
- Current IST quiz date.
- Quiz open/close boundaries.
- Weekly start/end.
- Calendar month calculations.
- Greeting/time-of-day bands if shown.
- Formatting date/time for display.
- Converting a local IST date/time to a timestamp safely.

Use `Asia/Kolkata` explicitly. Do not rely on machine locale or UTC date slicing without conversion.

Recommended test boundaries:
- 05:59:59 IST: quiz not open.
- 06:00:00 IST: quiz opens.
- 23:59:59 IST: quiz remains open if it is the same quiz date.
- 00:00:00 next day: quiz is closed.
- Weekly Monday 00:00 IST boundary.
- Sunday 23:59:59 IST remains in the prior week.

For a start at 23:58 IST, the official attempt deadline is capped at midnight, not 00:03 IST.

The client timer should use server time and deadline. It may visually tick every second, but all save/finalize operations must check database time.

---

# 17. API, SERVER ACTIONS, AND ERROR HANDLING

Prefer typed feature-level server functions and secure RPCs. Keep the number of mutation pathways small.

For every operation define:
- Authentication requirement.
- Authorization rule.
- Input schema.
- Database operation/RPC.
- Success response.
- Expected errors.
- Retry/idempotency behavior.
- Logging policy.

Use Zod or equivalent runtime validation at untrusted boundaries. Do not duplicate complex business rules only in client validation.

Error handling:
- Return useful user-facing messages without exposing SQL internals.
- Log correlation IDs and safe diagnostic context.
- Never log secrets, tokens, full private records, or answer keys.
- Distinguish unavailable quiz, already attempted, expired attempt, suspended account, invalid input, and temporary network/database failure.
- Retry only operations designed to be idempotent.

---

# 18. SECURITY, PRIVACY, AND INDIAN CONTEXT

Implement:
- Supabase Auth and secure session handling.
- RLS on every exposed table.
- Least-privilege grants.
- Server-side admin checks.
- Answer-key protection.
- Input validation and safe rendering.
- Rate limits for sensitive actions where appropriate.
- Protection against duplicate starts/submissions.
- Secure secret management.
- Audit logging.
- Dependency review.
- Safe error handling.
- Account suspension enforcement.
- Backup and recovery documentation.

Do not assume in-memory rate limiting is global in serverless deployments. If global limits are needed, use a supported shared mechanism.

## 18.1 Minors and privacy

The platform may be used by minors. Before public launch, assess applicable Indian data-protection obligations, including the Digital Personal Data Protection Act, 2023, and the rules and commencement requirements in force at launch.

Review:
- Age-appropriate onboarding.
- Parental consent where legally required.
- Privacy notices.
- Data minimization.
- Data retention and deletion.
- Third-party processors.
- Security incident response.
- Account deletion and historical leaderboard treatment.

Do not claim legal compliance merely because technical controls exist. Privacy policy and terms must receive appropriate legal review before public launch.

---

# 19. ANALYTICS AND REPORTING

All metrics must come from real database records.

Suggested metrics:
- Total registered users.
- Active users over a clearly defined period.
- Quiz participation by date.
- Unique participants.
- Attempts started.
- Attempts finalized.
- Timed-out/abandoned attempts.
- Completion rate.
- Average and median score.
- Highest/lowest score.
- Average completion time.
- Score distribution.
- Correct-answer rate per question.
- Category-level performance.
- Registration and participation trends over 7/30 days.

Define each metric precisely. For example, a started attempt is not necessarily a completed attempt. Define how timed-out attempts count in completion and score statistics.

Aggregate in SQL or trusted server code. Do not download all attempts into the browser to calculate metrics. Add indexes based on actual query patterns and inspect query plans when performance requires it.

---

# 20. TESTING STRATEGY AND ACCEPTANCE CRITERIA

Testing is mandatory. Do not suppress or skip failing tests to claim completion.

## 20.1 Unit tests

Test:
- IST date conversion.
- Daily opening and closing boundaries.
- Weekly period boundaries.
- Calendar month calculations.
- Deadline capping at quiz close.
- Score calculation.
- Competition ranking and shared ties.
- CSV parsing and validation.
- Quiz publication validation helpers.
- Streak edge cases.
- Any deterministic domain logic.

Keep pure domain logic in portable `.mjs` modules with `.d.mts` declarations where useful, so Node's built-in test runner can import it without a TypeScript build step.

## 20.2 Integration/security tests

Use an isolated Supabase local instance or dedicated test project and at least:
- Learner A.
- Learner B.
- Admin.
- Suspended learner.

Test:
- A cannot read B's profile/private attempts.
- Learners cannot access admin RPCs.
- Learners cannot alter role/account status.
- Correct answer is not exposed before reveal.
- Only own attempt answers can be read.
- Direct writes to scores/points fail.
- Duplicate concurrent attempt starts create one attempt.
- Duplicate finalization awards points once.
- An answer cannot reference a question/option outside the quiz.
- Expired attempt cannot accept answer changes.
- Finalized attempt cannot be modified.
- RLS and grants work together.
- View security does not leak private fields.
- Admin role is checked inside privileged functions.

## 20.3 Quiz lifecycle tests

- Quiz has exactly 10 valid questions.
- Quiz is unavailable before 06:00 IST.
- Quiz is available from 06:00 IST.
- Quiz closes at 00:00 IST next day.
- Attempt starts with a 300-second deadline unless closing sooner.
- Refresh resumes the original deadline.
- Browser clock manipulation has no effect.
- Network retry does not create duplicate attempts.
- Manual submission finalizes once.
- Timeout finalizes once.
- Unanswered questions earn zero.
- A user cannot take a second attempt.

## 20.4 Scoring and leaderboard tests

- Correct answer earns 10.
- Wrong/unanswered earns 0.
- Maximum is 100.
- Client-supplied score is ignored/rejected.
- Duplicate finalization cannot duplicate points.
- Daily board uses correct quiz date.
- Weekly board uses Monday-to-Monday IST.
- All-Time totals accumulate.
- Ties use documented competition ranking.
- Current-user rank works outside top 100.
- Pagination preserves rank.
- No private identifiers leak.

## 20.5 Admin tests

- Unauthorized quiz publication is rejected.
- Exactly 10 verified questions required.
- Duplicate question assignments rejected.
- CSV malformed rows report useful errors.
- Editing verified content resets verification.
- Historical quiz snapshot remains unchanged.
- Admin actions create audit logs.
- Institution eligibility is false at 99 and true at 100 active users, once that module is implemented.

## 20.6 Browser end-to-end tests

Test at least:
1. Register/login.
2. Session persists.
3. Learner dashboard loads.
4. Daily quiz availability.
5. Start quiz.
6. Answer and navigate.
7. Refresh and resume.
8. Submit and confirm.
9. Result/review.
10. History.
11. Leaderboard.
12. Admin login and question authoring.
13. Verify questions.
14. Publish quiz.
15. Import CSV.
16. Invite users if feature enabled.

## 20.7 Quality gate

Before every push:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

If integration/e2e tests are configured, run them in CI or document exactly why a specific environment-dependent test is not run. Do not label a test as passed unless it ran successfully.

---

# 21. GITHUB REPOSITORY AND CI/CD

## 21.1 Repository hygiene

Commit:
- Application source.
- SQL migrations.
- Safe seed scripts.
- Tests.
- `.env.example`.
- README and docs.
- CI workflows.
- Lockfile.

Never commit:
- `.env.local`.
- Real credentials.
- Supabase service-role key.
- Production data exports.
- Tokens.
- Private user records.

Ensure `.gitignore` includes at least:

```gitignore
node_modules/
.next/
out/
.env
.env.*
!.env.example
.vercel/
coverage/
playwright-report/
test-results/
.DS_Store
```

Adjust carefully if the project uses a different env naming convention. Confirm `.env.example` remains tracked.

## 21.2 GitHub Actions

Create `.github/workflows/ci.yml` to:
1. Check out code.
2. Set up Node 20.
3. Run `npm ci`.
4. Run unit tests.
5. Run typecheck.
6. Run lint.
7. Run production build.

Use build-only placeholder public Supabase values in CI if the Next.js build requires them. Do not use production secrets for ordinary CI. Database migration validation runs against embedded PostgreSQL (`npm run test:integration`); no Docker is needed.

## 21.3 Git workflow

Use a simple branch strategy:
- `main` — production-ready.
- Feature branches for substantial changes.
- Pull request checks before merge where practical.

Before push:

```bash
git status
git diff --check
git diff --stat
git diff
```

Confirm the correct GitHub account and repository:

```bash
gh auth status
git remote -v
```

Then commit and push only after tests pass and the user has authorized the repository/remote operation. Never force-push or rewrite history unless explicitly authorized.

If GitHub CLI authentication is unavailable, provide commands for the user to run in their own terminal. Do not request a personal access token in chat.

---

# 22. SUPABASE PROJECT, MIGRATIONS, AND DATABASE OPERATIONS

## 22.1 Local and remote setup

Prerequisites:
- Node.js 20.9+.
- npm.
- Git.
- Supabase account.
- GitHub account.
- Vercel account.
- Supabase CLI via `npx supabase`.

Create a Supabase project and record:
- Project URL.
- Public anon/publishable key.
- Project reference.
- Database connection details through the Supabase dashboard/CLI as appropriate.

## 22.2 Migrations

All schema changes must be versioned in `supabase/migrations/`.

Migration rules:
- Ordered and immutable after deployment.
- One logical change per migration where practical.
- Include grants and RLS policies.
- Include indexes and constraints.
- Include triggers/functions/views.
- Include schema cache reload where needed.
- Never edit an already-applied production migration to change history.
- Use a new migration to correct prior behavior.
- Review destructive changes carefully and provide a rollback/recovery plan.

Typical commands:

```bash
npx supabase login
npx supabase init
npx supabase link --project-ref <project-ref>
npx supabase migration list --linked
npx supabase db push --linked --dry-run
npx supabase db push --linked
```

Review the migration list and dry run before applying. If migration history has drifted due to manual application, inspect it and use `supabase migration repair` only after understanding the remote state. Never blindly re-run SQL.

## 22.3 Seed data

Create development-only seed data:
- Suggested categories.
- Clearly fictional/sample questions.
- One complete 10-question sample quiz.
- Test fixtures for attempts/points if needed.

Never seed production with fake participants, fake leaderboard scores, fake verified current affairs, or a permanent administrator password. Keep production seed strategy separate from local development.

## 22.4 First administrator

Document a secure first-admin process:
1. Create a normal account through Supabase Auth.
2. Verify the account.
3. Identify its auth user ID in the Supabase dashboard/SQL editor.
4. Run a narrowly scoped SQL update or trusted provisioning script to assign `admin`.
5. Verify the profile/role.
6. Record the action in an audit log where supported.
7. Remove or secure any temporary provisioning path.

Do not expose an admin creation form to the public.

## 22.5 Edge Function

If bulk invitations are enabled:

```bash
npx supabase functions deploy bulk-invite-users
```

Set secrets through Supabase's supported secret management. The service-role key must remain in the Edge Function runtime and must never be copied to Vercel client variables or committed to Git.

## 22.6 Backup and recovery

Document:
- Supabase backup options available for the selected plan.
- How to export/restore schema and data.
- Migration recovery.
- How to restore a prior Vercel deployment.
- Incident steps for leaked credentials.
- How to rotate compromised secrets.
- How to reconcile points ledger with finalized attempts.

---

# 23. ENVIRONMENT VARIABLES AND SECRETS

Create `.env.example` with placeholders only. Use exact variable names required by the selected Supabase integration.

Likely variables:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Server-only. Add only if a trusted server operation genuinely needs it.
SUPABASE_SERVICE_ROLE_KEY=
```

If current Supabase conventions use a publishable key variable rather than an anon key, use the supported current name consistently and document it.

Rules:
- `NEXT_PUBLIC_*` values are public.
- Never put service-role credentials in `NEXT_PUBLIC_*`.
- Do not print secret values in logs.
- Do not include real values in `.env.example`.
- Validate required variables at startup/build as appropriate.
- Use separate local, preview, and production values.
- Keep Supabase Edge Function secrets in Supabase, not in browser or repository.
- Never ask the user to paste credentials into ChatGPT.

---

# 24. VERCEL DEPLOYMENT AND PRODUCTION VERIFICATION

## 24.1 Deployment flow

1. Confirm the GitHub repository and `main` branch.
2. Confirm CI passes.
3. Import the repository into Vercel.
4. Confirm Next.js framework detection and build settings.
5. Configure environment variables for Development, Preview, and Production as appropriate.
6. Configure the production domain.
7. Configure Supabase Auth Site URL and redirect allowlist.
8. Apply reviewed Supabase migrations.
9. Deploy.
10. Verify the production workflows.

## 24.2 Supabase Auth redirects

Configure:
- Local callback URL, e.g. `http://localhost:3000/auth/callback`.
- Vercel preview callback URL(s), with a safe allowlist strategy.
- Production callback URL, e.g. `https://<production-domain>/auth/callback`.

Do not use an unrestricted wildcard redirect. Verify password reset and invitation links as well.

## 24.3 Environment variables in Vercel

Set:
- Supabase project URL.
- Public Supabase anon/publishable key.
- Public app URL.
- Any genuinely required server-only secrets.

Never expose service-role key to the browser. Prefer not to use it in the Next.js runtime at all when RLS/RPC can safely handle the operation.

## 24.4 Production smoke tests

After deployment, verify using real test accounts:
- Landing page loads.
- Signup/login/logout.
- Password reset if configured.
- Protected route behavior.
- Admin route denial for learner.
- Daily quiz availability at IST boundaries.
- Attempt start.
- Answer saving.
- Refresh/resume.
- Timeout/manual finalization.
- Score and points.
- Review answer-key visibility.
- Daily/weekly/all-time leaderboards.
- History/calendar.
- Admin question authoring.
- Source verification.
- Quiz publication.
- CSV import.
- Invitation workflow if enabled.
- No secret leakage in browser bundles or logs.

A successful Vercel build is not proof of a working deployment. Verify the live workflows and record evidence in `PROJECT_STATUS.md`.

---

# 25. REQUIRED IMPLEMENTATION PHASES

Claude Code must execute these phases sequentially. Do not skip ahead to polish while core integrity is incomplete.

## Phase 0 — Repository audit and plan

Deliver:
- Repository audit.
- Architecture summary.
- Identified risks.
- Implementation plan.
- `PROJECT_STATUS.md`.

Acceptance:
- Existing work and Git state understood.
- No destructive changes made.
- Open questions and external blockers documented.

## Phase 1 — Foundation and design system

Build:
- Next.js 15 / React 19 / TypeScript project.
- Shared global CSS design system.
- Responsive app shell.
- Supabase browser/server clients.
- Environment validation.
- Error/loading/empty-state components.
- Lint/typecheck/test scripts.

Acceptance:
- Local app runs.
- Production build passes with safe placeholder values.
- Responsive shell works.
- No secrets committed.

## Phase 2 — Database, Auth, RLS, roles

Build:
- Initial SQL migrations.
- Profiles and protected roles.
- Auth flows.
- Session refresh.
- Protected routes.
- RLS and grants.
- Admin provisioning instructions.
- Database tests.

Acceptance:
- Learner can sign up/sign in/out.
- Profile is created.
- Learner cannot self-promote.
- Suspended user is blocked.
- Direct cross-user data access is denied.
- Admin checks are enforced in database operations.

## Phase 3 — Categories, question bank, verification

Build:
- Categories.
- Question authoring.
- Four-option validation.
- CSV import.
- Verification queue.
- Verification reset on edit.
- Audit events.

Acceptance:
- Admin can create and edit questions.
- Malformed imports are rejected with row-level errors.
- Only verified questions can enter official quizzes.
- Learners cannot read answer keys.

## Phase 4 — Quiz Studio and publishing

Build:
- Draft quiz creation.
- Question assignment/reordering.
- Preview.
- Validation.
- Scheduling/publication.
- Historical snapshot/version safeguards.

Acceptance:
- Exactly 10 verified questions required.
- One official quiz per IST date.
- Invalid publication is rejected by database.
- Published content is immutable for existing attempts.

## Phase 5 — Official attempt lifecycle

Build:
- Start/resume RPC.
- Server-authoritative deadline.
- Answer persistence.
- Manual submission.
- Timeout finalization.
- Idempotency and concurrency safeguards.
- Result review.

Acceptance:
- One attempt per user/quiz.
- Deadline capped at quiz close.
- Refresh does not reset time.
- Client clock manipulation has no effect.
- Score is database-calculated.
- Finalization and points are exactly once.
- Review appears only after finalization/reveal.

## Phase 6 — Points and leaderboards

Build:
- Points ledger.
- Daily leaderboard.
- Weekly leaderboard.
- All-Time leaderboard.
- Competition rank and tie behavior.
- Own-rank lookup.

Acceptance:
- Only finalized official attempts count.
- Weekly IST period is correct.
- Ties behave consistently.
- Private identifiers are never exposed.

## Phase 7 — Learner dashboard and history

Build:
- Dashboard metrics.
- Activity chart.
- Quiz calendar.
- History and review.
- Notifications.
- Search if included.
- Official streaks.

Acceptance:
- All metrics derive from real data.
- Empty states are accurate.
- User can only see their own private records.

## Phase 8 — Admin, analytics, institutions

Build:
- Admin overview.
- User management.
- Attempts/results.
- Analytics/reports.
- Audit log reader.
- Institution admin workflow if included.

Acceptance:
- All admin operations are protected and audited.
- Metrics are defined and database-derived.
- Institution rankings remain unavailable until learner linkage and 100-active-user eligibility are implemented.

## Phase 9 — Security and test hardening

Build:
- RLS test suite.
- Integration tests.
- E2E tests.
- Migration validation.
- Accessibility review.
- Dependency/security review.
- Error/logging review.

Acceptance:
- Critical tests pass.
- No answer-key leakage.
- No duplicate attempts/points under concurrency.
- No direct privilege escalation.
- Known limitations are documented.

## Phase 10 — GitHub, Supabase production, Vercel

Build/configure:
- GitHub repository.
- CI workflow.
- Supabase production project/migrations.
- Auth redirect configuration.
- Vercel deployment.
- Production smoke tests.
- Operations documentation.

Acceptance:
- Push verified.
- CI green.
- Migrations applied and verified.
- Vercel deployment Ready.
- Auth and core quiz workflow verified on production.
- No secrets in repository or browser.

## Phase 11 — Handover

Provide:
- Feature summary.
- Architecture and data model.
- Migration inventory.
- Setup instructions.
- Environment variable names (never values).
- Tests run and exact outcomes.
- GitHub repository/branch/commit status.
- Vercel deployment status and URL if verified.
- Supabase migration status.
- Known defects and limitations.
- Remaining external tasks.
- Final verified/unverified checklist.

---

# 26. PROJECT STATUS DOCUMENT

Maintain `PROJECT_STATUS.md` from the first implementation phase.

Use this structure:

```markdown
# DailyQuiz Project Status

## Current phase
## Repository audit
## Architecture decisions
## Completed
## In progress
## Not started
## Tests executed
| Test | Command | Result | Date | Notes |
## Database migrations
| Migration | Purpose | Local | Remote | Notes |
## Deployment
| Environment | Status | Verification |
## Security review
## Known issues and risks
## External setup required
## Next actions
## Verified definition-of-done checklist
```

Update it after each phase. Record actual command output summaries, not optimistic assumptions.

---

# 27. DEFINITION OF DONE

The platform is not complete until the relevant items below are verified.

## Learner experience
- [ ] Signup/login/logout work.
- [ ] Session and password recovery behavior work.
- [ ] Profile is created and protected.
- [ ] Correct quiz is selected using IST date.
- [ ] Quiz opens at 06:00 IST and closes at midnight next day.
- [ ] Published quiz contains exactly 10 valid questions.
- [ ] Five-minute timer is server-authoritative.
- [ ] Deadline is capped at quiz closing.
- [ ] Resume uses original deadline.
- [ ] Only one attempt can be consumed per user/quiz.
- [ ] Answers persist reliably.
- [ ] Manual and timeout finalization work.
- [ ] Results and review respect reveal policy.
- [ ] History/calendar/metrics show real data.

## Scoring and leaderboards
- [ ] Correct answer = 10 points.
- [ ] Wrong/unanswered = 0.
- [ ] Maximum = 100.
- [ ] Client cannot submit score/correctness/points.
- [ ] Points awarded exactly once.
- [ ] Daily board is correct.
- [ ] Weekly board uses Monday-to-Monday IST.
- [ ] All-Time totals are correct.
- [ ] Shared tie ranks are consistent.
- [ ] Own rank is available outside top 100.
- [ ] Practice attempts, when implemented, are isolated.

## Administration
- [ ] Admin routes and RPCs are protected.
- [ ] Categories can be managed.
- [ ] Questions can be created/edited/imported.
- [ ] Source verification works.
- [ ] Editing resets verification.
- [ ] Quiz publication validation works.
- [ ] Exactly 10 verified questions are required.
- [ ] Historical snapshots are preserved.
- [ ] User moderation is protected/audited.
- [ ] Analytics and exports use authorized real data.
- [ ] Audit logs are protected.

## Security and operations
- [ ] RLS enabled and tested on all exposed tables.
- [ ] Grants and policies reviewed together.
- [ ] Answer keys are not leaked prematurely.
- [ ] Users cannot change roles, scores, or others' data.
- [ ] Secrets are not committed or browser-exposed.
- [ ] Migrations are reproducible.
- [ ] CI passes.
- [ ] TypeScript, lint, unit tests, and build pass.
- [ ] Critical integration/E2E tests pass or have documented blockers.
- [ ] Responsive/accessibility checks performed.
- [ ] Supabase production setup documented.
- [ ] GitHub push verified.
- [ ] Vercel deployment verified.
- [ ] Production workflows smoke-tested.
- [ ] Privacy/terms/legal review status disclosed.
- [ ] Known limitations and remaining external actions documented.

A screen existing is not proof that its feature is complete. Verify the underlying workflow.

---

# 28. FUTURE ROADMAP — DO NOT LET THIS DELAY THE CORE

After the official daily quiz is secure and stable, consider:
- Unranked Learning Mode and Practice Test Mode.
- Practice category/subcategory/tag filters.
- Practice-specific attempts and analytics, fully isolated from official points/streaks/leaderboards.
- Kannada, Hindi, and additional languages.
- Randomized question and option order with persisted snapshots.
- Question reports and moderation.
- Question correction notices.
- Question CSV export and admin-only answer-key export.
- Category edit/archive.
- Quiz edit/preview/schedule/archive enhancements.
- User rank lookup outside top 100.
- Account/profile settings.
- Learner institution affiliation and institution leaderboards after eligibility rules.
- AI-assisted question drafting with mandatory human verification.
- Verified current-affairs source integrations.
- Notifications and reminders.
- Progressive Web App support.
- Advanced analytics.
- Achievements and social challenges.

Do not implement these prematurely or let them compromise the core product.

---

# 29. KNOWN ENGINEERING LESSONS — DO NOT REPEAT

1. **Grant plus policy:** Every exposed table needs the correct SQL grants and RLS policies. A policy without a grant, or a grant without a policy, can break access or create a security gap.
2. **Schema cache:** After adding functions/columns, reload the PostgREST schema cache when required with `NOTIFY pgrst, 'reload schema';`.
3. **Migration drift:** Manually applied migrations can desynchronize the remote migration ledger. Inspect `supabase migration list --linked`; repair deliberately rather than re-running migrations blindly.
4. **Query resilience:** Do not let an optional newly added column break an otherwise valid profile/dashboard query during staged rollout. Use deliberate migration sequencing and compatibility handling.
5. **Windows line endings:** Normalize repository files to LF. Use `.gitattributes` where appropriate and compare with `git diff --ignore-space-at-eol` if needed.
6. **Interactive CLI authentication:** `gh auth login` and `supabase login` may require an interactive terminal. Run them in the user's own terminal if non-interactive execution fails.
7. **Multiple GitHub accounts:** Confirm `gh auth status` and `git remote -v` before pushing.
8. **Stale local server:** Stop old Next.js processes after rebuilding if stale assets/CSS are served.
9. **Do not assume Docker/Python:** Check prerequisites before relying on them. Use supported Node/Supabase tooling.
10. **Never claim success without evidence:** A passing build is not proof of a working app or production deployment.
11. **Never expose service-role credentials:** Keep them out of browser bundles, `NEXT_PUBLIC_*`, Git, screenshots, and logs.
12. **Do not weaken security to fix a UI error:** Investigate grants, policies, function ownership, and auth context before broadening access.

---

# 30. COMMON COMMANDS

```bash
# Development
npm install
npm run dev

# Quality checks
npm test
npm run typecheck
npm run lint
npm run build

# Supabase
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase migration list --linked
npx supabase db push --linked --dry-run
npx supabase db push --linked

# Edge Function, only if implemented
npx supabase functions deploy bulk-invite-users

# GitHub
gh auth status
git status
git remote -v
gh run list
```

Use `npm ci` in CI and for reproducible installs when a lockfile exists. Do not run production migrations without reviewing the dry run and migration history.

---

# 31. FINAL CLAUDE CODE EXECUTION INSTRUCTION

Start now by auditing the current repository. Do not merely restate this document.

Your first response should report:
1. Repository state and Git branch/remote.
2. Existing framework/dependencies.
3. Existing Supabase setup and migrations.
4. Existing implemented features versus placeholders.
5. Security gaps.
6. Missing requirements.
7. A phased implementation plan and the first acceptance criteria.

Then begin Phase 1 and continue through the implementation phases without waiting for approval for ordinary reversible engineering decisions.

Ask the user only when a decision materially affects:
- Security or privacy.
- Data loss or irreversible migration.
- Scoring fairness or historical results.
- A paid service or unexpected recurring cost.
- Ownership of a GitHub repository or production project.
- A domain or production deployment action.
- An ambiguous product rule that cannot safely be resolved from this specification.

When an external action requires the user's authentication, provide the exact command or dashboard steps and pause only for that genuine blocker. Never ask the user to paste passwords, access tokens, or service-role keys into chat.

Do not stop after creating a plan. Implement the application, database, tests, documentation, and deployment preparation. Keep `PROJECT_STATUS.md` current. Run the quality gate after each meaningful phase. Fix failures rather than hiding them.

At every handover, clearly distinguish:
- Implemented.
- Locally tested.
- Integration tested.
- Security tested.
- Pushed to GitHub.
- Migrated to Supabase.
- Deployed to Vercel.
- Verified in production.
- Blocked or still pending.

**Final objective:** Deliver a secure, maintainable, responsive, India-focused Daily Quiz platform with exactly 10 questions per official daily quiz, a five-minute server-authoritative timer, +10/0 scoring, one attempt per user per quiz, fair Daily/Weekly/All-Time leaderboards, administrator-managed and verified content, protected answer keys, reproducible Supabase migrations, GitHub CI, and a verified Vercel deployment path.
