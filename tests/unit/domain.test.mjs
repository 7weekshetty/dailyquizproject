import test from "node:test";
import assert from "node:assert/strict";
import { scoreAttempt, rankDaily, rankAggregate, computeStreaks, MAX_SCORE } from "../../src/lib/domain.mjs";

test("score: +10 per correct, 0 for wrong and unanswered, max 100", () => {
  const key = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`q${i}`, 1]));
  assert.deepEqual(scoreAttempt(key, {}), { correct: 0, incorrect: 0, unanswered: 10, score: 0 });
  const mixed = { q0: 1, q1: 1, q2: 0, q3: null };
  assert.deepEqual(scoreAttempt(key, mixed), { correct: 2, incorrect: 1, unanswered: 7, score: 20 });
  const perfect = Object.fromEntries(Object.keys(key).map((k) => [k, 1]));
  assert.equal(scoreAttempt(key, perfect).score, MAX_SCORE);
  assert.equal(MAX_SCORE, 100);
});

test("daily ranking: shared competition ranks 1,2,2,4", () => {
  const rows = [
    { id: "a", score: 90, timeTaken: 100, finalizedAt: 5 },
    { id: "b", score: 80, timeTaken: 120, finalizedAt: 6 },
    { id: "c", score: 80, timeTaken: 120, finalizedAt: 6 },
    { id: "d", score: 70, timeTaken: 10, finalizedAt: 1 },
  ];
  assert.deepEqual(rankDaily(rows).map((r) => r.rank), [1, 2, 2, 4]);
});

test("daily ranking tie-breaks: faster time, then earlier finalization", () => {
  const ranked = rankDaily([
    { id: "slow", score: 80, timeTaken: 200, finalizedAt: 1 },
    { id: "fast", score: 80, timeTaken: 100, finalizedAt: 9 },
    { id: "early", score: 80, timeTaken: 100, finalizedAt: 2 },
  ]);
  assert.deepEqual(ranked.map((r) => r.id), ["early", "fast", "slow"]);
  assert.deepEqual(ranked.map((r) => r.rank), [1, 2, 3]);
});

test("aggregate ranking: points, then correct answers, then earliest last finalization", () => {
  const ranked = rankAggregate([
    { id: "x", points: 100, correct: 10, lastFinalizedAt: 9 },
    { id: "y", points: 100, correct: 10, lastFinalizedAt: 3 },
    { id: "z", points: 90, correct: 9, lastFinalizedAt: 1 },
  ]);
  assert.deepEqual(ranked.map((r) => r.id), ["y", "x", "z"]);
});

test("streaks: consecutive days, gaps, today-not-yet-played, and broken streak", () => {
  assert.deepEqual(computeStreaks([], "2026-03-10"), { current: 0, longest: 0 });
  assert.deepEqual(computeStreaks(["2026-03-08", "2026-03-09", "2026-03-10"], "2026-03-10"), { current: 3, longest: 3 });
  // played yesterday, today's quiz still open -> streak alive
  assert.deepEqual(computeStreaks(["2026-03-08", "2026-03-09"], "2026-03-10"), { current: 2, longest: 2 });
  // missed yesterday -> current resets, longest preserved
  assert.deepEqual(computeStreaks(["2026-03-05", "2026-03-06", "2026-03-07"], "2026-03-10"), { current: 0, longest: 3 });
  // duplicates and unsorted input
  assert.deepEqual(computeStreaks(["2026-03-10", "2026-03-09", "2026-03-09", "2026-03-01"], "2026-03-10"), { current: 2, longest: 2 });
  // month/year boundary
  assert.deepEqual(computeStreaks(["2026-12-31", "2027-01-01"], "2027-01-01"), { current: 2, longest: 2 });
});
