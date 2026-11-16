// Portable domain logic mirrored by the SQL implementation (see supabase/migrations).
// The database is authoritative; these functions are used for display helpers and are
// unit-tested against the same fixtures that the integration tests assert in SQL.

import { addDays } from "./ist-date.mjs";

export const POINTS_PER_CORRECT = 10;
export const QUESTIONS_PER_QUIZ = 10;
export const MAX_SCORE = POINTS_PER_CORRECT * QUESTIONS_PER_QUIZ;

/**
 * Score an attempt. `key` maps questionId -> correct option index,
 * `answers` maps questionId -> selected option index (missing/null = unanswered).
 */
export function scoreAttempt(key, answers) {
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  for (const [qid, correctIndex] of Object.entries(key)) {
    const selected = answers[qid];
    if (selected === undefined || selected === null) unanswered++;
    else if (selected === correctIndex) correct++;
    else incorrect++;
  }
  return { correct, incorrect, unanswered, score: correct * POINTS_PER_CORRECT };
}

/**
 * Shared competition ranking ("1, 2, 2, 4"). `rows` must already be sorted best-first
 * by the ranking comparator; `sameRank(a, b)` says whether two adjacent rows tie.
 */
export function competitionRank(rows, sameRank) {
  const out = [];
  rows.forEach((row, i) => {
    const rank = i > 0 && sameRank(rows[i - 1], row) ? out[i - 1].rank : i + 1;
    out.push({ ...row, rank });
  });
  return out;
}

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Daily: higher score, lower elapsed time, earlier finalization. Display order then by id. */
export function dailyComparator(a, b) {
  return cmp(b.score, a.score) || cmp(a.timeTaken, b.timeTaken) || cmp(a.finalizedAt, b.finalizedAt);
}

/** Weekly / All-time: more points, more correct answers, earlier timestamp of last contributing finalization. */
export function aggregateComparator(a, b) {
  return cmp(b.points, a.points) || cmp(b.correct, a.correct) || cmp(a.lastFinalizedAt, b.lastFinalizedAt);
}

export function rankDaily(rows) {
  const sorted = [...rows].sort((a, b) => dailyComparator(a, b) || cmp(a.id, b.id));
  return competitionRank(sorted, (a, b) => dailyComparator(a, b) === 0);
}

export function rankAggregate(rows) {
  const sorted = [...rows].sort((a, b) => aggregateComparator(a, b) || cmp(a.id, b.id));
  return competitionRank(sorted, (a, b) => aggregateComparator(a, b) === 0);
}

/**
 * Official streaks. `dates` are IST quiz dates ('YYYY-MM-DD') of finalized official attempts.
 * A streak is still "current" if the user participated today OR yesterday (today's quiz is
 * still open). Returns { current, longest }.
 */
export function computeStreaks(dates, today) {
  const uniq = [...new Set(dates)].sort();
  if (uniq.length === 0) return { current: 0, longest: 0 };
  let longest = 1;
  let run = 1;
  for (let i = 1; i < uniq.length; i++) {
    run = addDays(uniq[i - 1], 1) === uniq[i] ? run + 1 : 1;
    if (run > longest) longest = run;
  }
  const last = uniq[uniq.length - 1];
  const alive = last === today || addDays(last, 1) === today;
  return { current: alive ? run : 0, longest };
}
