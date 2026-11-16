// IST (Asia/Kolkata) date utilities. India observes no DST, so IST is a fixed UTC+05:30 offset.
// All quiz-date logic lives here so it can be unit-tested without a TypeScript build step.

export const IST_OFFSET_MINUTES = 330;
export const QUIZ_OPEN_HOUR_IST = 6;
export const ATTEMPT_DURATION_SECONDS = 300;
const MS_PER_MIN = 60_000;
const MS_PER_DAY = 86_400_000;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toMs(value) {
  const ms = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number(value);
  if (!Number.isFinite(ms)) throw new RangeError("Invalid instant");
  return ms;
}

/** 'YYYY-MM-DD' calendar date in IST for an instant. */
export function istDateString(instant) {
  const shifted = new Date(toMs(instant) + IST_OFFSET_MINUTES * MS_PER_MIN);
  return shifted.toISOString().slice(0, 10);
}

function parseDateParts(dateStr) {
  const m = DATE_RE.exec(dateStr);
  if (!m) throw new RangeError(`Invalid date string: ${dateStr}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    throw new RangeError(`Invalid calendar date: ${dateStr}`);
  }
  return { y, mo, d };
}

/** The UTC instant at which IST wall-clock hh:mm on dateStr occurs. */
export function istWallClockToDate(dateStr, hour = 0, minute = 0) {
  const { y, mo, d } = parseDateParts(dateStr);
  return new Date(Date.UTC(y, mo - 1, d, hour, minute) - IST_OFFSET_MINUTES * MS_PER_MIN);
}

export function addDays(dateStr, days) {
  const { y, mo, d } = parseDateParts(dateStr);
  return new Date(Date.UTC(y, mo - 1, d) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Official availability window: opens 06:00 IST on quiz date, closes 00:00 IST next day (exclusive). */
export function quizWindow(quizDate) {
  return {
    startsAt: istWallClockToDate(quizDate, QUIZ_OPEN_HOUR_IST, 0),
    endsAt: istWallClockToDate(addDays(quizDate, 1), 0, 0),
  };
}

export function isQuizOpen(quizDate, now) {
  const { startsAt, endsAt } = quizWindow(quizDate);
  const t = toMs(now);
  return t >= startsAt.getTime() && t < endsAt.getTime();
}

/** Earlier of started + duration and quiz close. */
export function attemptDeadline(startedAt, quizEndsAt, durationSeconds = ATTEMPT_DURATION_SECONDS) {
  const byDuration = toMs(startedAt) + durationSeconds * 1000;
  return new Date(Math.min(byDuration, toMs(quizEndsAt)));
}

/** 0 = Monday ... 6 = Sunday for an IST calendar date string. */
export function isoWeekday(dateStr) {
  const { y, mo, d } = parseDateParts(dateStr);
  return (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() + 6) % 7;
}

/** Monday of the week that contains dateStr. */
export function weekStart(dateStr) {
  return addDays(dateStr, -isoWeekday(dateStr));
}

/** Weekly period: Monday 00:00 IST (inclusive) to next Monday 00:00 IST (exclusive). */
export function weekRange(dateStr) {
  const startDate = weekStart(dateStr);
  return {
    startDate,
    endDate: addDays(startDate, 7),
    startsAt: istWallClockToDate(startDate),
    endsAt: istWallClockToDate(addDays(startDate, 7)),
  };
}

export function daysInMonth(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError("Invalid year/month");
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const pad = (n, w = 2) => String(n).padStart(w, "0");

/** Calendar grid info: all dates of the month and the Monday-based offset of the 1st. */
export function monthGrid(year, month) {
  const count = daysInMonth(year, month);
  const days = [];
  for (let i = 1; i <= count; i++) days.push(`${pad(year, 4)}-${pad(month)}-${pad(i)}`);
  return { days, leadingBlanks: isoWeekday(days[0]) };
}

export function greetingBand(instant) {
  const hour = Number(new Date(toMs(instant) + IST_OFFSET_MINUTES * MS_PER_MIN).toISOString().slice(11, 13));
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

export function formatIst(instant, options = { dateStyle: "medium", timeStyle: "short" }) {
  return new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "Asia/Kolkata" }).format(new Date(toMs(instant)));
}

export function formatQuizDate(dateStr) {
  const { y, mo, d } = parseDateParts(dateStr);
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(Date.UTC(y, mo - 1, d)));
}
