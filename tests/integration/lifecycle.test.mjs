import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { boot, rejects, buildQuiz, attemptQuestions } from "./harness.mjs";

let ctx;
let admin, alice, bob, carol;
const DAY = "2030-03-12"; // far-future date so the pinned clock fully controls availability

// IST helpers: DAY at hh:mm:ss IST, as an ISO timestamp with offset
const at = (date, hh, mm = 0, ss = 0) =>
  `${date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}+05:30`;

before(async () => {
  ctx = await boot();
  admin = await ctx.createUser("Admin", { role: "admin" });
  alice = await ctx.createUser("Alice");
  bob = await ctx.createUser("Bob");
  carol = await ctx.createUser("Carol");
});
after(async () => ctx?.stop());

let quiz;
test("publication: requires exactly 10 verified questions, enforced by the database", async () => {
  const short = await buildQuiz(ctx, admin, "2030-03-20", { questions: 9 });
  const v = await ctx.rpc(admin, "validate_quiz_publication", short.quizId);
  assert.equal(v.ok, false);
  assert.match(v.errors.join(" "), /Exactly 10/);
  await rejects(ctx.rpc(admin, "publish_daily_quiz", short.quizId), "DQ_PUBLICATION_INVALID");
  // Bypass the RPC: even a direct status update by a privileged session is rejected by the trigger.
  await rejects(ctx.admin.query("update public.quizzes set status='published' where id=$1", [short.quizId]), "DQ_PUBLICATION_INVALID");

  await ctx.setClock(at(DAY, 7));
  quiz = await buildQuiz(ctx, admin, DAY);
  const ok = await ctx.rpc(admin, "validate_quiz_publication", quiz.quizId);
  assert.deepEqual(ok, { ok: true, errors: [] });
  const pub = await ctx.rpc(admin, "publish_daily_quiz", quiz.quizId);
  assert.equal(pub.status, "published");
  const row = (await ctx.admin.query("select starts_at, ends_at from public.quizzes where id=$1", [quiz.quizId])).rows[0];
  assert.equal(row.starts_at.toISOString(), "2030-03-12T00:30:00.000Z"); // 06:00 IST
  assert.equal(row.ends_at.toISOString(), "2030-03-12T18:30:00.000Z"); // 00:00 IST next day
});

test("one live quiz per IST date", async () => {
  const dup = await buildQuiz(ctx, admin, DAY);
  await rejects(ctx.rpc(admin, "publish_daily_quiz", dup.quizId), "DQ_PUBLICATION_INVALID");
});

test("availability: closed before 06:00 IST, open at 06:00, open at 23:59:59, closed at midnight", async () => {
  await ctx.setClock(at(DAY, 5, 59, 59));
  await rejects(ctx.rpc(alice, "start_daily_attempt"), "DQ_QUIZ_NOT_OPEN");
  assert.equal((await ctx.rpc(alice, "get_daily_quiz_state")).availability, "upcoming");
  await ctx.setClock(at(DAY, 6, 0, 0));
  assert.equal((await ctx.rpc(alice, "get_daily_quiz_state")).availability, "open");
  await ctx.setClock(at("2030-03-13", 0, 0, 0));
  await rejects(ctx.rpc(alice, "start_daily_attempt"), "DQ_QUIZ_NOT_OPEN");
});

test("start: 300s deadline, resume keeps the original deadline, one attempt per user, concurrent starts collapse", async () => {
  await ctx.setClock(at(DAY, 10, 0, 0));
  const results = await Promise.all(Array.from({ length: 6 }, () => ctx.rpc(alice, "start_daily_attempt")));
  assert.equal(new Set(results.map((r) => r.attempt_id)).size, 1, "concurrent starts must yield one attempt");
  const a = results[0];
  assert.equal(new Date(a.deadline_at) - new Date(a.started_at), 300_000);
  assert.equal((await ctx.admin.query("select count(*)::int n from public.attempts where user_id=$1", [alice])).rows[0].n, 1);

  await ctx.setClock(at(DAY, 10, 2, 0)); // 2 minutes later: "refresh" / new device
  const again = await ctx.rpc(alice, "start_daily_attempt");
  assert.equal(again.attempt_id, a.attempt_id);
  assert.equal(again.deadline_at, a.deadline_at, "resume must not reset the deadline");
});

