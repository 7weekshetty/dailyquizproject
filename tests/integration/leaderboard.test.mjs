import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { boot, rejects, buildQuiz, istIso, play } from "./harness.mjs";

let ctx, admin;
const users = {};
// Week of Mon 2030-06-10 .. Sun 2030-06-16. Mon 2030-06-17 starts the next week.
const D = { mon: "2030-06-10", tue: "2030-06-11", sun: "2030-06-16", nextMon: "2030-06-17" };

before(async () => {
  ctx = await boot();
  admin = await ctx.createUser("Admin", { role: "admin" });
  for (const n of ["Ann", "Ben", "Cat", "Dev", "Eli", "Fay"]) users[n] = await ctx.createUser(n, { email: `${n}@private.test` });
  users.Sus = await ctx.createUser("Sus");
  await ctx.setClock(istIso("2030-06-01", 9));
  for (const d of Object.values(D)) {
    const q = await buildQuiz(ctx, admin, d);
    await ctx.rpc(admin, "publish_daily_quiz", q.quizId);
  }
});
after(async () => ctx?.stop());

test("daily board: competition ranks with shared ties (1,2,2,4), score then faster time", async () => {
  const t = istIso(D.mon, 10);
  await play(ctx, users.Ann, t, 9, 100); // 90 pts
  await play(ctx, users.Ben, t, 8, 120); // 80 pts, 120s
  await play(ctx, users.Cat, t, 8, 120); // 80 pts, 120s  (exact tie incl. finalization time)
  await play(ctx, users.Dev, t, 5, 30);  // 50 pts
  const lb = await ctx.rpc(users.Dev, "get_leaderboard", "daily", D.mon);
  assert.deepEqual(lb.rows.map((r) => r.rank), [1, 2, 2, 4]);
  assert.equal(lb.rows[0].display_name, "Ann");
  assert.deepEqual(lb.rows.slice(1, 3).map((r) => r.display_name).sort(), ["Ben", "Cat"], "tie display order is by stable id, rank is shared");
  assert.equal(lb.rows[3].display_name, "Dev");
  assert.equal(lb.rows[3].is_me, true);
  assert.equal(lb.total, 4);
});

test("faster time beats slower time at equal score", async () => {
  const t = istIso(D.mon, 11);
  await play(ctx, users.Eli, t, 8, 90);  // 80 pts in 90s -> beats Ben/Cat (120s)
  const lb = await ctx.rpc(users.Eli, "get_leaderboard", "daily", D.mon);
  assert.deepEqual(lb.rows.map((r) => r.rank), [1, 2, 3, 3, 5]);
  assert.deepEqual([lb.rows[0].display_name, lb.rows[1].display_name, lb.rows[4].display_name], ["Ann", "Eli", "Dev"]);
  assert.deepEqual(lb.rows.slice(2, 4).map((r) => r.display_name).sort(), ["Ben", "Cat"]);
});

test("own rank is returned even when outside the visible page; pagination preserves rank", async () => {
  const p1 = await ctx.rpc(users.Dev, "get_leaderboard", "daily", D.mon, 2, 0);
  assert.equal(p1.rows.length, 2);
  assert.equal(p1.me.rank, 5);
  const p2 = await ctx.rpc(users.Dev, "get_leaderboard", "daily", D.mon, 2, 2);
  assert.deepEqual(p2.rows.map((r) => r.rank), [3, 3]);
  const mine = await ctx.rpc(users.Dev, "get_my_rank", "daily", D.mon);
  assert.equal(mine.rank, 5);
  assert.equal(mine.participants, 5);
});

test("weekly board is Monday..Sunday by IST date; Sunday counts, next Monday does not", async () => {
  await play(ctx, users.Ann, istIso(D.sun, 23, 50), 10, 60); // +100 on Sunday 23:50 IST
  await play(ctx, users.Ben, istIso(D.nextMon, 7), 10, 60);   // +100 but in the NEXT week
  const wk = await ctx.rpc(users.Ann, "get_leaderboard", "weekly", D.tue);
  assert.equal(wk.period_start, D.mon);
  assert.equal(wk.period_end, D.sun.replace("16", "17"));
  const ann = wk.rows.find((r) => r.display_name === "Ann");
  assert.equal(ann.points, 190);
  const ben = wk.rows.find((r) => r.display_name === "Ben");
  assert.equal(ben.points, 80, "next Monday's 100 must not leak into this week");
  const next = await ctx.rpc(users.Ann, "get_leaderboard", "weekly", D.nextMon);
  assert.deepEqual(next.rows.map((r) => [r.display_name, r.points]), [["Ben", 100]]);
});

