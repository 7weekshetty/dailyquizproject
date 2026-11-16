import test from "node:test";
import assert from "node:assert/strict";
import {
  istDateString, quizWindow, isQuizOpen, attemptDeadline, weekStart, weekRange,
  monthGrid, addDays, isoWeekday, istWallClockToDate, greetingBand,
} from "../../src/lib/ist-date.mjs";

const ist = (d, h, m = 0, s = 0) => new Date(istWallClockToDate(d, h, m).getTime() + s * 1000);

test("istDateString crosses midnight IST, not UTC", () => {
  // 2026-03-10 18:29:59Z is 23:59:59 IST on 03-10; one second later is 00:00 IST on 03-11
  assert.equal(istDateString(new Date("2026-03-10T18:29:59Z")), "2026-03-10");
  assert.equal(istDateString(new Date("2026-03-10T18:30:00Z")), "2026-03-11");
});

test("quiz window: 05:59:59 closed, 06:00 open, 23:59:59 open, 00:00 next day closed", () => {
  const d = "2026-03-10";
  assert.equal(isQuizOpen(d, ist(d, 5, 59, 59)), false);
  assert.equal(isQuizOpen(d, ist(d, 6, 0)), true);
  assert.equal(isQuizOpen(d, ist(d, 23, 59, 59)), true);
  assert.equal(isQuizOpen(d, ist("2026-03-11", 0, 0)), false);
});

test("quizWindow bounds are 06:00 IST and next-day 00:00 IST", () => {
  const { startsAt, endsAt } = quizWindow("2026-03-10");
  assert.equal(startsAt.toISOString(), "2026-03-10T00:30:00.000Z");
  assert.equal(endsAt.toISOString(), "2026-03-10T18:30:00.000Z");
});

test("attempt deadline: 5 minutes normally, capped at midnight for a 23:58 start", () => {
  const { endsAt } = quizWindow("2026-03-10");
  assert.equal(attemptDeadline(ist("2026-03-10", 10, 0), endsAt).getTime() - ist("2026-03-10", 10, 0).getTime(), 300_000);
  const late = ist("2026-03-10", 23, 58);
  assert.equal(attemptDeadline(late, endsAt).getTime(), endsAt.getTime());
});

test("weeks run Monday 00:00 IST to next Monday 00:00 IST", () => {
  assert.equal(isoWeekday("2026-03-09"), 0); // Monday
  assert.equal(weekStart("2026-03-15"), "2026-03-09"); // Sunday belongs to prior week
  assert.equal(weekStart("2026-03-16"), "2026-03-16"); // next Monday starts a new week
  const r = weekRange("2026-03-12");
  assert.equal(r.startDate, "2026-03-09");
  assert.equal(r.endDate, "2026-03-16");
  // Sunday 23:59:59 IST is inside the week, Monday 00:00:00 IST is outside
  assert.ok(ist("2026-03-15", 23, 59, 59) < r.endsAt);
  assert.ok(ist("2026-03-16", 0, 0) >= r.endsAt);
});

test("monthGrid handles leap years and weekday offset", () => {
  assert.equal(monthGrid(2028, 2).days.length, 29);
  assert.equal(monthGrid(2027, 2).days.length, 28);
  assert.equal(monthGrid(2026, 3).leadingBlanks, 6); // 2026-03-01 is a Sunday
  assert.throws(() => monthGrid(2026, 13));
});

test("addDays rolls over months and rejects invalid dates", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.throws(() => addDays("2026-02-30", 1));
  assert.throws(() => addDays("nope", 1));
});

test("greeting bands use IST hours", () => {
  assert.equal(greetingBand(ist("2026-03-10", 9)), "morning");
  assert.equal(greetingBand(ist("2026-03-10", 14)), "afternoon");
  assert.equal(greetingBand(ist("2026-03-10", 20)), "evening");
});