test("late start is capped at midnight, not start+5min", async () => {
  await ctx.setClock(at(DAY, 23, 58, 0));
  const b = await ctx.rpc(bob, "start_daily_attempt");
  assert.equal(new Date(b.deadline_at).toISOString(), "2030-03-12T18:30:00.000Z");
});

test("answer content never contains the answer key; answers persist and can be changed", async () => {
  await ctx.setClock(at(DAY, 10, 0, 30));
  const st = await ctx.rpc(alice, "get_daily_quiz_state");
  const content = await ctx.rpc(alice, "get_attempt_content", st.attempt.attempt_id);
  assert.equal(content.questions.length, 10);
  assert.ok(!JSON.stringify(content).includes("correct_index"));
  assert.ok(!JSON.stringify(content).includes("explanation"));
  const [q1, q2, q3] = content.questions;
  assert.equal((await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, q1.id, 0)).saved, true);
  await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, q1.id, 1); // change mind
  await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, q2.id, 1);
  await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, q3.id, 3);
  await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, q3.id, null); // clear
  const after = await ctx.rpc(alice, "get_attempt_content", st.attempt.attempt_id);
  assert.deepEqual(after.answers, { [q1.id]: 1, [q2.id]: 1 });
  // review is not available before finalization
  await rejects(ctx.rpc(alice, "get_my_quiz_review", st.attempt.attempt_id), "DQ_NOT_FINALIZED");
});

test("an answer cannot reference a question outside the attempt's quiz, nor an invalid option", async () => {
  const other = await buildQuiz(ctx, admin, "2030-04-01");
  const foreign = (await ctx.admin.query("select id from public.quiz_questions where quiz_id=$1 limit 1", [other.quizId])).rows[0].id;
  const st = await ctx.rpc(alice, "get_daily_quiz_state");
  await rejects(ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, foreign, 0), "DQ_INVALID_QUESTION");
  const own = (await ctx.rpc(alice, "get_attempt_content", st.attempt.attempt_id)).questions[0].id;
  await rejects(ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, own, 4), "DQ_INVALID_INPUT");
  // database-level composite FK also blocks it even for a privileged writer
  await rejects(ctx.admin.query(
    "insert into public.attempt_answers (attempt_id, quiz_id, quiz_question_id, selected_option) values ($1,$2,$3,0)",
    [st.attempt.attempt_id, st.attempt.quiz_id, foreign]), "violates foreign key");
});

test("manual finalization: score derived from the snapshot key (+10 each), idempotent, ledger written once", async () => {
  await ctx.setClock(at(DAY, 10, 1, 0));
  const st = await ctx.rpc(alice, "get_daily_quiz_state");
  const qs = await attemptQuestions(ctx, alice, st.attempt.attempt_id);
  // correct_index for question i is i % 4. Answer q0 (idx 0) correct, q1 (idx 1) correct, q2 wrong, rest unanswered.
  await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, qs[0].id, 0);
  await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, qs[1].id, 1);
  await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, qs[2].id, 0);
  const [r1, r2] = await Promise.all([ctx.rpc(alice, "finalize_attempt", st.attempt.attempt_id), ctx.rpc(alice, "finalize_attempt", st.attempt.attempt_id)]);
  assert.equal(r1.score, 20);
  assert.deepEqual([r1.correct_count, r1.incorrect_count, r1.unanswered_count], [2, 1, 7]);
  assert.equal(r1.finalization_type, "manual");
  assert.deepEqual(r2, { ...r2, score: 20 });
  assert.equal(Number(r1.time_taken_seconds), 60); // 10:00:00 -> 10:01:00 by server clock
  const led = await ctx.admin.query("select points from public.points_ledger where attempt_id=$1", [st.attempt.attempt_id]);
  assert.deepEqual(led.rows.map((r) => r.points), [20]);
  // finalized attempts are immutable and reject late answers
  const late = await ctx.rpc(alice, "save_attempt_answer", st.attempt.attempt_id, qs[3].id, 3);
  assert.deepEqual([late.saved, late.reason], [false, "finalized"]);
  await rejects(ctx.admin.query("update public.attempts set score=100 where id=$1", [st.attempt.attempt_id]), "DQ_ATTEMPT_FINALIZED");
  await rejects(ctx.admin.query("update public.attempt_answers set selected_option=3 where attempt_id=$1", [st.attempt.attempt_id]), "DQ_ATTEMPT_FINALIZED");
  // a second attempt for the same quiz cannot be created
  const again = await ctx.rpc(alice, "start_daily_attempt");
  assert.equal(again.attempt_id, st.attempt.attempt_id);
  assert.equal(again.status, "finalized");
});

