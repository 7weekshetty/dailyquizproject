# DailyQuiz by fundabuoy

Daily 10-question, 5-minute, server-timed quiz platform (Next.js 15 + Supabase + Vercel). Authoritative spec: `DAILYQUIZ_CLAUDE_CODE_COMPLETE_BUILD_SPEC.md`. Current state: `PROJECT_STATUS.md`.

```bash
npm install
cp .env.example .env.local   # fill NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY (public values only)
npm run dev
```

## Offline demo mode (local only)
To explore every screen without a Supabase project, add `NEXT_PUBLIC_DEMO_OFFLINE=true` to `.env.local` and restart `npm run dev`. The login page then shows two one-click accounts (Administrator and Student) backed by in-memory sample data (`src/lib/demo/`). Changes reset when the server restarts. **Never enable this in a deployed environment**: the demo session cookie is unsigned. Optional real demo accounts for a non-production Supabase project: `supabase/demo_accounts.sql`.

## Design system
Poppins (display) and Inter (body). Two colour modes with a toggle: **light** (default) follows the fundabuoy brand system (blue-to-midnight gradient, white body text, yellow highlights); **dark** keeps the graphite background with light-blue emphasis. Tokens, fonts and contrast rules are in `docs/design-system.md`.

Quality gate: `npm test && npm run typecheck && npm run lint && npm run build`.
Database tests (real embedded PostgreSQL, no Docker): `npm run test:integration`.

Docs: `docs/architecture.md`, `docs/deployment.md`, `docs/security.md`. Migrations: `supabase/migrations/`.
