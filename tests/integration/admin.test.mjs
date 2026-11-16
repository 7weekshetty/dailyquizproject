import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { boot, rejects, buildQuiz, istIso, play } from "./harness.mjs";

let ctx, admin, alice;
let cat;

before(async () => {
  ctx = await boot();
  admin = await ctx.createUser("Admin", { role: "admin" });
  alice = await ctx.createUser("Alice");
  await ctx.setClock(istIso("2031-03-01", 9));
  cat = (await ctx.admin.query("select id from public.categories where slug='sports'")).rows[0].id;
});
after(async () => ctx?.stop());

const goodQ = (over = {}) => ({
  category_id: cat, prompt: "Which sport uses a shuttlecock?", options: ["Badminton", "Squash", "Tennis", "Golf"],
  correct_index: 0, explanation: "Badminton is played with a shuttlecock.", difficulty: "easy",
  source_reference: "https://example.org/badminton", ...over,
});
const save = (id, q) => ctx.rpc(admin, "admin_save_question", id, JSON.stringify(q));

test("categories: seeded taxonomy, admin can add one, learners read active only", async () => {
  const seeded = (await ctx.admin.query("select count(*)::int n from public.categories")).rows[0].n;
  assert.equal(seeded, 20);
  const id = await ctx.rpc(admin, "admin_save_category", null, "Regional Languages", "Test", true);
  await rejects(ctx.rpc(admin, "admin_save_category", null, "Regional Languages", null, true), "DQ_DUPLICATE");
  await ctx.rpc(admin, "admin_save_category", id, "Regional Languages", "Test", false);
  const visible = (await ctx.as(alice, (c) => c.query("select name from public.categories where name='Regional Languages'"))).rowCount;
  assert.equal(visible, 0, "inactive categories are hidden from learners");
});

test("question validation: four distinct non-empty options, one valid correct index, https source", async () => {
  await rejects(save(null, goodQ({ options: ["A", "B", "C"] })), "DQ_INVALID_INPUT");
  await rejects(save(null, goodQ({ options: ["A", "B", "C", "c"] })), "DQ_INVALID_INPUT");
  await rejects(save(null, goodQ({ options: ["A", "B", "C", " "] })), "DQ_INVALID_INPUT");
  await rejects(save(null, goodQ({ correct_index: 4 })), "DQ_INVALID_INPUT");
  await rejects(save(null, goodQ({ source_reference: "http://insecure.example" })), "DQ_INVALID_INPUT");
  await rejects(save(null, goodQ({ explanation: "  " })), "DQ_INVALID_INPUT");
  await rejects(save(null, goodQ({ difficulty: "extreme" })), "DQ_INVALID_INPUT");
  const id = await save(null, goodQ());
  assert.ok(id);
});

test("verification workflow: only pending questions can be verified; edit of a verified question resets it and is audited", async () => {
  const id = await save(null, goodQ({ prompt: "Workflow question?" }));
  await rejects(ctx.rpc(admin, "verify_question", id, "approve", null), "DQ_INVALID_TRANSITION");
  await ctx.rpc(admin, "admin_set_question_status", id, "submit");
  await ctx.rpc(admin, "verify_question", id, "approve", "checked");
  let row = (await ctx.admin.query("select verification_status, verified_by, verified_at is not null v, version from public.questions where id=$1", [id])).rows[0];
  assert.deepEqual([row.verification_status, row.verified_by, row.v, row.version], ["verified", admin, true, 1]);

  await save(id, goodQ({ prompt: "Workflow question (edited)?", correct_index: 1 }));
  row = (await ctx.admin.query("select verification_status, verified_by, verified_at, version from public.questions where id=$1", [id])).rows[0];
  assert.deepEqual([row.verification_status, row.verified_by, row.verified_at, row.version], ["draft", null, null, 2]);
  const audit = (await ctx.admin.query("select action from public.audit_logs where entity_id=$1 order by id", [id])).rows.map((r) => r.action);
  assert.ok(audit.includes("question.correct_answer_changed"));
  assert.ok(audit.includes("question.verify.approve"));

  // Direct SQL cannot jump a draft straight to verified.
  await rejects(ctx.admin.query("update public.questions set verification_status='verified', verified_at=now(), verified_by=$2 where id=$1", [id, admin]), "DQ_INVALID_TRANSITION");
});