test("review reveals key + explanation only after finalization", async () => {
  const st = await ctx.rpc(alice, "get_daily_quiz_state");
  const rev = await ctx.rpc(alice, "get_my_quiz_review", st.attempt.attempt_id);
  assert.equal(rev.revealed, true);
  assert.equal(rev.questions.length, 10);
  const q0 = rev.questions[0];
  assert.equal(q0.correct_index, 0);
  assert.equal(q0.is_correct, true);
  assert.match(q0.explanation, /Because sample 0/);
  assert.equal(rev.questions[2].is_correct, false);
  assert.equal(rev.questions[5].selected_option, null);
});

test("timeout: answers after the deadline are refused; overdue attempt is finalized with saved answers; points once", async () => {
  await ctx.setClock(at(DAY, 11, 0, 0));
  // Carol gets a fresh, controlled timeout scenario.
  await ctx.setClock(at(DAY, 12, 0, 0));
  const c = await ctx.rpc(carol, "start_daily_attempt");
  const qs = await attemptQuestions(ctx, carol, c.attempt_id);
  await ctx.rpc(carol, "save_attempt_answer", c.attempt_id, qs[0].id, 0);
  await ctx.rpc(carol, "save_attempt_answer", c.attempt_id, qs[1].id, 1);
  await ctx.rpc(carol, "save_attempt_answer", c.attempt_id, qs[4].id, 0);
  await ctx.setClock(at(DAY, 12, 4, 59));
  assert.equal((await ctx.rpc(carol, "save_attempt_answer", c.attempt_id, qs[5].id, 1)).saved, true);
  await ctx.setClock(at(DAY, 12, 5, 0)); // exactly at the deadline
  const refused = await ctx.rpc(carol, "save_attempt_answer", c.attempt_id, qs[6].id, 2);
  assert.deepEqual([refused.saved, refused.reason], [false, "expired"]);
  // closing the browser and coming back later: request-driven recovery
  await ctx.setClock(at(DAY, 15, 0, 0));
  assert.equal(await ctx.rpc(carol, "finalize_my_expired_attempts"), 0, "already finalized by the refused save");
  const fin = await ctx.rpc(carol, "get_attempt_content", c.attempt_id);
  assert.equal(fin.attempt.status, "finalized");
  assert.equal(fin.attempt.finalization_type, "timeout");
  assert.equal(fin.attempt.score, 40); // q0,q1,q4,q5 correct under the i%4 key; the refused q6 answer earns nothing
  assert.equal(Number(fin.attempt.time_taken_seconds), 300, "official time is capped at the deadline");
  assert.equal((await ctx.admin.query("select count(*)::int n from public.points_ledger where attempt_id=$1", [c.attempt_id])).rows[0].n, 1);
  const notes = await ctx.rpc(carol, "get_my_notifications");
  assert.equal(notes.unread, 1);
  await ctx.rpc(carol, "mark_all_my_notifications_read");
  assert.equal((await ctx.rpc(carol, "get_my_notifications")).unread, 0);
});

test("a manual submit that arrives after the deadline is treated as a timeout at the capped time", async () => {
  await ctx.setClock(at(DAY, 23, 59, 30)); // bob started 23:58; deadline midnight
  const st = await ctx.rpc(bob, "get_daily_quiz_state");
  assert.equal(st.attempt.status, "in_progress");
  await ctx.setClock(at("2030-03-13", 0, 0, 20)); // 20 seconds after midnight
  const fin = await ctx.rpc(bob, "finalize_attempt", st.attempt.attempt_id);
  assert.equal(fin.finalization_type, "timeout");
  assert.equal(Number(fin.time_taken_seconds), 120);
  assert.equal(fin.score, 0);
});

test("duplicate finalization never duplicates points", async () => {
  const n = (await ctx.admin.query("select count(*)::int n from public.points_ledger")).rows[0].n;
  const total = (await ctx.admin.query("select count(*)::int n from public.attempts where status='finalized'")).rows[0].n;
  assert.equal(n, total);
});