test("all-time board accumulates every finalized official attempt", async () => {
  const all = await ctx.rpc(users.Ann, "get_leaderboard", "alltime");
  const pts = Object.fromEntries(all.rows.map((r) => [r.display_name, r.points]));
  assert.equal(pts.Ann, 190);
  assert.equal(pts.Ben, 180);
  assert.equal(all.rows[0].display_name, "Ann");
  assert.equal(all.rows[0].rank, 1);
});

test("leaderboard rows expose only public fields (no email, no user id)", async () => {
  const lb = await ctx.rpc(users.Ann, "get_leaderboard", "alltime");
  const text = JSON.stringify(lb);
  assert.ok(!text.includes("@private.test"));
  assert.ok(!Object.values(users).some((id) => text.includes(id)), "no auth user ids");
  const keys = new Set(lb.rows.flatMap((r) => Object.keys(r)));
  assert.deepEqual([...keys].sort(), ["correct_count", "display_name", "is_me", "points", "rank", "time_taken_seconds"]);
});

test("suspended users disappear from boards and are blocked from RPCs; unfinalized and zero-play users never appear", async () => {
  await play(ctx, users.Sus, istIso(D.tue, 10), 10, 30);
  let lb = await ctx.rpc(users.Ann, "get_leaderboard", "daily", D.tue);
  assert.equal(lb.rows.length, 1);
  await ctx.rpc(admin, "admin_set_account_status", users.Sus, "suspended", "test");
  lb = await ctx.rpc(users.Ann, "get_leaderboard", "daily", D.tue);
  assert.equal(lb.rows.length, 0);
  await rejects(ctx.rpc(users.Sus, "start_daily_attempt"), "DQ_ACCOUNT_SUSPENDED");
  await rejects(ctx.rpc(users.Sus, "get_leaderboard", "daily"), "DQ_ACCOUNT_SUSPENDED");
  await ctx.rpc(admin, "admin_set_account_status", users.Sus, "active", null);
});

test("an expired, never-revisited attempt still reaches the board (lazy finalization, no scheduler)", async () => {
  await ctx.setClock(istIso(D.tue, 12));
  const a = await ctx.rpc(users.Fay, "start_daily_attempt");
  assert.equal(a.status, "in_progress");
  await ctx.setClock(istIso(D.tue, 13));
  const lb = await ctx.rpc(users.Ann, "get_leaderboard", "daily", D.tue); // someone else triggers the sweep
  assert.ok(lb.rows.some((r) => r.display_name === "Fay" && r.points === 0));
});

test("dashboard metrics and streaks come from finalized data", async () => {
  await ctx.setClock(istIso(D.nextMon, 12));
  const m = await ctx.rpc(users.Ann, "get_my_dashboard_metrics");
  assert.equal(m.total_points, 190);
  assert.equal(m.quizzes_completed, 2);
  assert.equal(Number(m.average_score), 95);
  assert.equal(Number(m.accuracy_percent), 95);
  // Ann played Mon (06-10) and Sun (06-16): not consecutive -> longest 1; today is 06-17, last played 06-16 -> current 1
  assert.deepEqual(m.streak, { current: 1, longest: 1 });
  const m2 = await ctx.rpc(users.Eli, "get_my_dashboard_metrics");
  assert.deepEqual(m2.streak, { current: 0, longest: 1 });
  const none = await ctx.rpc(admin, "get_my_dashboard_metrics");
  assert.equal(none.total_points, 0);
  assert.equal(none.average_score, null, "no data -> null, never a fabricated zero");
});

test("calendar shows only the caller's own participation", async () => {
  const cal = await ctx.rpc(users.Ann, "get_my_quiz_calendar", 2030, 6);
  const byDate = Object.fromEntries(cal.map((c) => [c.date, c.state]));
  assert.equal(byDate[D.mon], "completed");
  assert.equal(byDate[D.tue], "missed");
  assert.equal(byDate[D.sun], "completed");
  const adminCal = await ctx.rpc(admin, "get_my_quiz_calendar", 2030, 6);
  assert.ok(adminCal.every((c) => c.state === "missed" || c.state === "available"));
});