test("a verified question without a source cannot be approved", async () => {
  const id = await save(null, goodQ({ prompt: "No source?", source_reference: "" }));
  await ctx.rpc(admin, "admin_set_question_status", id, "submit");
  await rejects(ctx.rpc(admin, "verify_question", id, "approve", null), "DQ_SOURCE_REQUIRED");
});

test("CSV import is all-or-nothing with row-level errors", async () => {
  const before = (await ctx.admin.query("select count(*)::int n from public.questions")).rows[0].n;
  const row = (over = {}) => ({ category: "Sports", question: "Q?", options: ["a", "b", "c", "d"], correct_index: 1, explanation: "E", source_url: "https://x.org", difficulty: "easy", ...over });
  const bad = await ctx.rpc(admin, "admin_import_questions", JSON.stringify([row(), row({ category: "Nope" }), row({ options: ["a", "a", "c", "d"] }), row({ difficulty: "x" })]));
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.errors.map((e) => [e.row, e.field]), [[3, "category"], [4, "options"], [5, "difficulty"]]);
  assert.equal((await ctx.admin.query("select count(*)::int n from public.questions")).rows[0].n, before, "nothing partially imported");
  const good = await ctx.rpc(admin, "admin_import_questions", JSON.stringify([row(), row({ question: "Q2?", correct_index: 3 })]));
  assert.deepEqual([good.ok, good.inserted], [true, 2]);
  const st = (await ctx.admin.query("select distinct verification_status from public.questions where prompt in ('Q?','Q2?')")).rows;
  assert.deepEqual(st, [{ verification_status: "draft" }], "imports are always unverified drafts");
  await rejects(ctx.rpc(admin, "admin_import_questions", JSON.stringify(Array.from({ length: 251 }, () => row()))), "DQ_TOO_MANY_ROWS");
});

test("quiz authoring: unverified and duplicate questions rejected; reorder; locked after publication; snapshot is immutable history", async () => {
  const draftQ = await save(null, goodQ({ prompt: "Unverified one?" }));
  const { quizId, questionIds } = await buildQuiz(ctx, admin, "2031-03-05");
  await rejects(ctx.rpc(admin, "admin_set_quiz_questions", quizId, [draftQ]), "DQ_QUESTION_NOT_VERIFIED");
  await rejects(ctx.rpc(admin, "admin_set_quiz_questions", quizId, [questionIds[0], questionIds[0]]), "DQ_DUPLICATE_QUESTION");
  const reversed = [...questionIds].reverse();
  await ctx.rpc(admin, "admin_set_quiz_questions", quizId, reversed);
  const pre = await ctx.rpc(admin, "admin_get_quiz", quizId);
  assert.deepEqual(pre.questions.map((q) => q.question_id), reversed);
  assert.equal(pre.quiz.status, "draft");

  const pub = await ctx.rpc(admin, "publish_daily_quiz", quizId);
  assert.equal(pub.status, "scheduled", "future-dated quiz is scheduled but opens by timestamp without any job");
  await rejects(ctx.rpc(admin, "admin_set_quiz_questions", quizId, questionIds), "DQ_QUIZ_LOCKED");
  await rejects(ctx.rpc(admin, "admin_save_quiz", quizId, "Renamed", null, "2031-03-06"), "DQ_QUIZ_LOCKED");
  await rejects(ctx.admin.query("update public.quiz_questions set display_order = 1 where quiz_id=$1 and display_order = 2", [quizId]), "DQ_QUIZ_LOCKED");

  // Editing the question bank afterwards does not rewrite the published snapshot.
  const first = reversed[0];
  await save(first, goodQ({ prompt: "CHANGED AFTER PUBLICATION?", correct_index: 3 }));
  const post = await ctx.rpc(admin, "admin_get_quiz", quizId);
  assert.notEqual(post.questions[0].prompt, "CHANGED AFTER PUBLICATION?");
  assert.equal(post.questions[0].frozen, true);
  assert.equal(post.questions[0].correct_index, pre.questions[0].correct_index);
});

