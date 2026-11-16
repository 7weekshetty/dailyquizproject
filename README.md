# DailyQuiz by fundabuoy

Daily 10-question, 5-minute, server-timed quiz platform (Next.js 15 + Supabase + Vercel). Authoritative spec: `DAILYQUIZ_CLAUDE_CODE_COMPLETE_BUILD_SPEC.md`. Current state: `PROJECT_STATUS.md`.

```bash
npm install
cp .env.example .env.local   # fill NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY (public values only)
npm run dev
```

Quality gate: `npm test && npm run typecheck && npm run lint && npm run build`.
Database tests (real embedded PostgreSQL, no Docker): `npm run test:integration`.

Docs: `docs/architecture.md`, `docs/deployment.md`, `docs/security.md`. Migrations: `supabase/migrations/`.
