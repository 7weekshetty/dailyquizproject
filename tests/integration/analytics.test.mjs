import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { boot, rejects, istIso } from "./harness.mjs";

let ctx, admin, alice, bob;

before(async () => {
  ctx = await boot();
  admin = await ctx.createUser("Admin", { role: "admin" });
  alice = await ctx.createUser("Alice");
  bob = await ctx.createUser("Bob");
  await ctx.setClock(istIso("2031-04-10", 9));
});
after(async () => ctx?.stop());

const count = async (name) => (await ctx.admin.query("select count(*)::int n from public.events where name = $1", [name])).rows[0].n;

test("track_event records known events and ignores unknown names", async () => {
  await ctx.rpc(alice, "track_event", "quiz_start");
  await ctx.rpc(alice, "track_event", "something_else");
  assert.equal(await count("quiz_start"), 1);
  assert.equal((await ctx.admin.query("select count(*)::int n from public.events")).rows[0].n, 1);
});

test("app_open is stored once per learner per IST day", async () => {
  await ctx.rpc(alice, "track_event", "app_open");
  await ctx.rpc(alice, "track_event", "app_open");
  await ctx.rpc(bob, "track_event", "app_open");
  assert.equal(await count("app_open"), 2);
});

test("events are not readable or writable directly by learners", async () => {
  await rejects(ctx.as(alice, (c) => c.query("select * from public.events")), "permission denied");
  await rejects(ctx.as(alice, (c) => c.query("insert into public.events (user_id, name, ist_date) values ($1, 'app_open', current_date)", [alice])), "permission denied");
  await rejects(ctx.rpc(null, "track_event", "app_open"), "permission denied");
});

test("retention report is admin-only and counts next-day and 7-day returns", async () => {
  await rejects(ctx.rpc(alice, "admin_get_retention"), "DQ_FORBIDDEN");
  await rejects(ctx.rpc(null, "admin_get_retention"), "permission denied");
  // Alice joined 3 days ago and came back the next day; Bob joined 3 days ago and never returned.
  await ctx.admin.query("update public.profiles set created_at = $2 where user_id = $1", [alice, istIso("2031-04-07", 10)]);
  await ctx.admin.query("update public.profiles set created_at = $2 where user_id = $1", [bob, istIso("2031-04-07", 10)]);
  await ctx.admin.query("delete from public.events");
  await ctx.admin.query("insert into public.events (user_id, name, ist_date) values ($1, 'app_open', '2031-04-08')", [alice]);
  const r = await ctx.as(admin, async (c) => (await c.query("select public.admin_get_retention() as r")).rows[0].r);
  assert.equal(r.d1_eligible, 2);
  assert.equal(r.d1_returned, 1);
  assert.equal(r.d7_eligible, 0);
});