test("a quiz in the past cannot be published; archiving frees the date but keeps history", async () => {
  const { quizId } = await buildQuiz(ctx, admin, "2030-01-01");
  const v = await ctx.rpc(admin, "validate_quiz_publication", quizId);
  assert.match(v.errors.join(" "), /already closed/);

  const live = await buildQuiz(ctx, admin, "2031-03-09");
  await ctx.rpc(admin, "publish_daily_quiz", live.quizId);
  await ctx.rpc(admin, "admin_archive_quiz", live.quizId);
  await rejects(ctx.rpc(admin, "admin_archive_quiz", live.quizId), "DQ_INVALID_TRANSITION");
  const again = await buildQuiz(ctx, admin, "2031-03-09", { title: "Replacement" });
  assert.equal((await ctx.rpc(admin, "publish_daily_quiz", again.quizId)).status, "scheduled");
  await rejects(ctx.admin.query("update public.quizzes set status='draft' where id=$1", [live.quizId]), "DQ_INVALID_TRANSITION");
});

test("user administration: suspend/reactivate/role are audited; last active admin is protected", async () => {
  await rejects(ctx.rpc(admin, "admin_set_user_role", admin, "learner"), "DQ_LAST_ADMIN");
  await rejects(ctx.rpc(admin, "admin_set_account_status", admin, "suspended", null), "DQ_LAST_ADMIN");
  await ctx.rpc(admin, "admin_set_user_role", alice, "admin");
  assert.equal(await ctx.rpc(alice, "admin_set_user_role", admin, "learner"), "learner", "a second admin makes demotion legal");
  await rejects(ctx.rpc(alice, "admin_set_user_role", alice, "learner"), "DQ_LAST_ADMIN");
  await ctx.rpc(alice, "admin_set_user_role", admin, "admin");
  await ctx.rpc(alice, "admin_set_user_role", alice, "learner");
  const log = (await ctx.admin.query("select action from public.audit_logs where action like 'user.%' order by id")).rows.map((r) => r.action);
  assert.deepEqual(log, ["user.role_change", "user.role_change", "user.role_change", "user.role_change"]);
  const users = await ctx.rpc(admin, "admin_get_users", JSON.stringify({ q: "ali" }));
  assert.equal(users.total, 1);
  assert.ok(!JSON.stringify(users).includes("@example.test"), "no email in admin user list");
});

test("admin metrics are database-derived and honest on empty data", async () => {
  const o = await ctx.rpc(admin, "admin_get_overview");
  assert.equal(o.attempts_started, 0);
  assert.equal(o.average_score, null);
  assert.equal(o.registered_users, 2);
  assert.ok(o.live_quizzes >= 2);
  const an = await ctx.rpc(admin, "admin_get_analytics", 7);
  assert.equal(an.participation.length, 7);
  assert.equal(an.median_score, null);

  // add real data and re-check
  const day = "2031-03-01";
  const q = await buildQuiz(ctx, admin, day);
  await ctx.setClock(istIso(day, 7));
  await ctx.rpc(admin, "publish_daily_quiz", q.quizId);
  await play(ctx, alice, istIso(day, 9), 6, 60);
  const o2 = await ctx.rpc(admin, "admin_get_overview");
  assert.deepEqual([o2.attempts_started, o2.attempts_finalized, o2.attempts_timed_out], [1, 1, 0]);
  assert.equal(Number(o2.average_score), 60);
  const an2 = await ctx.rpc(admin, "admin_get_analytics", 30);
  assert.equal(an2.question_performance.filter((q) => q.quiz_date === day).length, 10);
  assert.equal(an2.score_distribution.find((s) => s.score === 60).count, 1);
  const attempts = await ctx.rpc(admin, "admin_get_attempts", "{}");
  assert.equal(attempts.total, 1);
  const logs = await ctx.rpc(admin, "get_admin_audit_logs", JSON.stringify({ action: "quiz." }));
  assert.ok(logs.total >= 3);
  assert.ok(logs.rows.every((r) => r.action.startsWith("quiz.")));
});

test("dev seed.sql applies cleanly, is idempotent, and inserts only unverified drafts", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../../supabase/seed.sql", import.meta.url), "utf8");
  await ctx.admin.query(sql);
  await ctx.admin.query(sql);
  const r = (await ctx.admin.query("select count(*)::int n, count(*) filter (where verification_status<>'draft')::int nd from public.questions where prompt like '[SAMPLE]%'")).rows[0];
  assert.deepEqual(r, { n: 10, nd: 0 });
});
