// Integration harness: boots a real embedded PostgreSQL, emulates the Supabase pieces the migrations rely on
// (auth schema, anon/authenticated/service_role roles, default privileges, auth.uid()), applies every migration
// in order, then lets tests act as a given user via SET ROLE + request.jwt.claims — the same mechanism PostgREST uses.

import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { readdirSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator noinherit login password 'x'; grant anon, authenticated, service_role to authenticator;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', 'anon') $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Emulate Supabase default privileges so grant leaks would show up here exactly as in production.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

export async function boot() {
  const dir = mkdtempSync(join(tmpdir(), "dq-pg-"));
  const port = 54300 + Math.floor(Math.random() * 600);
  const server = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "pw", port, persistent: true, onLog: () => {}, onError: () => {} });
  await server.initialise();
  await server.start();
  const conn = { host: "localhost", port, user: "postgres", password: "pw", database: "postgres" };
  const admin = new pg.Client(conn);
  await admin.connect();
  await admin.query(SUPABASE_STUB);
  try {
  const dir2 = join(root, "supabase", "migrations");
  for (const f of readdirSync(dir2).filter((x) => x.endsWith(".sql")).sort()) {
    try {
      await admin.query(readFileSync(join(dir2, f), "utf8"));
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${e.message}${e.position ? ` (position ${e.position})` : ""}`);
    }
  }
  } catch (e) { await admin.end().catch(() => {}); await server.stop().catch(() => {}); throw e; }
  // Controllable clock: replaces private.clock() ONLY in the test database.
  await admin.query(`create table public.__clock (ts timestamptz); insert into public.__clock values (null);
    revoke all on public.__clock from anon, authenticated;
    create or replace function private.clock() returns timestamptz language sql stable set search_path = ''
      as $$ select coalesce((select ts from public.__clock limit 1), pg_catalog.now()) $$;`);

  const ctx = {
    admin,
    conn,
    async stop() {
      await admin.end();
      await server.stop();
      try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows may hold the dir briefly; temp dir is disposable */ }
    },
    /** Pin the database clock (ISO string with offset) or release it with null. */
    async setClock(iso) {
      await admin.query("update public.__clock set ts = $1", [iso]);
    },
    async createUser(name, { role = "learner", status = "active", email } = {}) {
      const id = randomUUID();
      await admin.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
        id, email ?? `${name.toLowerCase()}@example.test`, JSON.stringify({ display_name: name }),
      ]);
      if (role !== "learner") await admin.query("update public.profiles set role = $2 where user_id = $1", [id, role]);
      if (status !== "active") await admin.query("update public.profiles set account_status = $2 where user_id = $1", [id, status]);
      return id;
    },
    /** Run fn(client) as an authenticated user (like PostgREST: SET ROLE + jwt claims), in its own connection. */
    async as(userId, fn, roleArg) {
      const role = roleArg ?? (userId ? "authenticated" : "anon");
      const c = new pg.Client(conn);
      await c.connect();
      try {
        await c.query(`set role ${role}`);
        await c.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(userId ? { sub: userId, role } : { role })]);
        return await fn(c);
      } finally {
        await c.end();
      }
    },
    /** rpc(userId, 'fn_name', args...) -> returns the first column of the single row, or throws with the DQ_* code. */
    async rpc(userId, name, ...args) {
      return this.as(userId, async (c) => {
        const ph = args.map((_, i) => `$${i + 1}`).join(", ");
        try {
          const r = await c.query(`select public.${name}(${ph}) as v`, args);
          return r.rows[0].v;
        } catch (e) {
          const err = new Error(e.message);
          err.code = e.code;
          err.dq = /^DQ_[A-Z_]+/.exec(e.message)?.[0] ?? null;
          throw err;
        }
      });
    },
  };
  return ctx;
}

/** Assert a promise rejects with a given DQ_* code or SQL error fragment. */
export async function rejects(promise, expected) {
  try {
    await promise;
  } catch (e) {
    const hay = `${e.dq ?? ""} ${e.message}`;
    if (!hay.includes(expected)) throw new Error(`Expected error containing "${expected}", got: ${e.message}`);
    return e;
  }
  throw new Error(`Expected rejection containing "${expected}", but the call succeeded`);
}

/** Seed helper: an admin creates + verifies N questions and builds a draft quiz for a date. */
export async function buildQuiz(ctx, adminId, quizDate, { questions = 10, title } = {}) {
  const cat = (await ctx.admin.query("select id from public.categories where slug = 'general-knowledge'")).rows[0].id;
  const ids = [];
  for (let i = 0; i < questions; i++) {
    const qid = await ctx.rpc(adminId, "admin_save_question", null, JSON.stringify({
      category_id: cat, prompt: `Sample question ${quizDate}-${i}?`, options: ["A", "B", "C", "D"], correct_index: i % 4,
      explanation: `Because sample ${i}.`, difficulty: "easy", source_reference: "https://example.org/sample",
    }));
    await ctx.rpc(adminId, "admin_set_question_status", qid, "submit");
    await ctx.rpc(adminId, "verify_question", qid, "approve", null);
    ids.push(qid);
  }
  const quizId = await ctx.rpc(adminId, "admin_save_quiz", null, title ?? `Quiz ${quizDate}`, null, quizDate);
  await ctx.rpc(adminId, "admin_set_quiz_questions", quizId, ids);
  return { quizId, questionIds: ids };
}

/** Learner answers helper: returns map of question order -> quiz_question id for an attempt. */
export async function attemptQuestions(ctx, userId, attemptId) {
  const content = await ctx.rpc(userId, "get_attempt_content", attemptId);
  return content.questions;
}

export const istIso = (date, hh, mm = 0, ss = 0) =>
  `${date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}+05:30`;
export const plusSeconds = (iso, s) => new Date(new Date(iso).getTime() + s * 1000).toISOString();

/**
 * Play one official attempt: start at `startIso`, answer the first `nCorrect` questions correctly
 * (key for display_order k is (k-1)%4 in buildQuiz fixtures), finalize `secs` later. Returns the finalized attempt.
 */
export async function play(ctx, userId, startIso, nCorrect, secs = 60) {
  await ctx.setClock(startIso);
  const a = await ctx.rpc(userId, "start_daily_attempt");
  const qs = await attemptQuestions(ctx, userId, a.attempt_id);
  for (let i = 0; i < nCorrect; i++) await ctx.rpc(userId, "save_attempt_answer", a.attempt_id, qs[i].id, i % 4);
  await ctx.setClock(plusSeconds(startIso, secs));
  return ctx.rpc(userId, "finalize_attempt", a.attempt_id);
}
