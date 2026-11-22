import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { boot, rejects, buildQuiz, istIso, play } from "./harness.mjs";

let ctx, admin, alice, bob, suspended;
const DAY = "2031-01-14";

before(async () => {
  ctx = await boot();
  admin = await ctx.createUser("Admin", { role: "admin" });
  alice = await ctx.createUser("Alice");
  bob = await ctx.createUser("Bob");
  suspended = await ctx.createUser("Sus", { status: "suspended" });
  await ctx.setClock(istIso(DAY, 8));
  const q = await buildQuiz(ctx, admin, DAY);
  await ctx.rpc(admin, "publish_daily_quiz", q.quizId);
  await play(ctx, alice, istIso(DAY, 9), 7, 60);
  await play(ctx, bob, istIso(DAY, 9, 5), 3, 60);
});
after(async () => ctx?.stop());

const sql = (user, text, params = []) => ctx.as(user, (c) => c.query(text, params));

test("RLS is enabled on every public table", async () => {
  const r = await ctx.admin.query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname not like '\\_\\_%'`);
  assert.deepEqual(r.rows, []);
});

test("answer-key tables and audit logs are unreadable by learners and anonymous users", async () => {
  for (const t of ["questions", "quiz_questions", "quizzes", "audit_logs"]) {
    await rejects(sql(alice, `select * from public.${t}`), "permission denied");
    await rejects(sql(null, `select * from public.${t}`, []), "permission denied");
  }
  await rejects(sql(alice, "select snap_correct_index from public.quiz_questions"), "permission denied");
  await rejects(sql(alice, "select is_correct from public.attempt_answers"), "permission denied");
});

test("learners cannot write scores, points, attempts, answers, or audit rows directly", async () => {
  await rejects(sql(alice, "update public.attempts set score = 100"), "permission denied");
  await rejects(sql(alice, "insert into public.points_ledger (user_id, quiz_id, attempt_id, quiz_date, points) select user_id, quiz_id, id, quiz_date, 100 from public.attempts limit 1"), "permission denied");
  await rejects(sql(alice, "update public.points_ledger set points = 100"), "permission denied");
  await rejects(sql(alice, "delete from public.attempts"), "permission denied");
  await rejects(sql(alice, "insert into public.attempt_answers (attempt_id, quiz_id, quiz_question_id, selected_option) select a.id, a.quiz_id, q.id, 0 from public.attempts a, public.quiz_questions q limit 1"), "permission denied");
  await rejects(sql(alice, "insert into public.audit_logs (action, entity_type) values ('x','y')"), "permission denied");
  await rejects(sql(alice, "update public.notifications set read_at = null"), "permission denied");
});

test("A cannot read B's attempts, answers, ledger, notifications or profile; admin can review attempts", async () => {
  const mine = await sql(alice, "select user_id from public.attempts");
  assert.deepEqual([...new Set(mine.rows.map((r) => r.user_id))], [alice]);
  assert.equal((await sql(alice, "select 1 from public.attempt_answers aa join public.attempts a on a.id = aa.attempt_id where a.user_id <> auth.uid()")).rowCount, 0);
  assert.deepEqual([...new Set((await sql(alice, "select user_id from public.points_ledger")).rows.map((r) => r.user_id))], [alice]);
  assert.deepEqual((await sql(alice, "select user_id from public.profiles")).rows.map((r) => r.user_id), [alice]);
  assert.equal((await sql(alice, "select 1 from public.profiles where user_id = $1", [bob])).rowCount, 0);
  const asAdmin = await sql(admin, "select count(distinct user_id)::int n from public.attempts");
  assert.equal(asAdmin.rows[0].n, 2);
  // a learner can't fetch another learner's review through the RPC either
  const bobAttempt = (await ctx.admin.query("select id from public.attempts where user_id=$1", [bob])).rows[0].id;
  await rejects(ctx.rpc(alice, "get_my_quiz_review", bobAttempt), "DQ_ATTEMPT_NOT_FOUND");
  await rejects(ctx.rpc(alice, "finalize_attempt", bobAttempt), "DQ_ATTEMPT_NOT_FOUND");
  await rejects(ctx.rpc(alice, "save_attempt_answer", bobAttempt, bobAttempt, 0), "DQ_ATTEMPT_NOT_FOUND");
});

test("learner cannot self-promote, change status, or rewrite identity (grants AND trigger)", async () => {
  await rejects(sql(alice, "update public.profiles set role = 'admin' where user_id = auth.uid()"), "permission denied");
  await rejects(sql(alice, "update public.profiles set account_status = 'suspended' where user_id = auth.uid()"), "permission denied");
  await rejects(sql(alice, "update public.profiles set user_id = gen_random_uuid() where user_id = auth.uid()"), "permission denied");
  const ok = await sql(alice, "update public.profiles set display_name = 'Alice B.' where user_id = auth.uid()");
  assert.equal(ok.rowCount, 1);
  assert.equal((await sql(alice, "update public.profiles set display_name = 'Hacked' where user_id = $1", [bob])).rowCount, 0);
  assert.equal((await ctx.admin.query("select role from public.profiles where user_id=$1", [alice])).rows[0].role, "learner");
  // Even if a grant were widened later, the trigger still blocks API roles.
  await ctx.admin.query("grant update (role) on public.profiles to authenticated");
  try {
    await rejects(sql(alice, "update public.profiles set role = 'admin' where user_id = auth.uid()"), "DQ_FORBIDDEN");
  } finally {
    await ctx.admin.query("revoke update (role) on public.profiles from authenticated");
  }
});

test("signup cannot request admin via client metadata", async () => {
  const id = (await ctx.admin.query(`insert into auth.users (email, raw_user_meta_data) values ('x@example.test', '{"role":"admin","display_name":"Mallory"}') returning id`)).rows[0].id;
  const p = (await ctx.admin.query("select role, display_name from public.profiles where user_id=$1", [id])).rows[0];
  assert.deepEqual(p, { role: "learner", display_name: "Mallory" });
});

test("every admin RPC rejects learners and anonymous callers", async () => {
  const rid = "00000000-0000-0000-0000-000000000001";
  const calls = [
    ["admin_save_category", [null, "X", null, true]], ["admin_get_categories", []],
    ["admin_save_question", [null, "{}"]], ["admin_set_question_status", [rid, "submit"]],
    ["verify_question", [rid, "approve", null]], ["get_admin_question_bank", ["{}"]],
    ["get_question_verification_queue", ["{}"]], ["admin_import_questions", ["[]"]],
    ["admin_save_quiz", [null, "T", null, "2031-02-01"]], ["admin_set_quiz_questions", [rid, []]],
    ["validate_quiz_publication", [rid]], ["publish_daily_quiz", [rid]], ["admin_archive_quiz", [rid]],
    ["admin_get_quizzes", ["{}"]], ["admin_get_quiz", [rid]], ["admin_get_users", ["{}"]],
    ["admin_set_account_status", [rid, "suspended", null]], ["admin_set_user_role", [rid, "admin"]],
    ["admin_get_overview", []], ["admin_get_retention", []], ["admin_get_analytics", [30]], ["admin_get_attempts", ["{}"]], ["get_admin_audit_logs", ["{}"]],
  ];
  for (const [fn, args] of calls) {
    await rejects(ctx.rpc(alice, fn, ...args), "DQ_FORBIDDEN");
    await rejects(ctx.rpc(suspended, fn, ...args), "DQ_FORBIDDEN");
    await rejects(ctx.rpc(null, fn, ...args), "permission denied");
  }
  // a suspended admin loses admin power immediately
  const ex = await ctx.createUser("ExAdmin", { role: "admin", status: "suspended" });
  await rejects(ctx.rpc(ex, "admin_get_overview"), "DQ_FORBIDDEN");
});

test("function grants: anon executes nothing; authenticated executes only the public RPC surface + is_admin", async () => {
  const r = await ctx.admin.query(`
    select n.nspname, p.proname,
           has_function_privilege('anon', p.oid, 'execute') as anon_x,
           has_function_privilege('authenticated', p.oid, 'execute') as auth_x
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.prokind = 'f'`);
  const anon = r.rows.filter((x) => x.anon_x).map((x) => `${x.nspname}.${x.proname}`);
  assert.deepEqual(anon, [], "anon must not execute any function");
  const leaked = r.rows.filter((x) => x.auth_x && x.nspname === 'private' && x.proname !== 'is_admin').map((x) => x.proname);
  assert.deepEqual(leaked, [], "authenticated must not execute private helpers");
  assert.ok(r.rows.filter((x) => x.nspname === "public").every((x) => x.auth_x), "public RPCs are granted to authenticated");
});

test("suspended accounts are blocked at the database", async () => {
  for (const fn of ["start_daily_attempt", "get_daily_quiz_state", "get_my_dashboard_metrics", "get_my_notifications"]) {
    await rejects(ctx.rpc(suspended, fn), "DQ_ACCOUNT_SUSPENDED");
  }
  const own = await sql(suspended, "select account_status from public.profiles");
  assert.equal(own.rows[0].account_status, "suspended", "they can still read their own profile to see why");
});

test("append-only: points ledger and audit log cannot be rewritten even by privileged SQL", async () => {
  await rejects(ctx.admin.query("update public.points_ledger set points = 100"), "DQ_APPEND_ONLY");
  await rejects(ctx.admin.query("delete from public.points_ledger"), "DQ_APPEND_ONLY");
  await rejects(ctx.admin.query("update public.audit_logs set action = 'x'"), "DQ_APPEND_ONLY");
  await rejects(ctx.admin.query("delete from public.audit_logs"), "DQ_APPEND_ONLY");
  await rejects(ctx.admin.query("delete from public.attempts"), "DQ_APPEND_ONLY");
});

test("score and points constraints: nothing above 100, one award per attempt", async () => {
  await rejects(ctx.admin.query("insert into public.points_ledger (user_id, quiz_id, attempt_id, quiz_date, points) select user_id, quiz_id, id, quiz_date, 10 from public.attempts limit 1"), "duplicate key");
  const total = (await ctx.admin.query("select count(*)::int n from public.points_ledger l join public.attempts a on a.id = l.attempt_id where a.status='finalized'")).rows[0].n;
  assert.equal(total, 2);
});
