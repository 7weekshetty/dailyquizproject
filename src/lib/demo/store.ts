// DEMO ONLY: in-memory stand-in for the Supabase backend, used when NEXT_PUBLIC_DEMO_OFFLINE=true and a demo session cookie exists.
// Data lives in the Node process (resets when the dev server restarts). It mirrors the JSON shapes returned by the real RPCs.
import { AppError } from "@/lib/errors";
import { addDays, istDateString, istWallClockToDate, weekStart } from "@/lib/ist-date.mjs";
import { computeStreaks, scoreAttempt } from "@/lib/domain.mjs";

export const DEMO_COOKIE = "dq_demo";
export const demoEnabled = () => process.env.NEXT_PUBLIC_DEMO_OFFLINE === "true";

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const DEMO_ADMIN_ID = uid(1);
export const DEMO_STUDENT_ID = uid(2);

type User = { user_id: string; display_name: string; role: "learner" | "admin"; account_status: "active" | "suspended"; created_at: string };
type Question = {
  id: string; category_id: string; category_name: string; prompt: string; options: string[]; correct_index: number; explanation: string;
  difficulty: string; verification_status: string; source_reference: string | null; source_published_on: string | null; event_date: string | null;
  version: number; verification_notes: string | null;
};
type Quiz = { id: string; title: string; description: string | null; quiz_date: string; status: string; points_per_correct: number; duration_seconds: number; reveal_policy: string; question_ids: string[] };
type Attempt = {
  id: string; user_id: string; quiz_id: string; quiz_date: string; status: "in_progress" | "finalized"; finalization_type: "manual" | "timeout" | null;
  started_at: string; deadline_at: string; finalized_at: string | null; answers: Record<string, number>;
  score: number | null; correct_count: number | null; incorrect_count: number | null; unanswered_count: number | null; time_taken_seconds: number | null;
};
type Notification = { id: string; user_id: string; type: string; title: string; body: string; metadata: Record<string, unknown>; read_at: string | null; created_at: string };
type Audit = { id: number; created_at: string; action: string; entity_type: string; entity_id: string | null; metadata: Record<string, unknown>; actor: string | null };
type Category = { id: string; name: string; slug: string; description: string | null; is_active: boolean };

type Store = { users: User[]; categories: Category[]; questions: Question[]; quizzes: Quiz[]; attempts: Attempt[]; notifications: Notification[]; audit: Audit[]; seq: number };

const CATS = ["Current Affairs", "General Science", "History", "Geography", "Economy"];
const BANK: [number, string, string[], number, string, string][] = [
  [0, "Which city hosts the headquarters of the International Monetary Fund?", ["Geneva", "Washington, D.C.", "London", "Paris"], 1, "The IMF is headquartered in Washington, D.C., United States.", "easy"],
  [1, "What is the chemical symbol for sodium?", ["So", "Sd", "Na", "S"], 2, "Sodium's symbol Na comes from its Latin name, natrium.", "easy"],
  [2, "In which year did India gain independence?", ["1945", "1947", "1950", "1952"], 1, "India became independent on 15 August 1947.", "easy"],
  [3, "Which is the longest river in India by length within the country?", ["Yamuna", "Godavari", "Ganga", "Narmada"], 2, "The Ganga is the longest river flowing through India.", "medium"],
  [4, "Which body sets the repo rate in India?", ["SEBI", "Reserve Bank of India", "NITI Aayog", "Finance Ministry"], 1, "The RBI's Monetary Policy Committee decides the repo rate.", "medium"],
  [1, "Which gas do plants absorb for photosynthesis?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], 2, "Plants take in carbon dioxide and release oxygen.", "easy"],
  [2, "Who was the first Prime Minister of independent India?", ["Sardar Patel", "Jawaharlal Nehru", "Lal Bahadur Shastri", "B. R. Ambedkar"], 1, "Jawaharlal Nehru served from 1947 to 1964.", "easy"],
  [3, "Which Indian state has the longest coastline?", ["Tamil Nadu", "Gujarat", "Maharashtra", "Kerala"], 1, "Gujarat has the longest mainland coastline in India.", "medium"],
  [0, "Which organisation awards the Nobel Peace Prize?", ["The UN", "Norwegian Nobel Committee", "WHO", "The Red Cross"], 1, "The Norwegian Nobel Committee selects the Peace Prize laureate.", "medium"],
  [4, "GST in India stands for?", ["General Sales Tax", "Goods and Services Tax", "Government Service Tax", "Gross Sales Total"], 1, "GST is the Goods and Services Tax, introduced in 2017.", "easy"],
  [1, "What is the SI unit of force?", ["Joule", "Pascal", "Newton", "Watt"], 2, "Force is measured in newtons.", "easy"],
  [3, "Mount Everest lies on the border of Nepal and which country?", ["India", "China", "Bhutan", "Pakistan"], 1, "Everest sits on the Nepal-China (Tibet) border.", "easy"],
  [4, "Which sector contributes the largest share of India's GDP?", ["Agriculture", "Industry", "Services", "Mining"], 2, "Services contribute more than half of India's GDP.", "medium"],
  [2, "The Battle of Plassey took place in which year?", ["1757", "1857", "1764", "1707"], 0, "Plassey was fought in 1757.", "medium"],
  [0, "Which country hosted the most recent G20 summit at the time of writing?", ["Brazil", "India", "Indonesia", "Japan"], 0, "Draft: needs a source check before publishing.", "hard"],
  [1, "What is the powerhouse of the cell?", ["Nucleus", "Ribosome", "Mitochondria", "Golgi body"], 2, "Mitochondria generate most of the cell's ATP.", "easy"],
];

function build(): Store {
  const now = Date.now();
  const today = istDateString(now);
  const iso = (ms: number) => new Date(ms).toISOString();
  const users: User[] = [
    { user_id: DEMO_ADMIN_ID, display_name: "Demo Admin", role: "admin", account_status: "active", created_at: iso(now - 40 * 86400000) },
    { user_id: DEMO_STUDENT_ID, display_name: "Demo Student", role: "learner", account_status: "active", created_at: iso(now - 20 * 86400000) },
    ...["Aarav", "Diya", "Kabir", "Meera", "Rohan", "Sana"].map((n, i): User => ({ user_id: uid(10 + i), display_name: n, role: "learner", account_status: "active", created_at: iso(now - (30 - i) * 86400000) })),
  ];
  const categories: Category[] = CATS.map((name, i) => ({ id: uid(100 + i), name, slug: name.toLowerCase().replace(/\s+/g, "-"), description: null, is_active: true }));
  const questions: Question[] = BANK.map(([c, prompt, options, ci, explanation, difficulty], i) => {
    const status = i === 12 || i === 15 ? "verified" : i === 13 ? "pending_verification" : i === 14 ? "draft" : "verified";
    return {
      id: uid(300 + i), category_id: categories[c].id, category_name: CATS[c], prompt, options, correct_index: ci, explanation, difficulty,
      verification_status: status, source_reference: status === "draft" ? null : "https://www.britannica.com/", source_published_on: null, event_date: null,
      version: 1, verification_notes: null,
    };
  });
  const tenIds = questions.slice(0, 10).map((q) => q.id);
  const quizzes: Quiz[] = [];
  for (let d = 6; d >= 0; d--) {
    quizzes.push({ id: uid(200 + d), title: d === 0 ? "Daily Quiz: General Knowledge" : `Daily Quiz #${7 - d}`, description: d === 0 ? "A mixed set of ten questions from current affairs, science, history and more." : null, quiz_date: addDays(today, -d), status: "published", points_per_correct: 10, duration_seconds: 300, reveal_policy: "after_submission", question_ids: tenIds });
  }
  quizzes.push({ id: uid(210), title: "Upcoming draft quiz", description: null, quiz_date: addDays(today, 1), status: "draft", points_per_correct: 10, duration_seconds: 300, reveal_policy: "after_submission", question_ids: [] });

  // Seed finalized attempts: every learner on past days, others today, the student on the three previous days.
  const attempts: Attempt[] = [];
  let n = 1000;
  const key = Object.fromEntries(questions.slice(0, 10).map((q) => [q.id, q.correct_index]));
  for (const q of quizzes.filter((x) => x.status === "published")) {
    const isToday = q.quiz_date === today;
    users.forEach((u, ui) => {
      if (u.user_id === DEMO_ADMIN_ID) return;
      const dayIdx = Number(q.id.slice(-3)) - 200; // days ago
      if (u.user_id === DEMO_STUDENT_ID && (isToday || dayIdx > 3)) return;
      const seed = (ui * 7 + dayIdx * 3) % 11;
      const answers: Record<string, number> = {};
      tenIds.forEach((id, i) => { if ((i + seed) % 10 !== 9) answers[id] = (i + seed) % 4 === 0 ? (key[id] + 1) % 4 : key[id]; });
      const res = scoreAttempt(key, answers);
      const start = istWallClockToDate(q.quiz_date, 9 + (ui % 5), ui * 7).getTime();
      const taken = 90 + ((ui * 37 + dayIdx * 11) % 190);
      attempts.push({ id: uid(n++), user_id: u.user_id, quiz_id: q.id, quiz_date: q.quiz_date, status: "finalized", finalization_type: "manual", started_at: iso(start), deadline_at: iso(start + 300000), finalized_at: iso(start + taken * 1000), answers, score: res.score, correct_count: res.correct, incorrect_count: res.incorrect, unanswered_count: res.unanswered, time_taken_seconds: taken });
    });
  }
  const notifications: Notification[] = [
    { id: uid(500), user_id: DEMO_STUDENT_ID, type: "welcome", title: "Welcome to DailyQuiz", body: "This is the offline demo. Take today's quiz to see your results and rank.", metadata: {}, read_at: null, created_at: iso(now - 3600000) },
    { id: uid(501), user_id: DEMO_STUDENT_ID, type: "result", title: "Yesterday's result is in", body: "Open History to review your answers and explanations.", metadata: {}, read_at: null, created_at: iso(now - 7200000) },
  ];
  const audit: Audit[] = [
    { id: 1, created_at: iso(now - 86400000), action: "quiz.publish", entity_type: "quiz", entity_id: quizzes[6].id, metadata: { demo: true }, actor: "Demo Admin" },
    { id: 2, created_at: iso(now - 2 * 86400000), action: "question.verify", entity_type: "question", entity_id: questions[0].id, metadata: { decision: "approve" }, actor: "Demo Admin" },
  ];
  return { users, categories, questions, quizzes, attempts, notifications, audit, seq: 5000 };
}

const g = globalThis as unknown as { __dqDemo?: Store };
const S = () => (g.__dqDemo ??= build());
const nextId = () => uid(S().seq++);
const fail = (code: string): never => { throw new AppError(code); };
const iso = (ms: number) => new Date(ms).toISOString();
const todayStr = () => istDateString(Date.now());

function attemptInfo(a: Attempt) {
  return {
    attempt_id: a.id, quiz_id: a.quiz_id, quiz_date: a.quiz_date, status: a.status, finalization_type: a.finalization_type, started_at: a.started_at,
    deadline_at: a.deadline_at, finalized_at: a.finalized_at, score: a.score, correct_count: a.correct_count, incorrect_count: a.incorrect_count,
    unanswered_count: a.unanswered_count, time_taken_seconds: a.time_taken_seconds, points_awarded: a.score, server_now: iso(Date.now()),
  };
}

function finalize(a: Attempt, type: "manual" | "timeout") {
  if (a.status === "finalized") return;
  const s = S();
  const quiz = s.quizzes.find((q) => q.id === a.quiz_id)!;
  const key = Object.fromEntries(quiz.question_ids.map((id) => [id, s.questions.find((q) => q.id === id)!.correct_index]));
  const res = scoreAttempt(key, a.answers);
  const end = type === "timeout" ? Date.parse(a.deadline_at) : Date.now();
  Object.assign(a, { status: "finalized", finalization_type: type, finalized_at: iso(end), score: res.score, correct_count: res.correct, incorrect_count: res.incorrect, unanswered_count: res.unanswered, time_taken_seconds: Math.max(1, Math.round((end - Date.parse(a.started_at)) / 1000)) });
}

function myAttempt(userId: string, quizId: string) {
  const a = S().attempts.find((x) => x.user_id === userId && x.quiz_id === quizId);
  if (a && a.status === "in_progress" && Date.now() >= Date.parse(a.deadline_at)) finalize(a, "timeout");
  return a;
}
const todaysQuiz = () => S().quizzes.find((q) => q.quiz_date === todayStr() && q.status === "published") ?? null;
const name = (id: string) => S().users.find((u) => u.user_id === id)?.display_name ?? "Unknown";
const page = <T,>(rows: T[], f: { limit?: number; offset?: number } = {}) => ({ total: rows.length, rows: rows.slice(f.offset ?? 0, (f.offset ?? 0) + (f.limit ?? 25)) });

function rankRows(rows: { user_id: string; points: number; correct_count: number; time_taken_seconds: number | null; last: string }[], me: string) {
  const sorted = [...rows].sort((a, b) => b.points - a.points || b.correct_count - a.correct_count || (a.time_taken_seconds ?? 0) - (b.time_taken_seconds ?? 0) || a.last.localeCompare(b.last));
  let prev: (typeof sorted)[number] | null = null;
  let prevRank = 0;
  return sorted.map((r, i) => {
    const tie = prev && prev.points === r.points && prev.correct_count === r.correct_count && (prev.time_taken_seconds ?? 0) === (r.time_taken_seconds ?? 0);
    const rank = tie ? prevRank : i + 1;
    prev = r; prevRank = rank;
    return { rank, display_name: name(r.user_id), points: r.points, correct_count: r.correct_count, time_taken_seconds: r.time_taken_seconds, is_me: r.user_id === me, user_id: r.user_id };
  });
}

function leaderboardRows(type: string, date: string, me: string) {
  const fin = S().attempts.filter((a) => a.status === "finalized");
  let list = fin;
  if (type === "daily") list = fin.filter((a) => a.quiz_date === date);
  if (type === "weekly") { const ws = weekStart(date); list = fin.filter((a) => a.quiz_date >= ws && a.quiz_date <= addDays(ws, 6)); }
  const by = new Map<string, { user_id: string; points: number; correct_count: number; time_taken_seconds: number | null; last: string }>();
  for (const a of list) {
    const r = by.get(a.user_id) ?? { user_id: a.user_id, points: 0, correct_count: 0, time_taken_seconds: type === "daily" ? a.time_taken_seconds : null, last: a.finalized_at! };
    r.points += a.score ?? 0; r.correct_count += a.correct_count ?? 0;
    if (a.finalized_at! > r.last) r.last = a.finalized_at!;
    by.set(a.user_id, r);
  }
  return { ws: type === "weekly" ? weekStart(date) : null, rows: rankRows([...by.values()], me) };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function demoRpc(fn: string, args: Record<string, any>, me: string): any {
  const s = S();
  const user = s.users.find((u) => u.user_id === me);
  const isAdmin = user?.role === "admin";
  const requireAdminRole = () => { if (!isAdmin) fail("DQ_FORBIDDEN"); };
  const log = (action: string, entity_type: string, entity_id: string | null, metadata: Record<string, unknown> = {}) =>
    s.audit.unshift({ id: s.audit.length + 1, created_at: iso(Date.now()), action, entity_type, entity_id, metadata, actor: user?.display_name ?? null });

  switch (fn) {
    case "get_my_profile": return user ? { user_id: user.user_id, display_name: user.display_name, role: user.role, account_status: user.account_status } : null;

    case "get_daily_quiz_state": {
      const q = todaysQuiz();
      const a = q ? myAttempt(me, q.id) : undefined;
      return {
        server_now: iso(Date.now()), ist_date: todayStr(), availability: q ? "open" : "none",
        quiz: q ? { id: q.id, title: q.title, description: q.description, quiz_date: q.quiz_date, starts_at: iso(istWallClockToDate(q.quiz_date, 6).getTime()), ends_at: iso(istWallClockToDate(addDays(q.quiz_date, 1)).getTime()), question_count: 10, duration_seconds: 300 } : null,
        attempt: a ? attemptInfo(a) : null,
      };
    }
    case "start_daily_attempt": {
      const q = todaysQuiz() ?? fail("DQ_QUIZ_NOT_OPEN");
      if (myAttempt(me, q!.id)) fail("DQ_INVALID_TRANSITION");
      const now = Date.now();
      const a: Attempt = { id: nextId(), user_id: me, quiz_id: q!.id, quiz_date: q!.quiz_date, status: "in_progress", finalization_type: null, started_at: iso(now), deadline_at: iso(now + 300000), finalized_at: null, answers: {}, score: null, correct_count: null, incorrect_count: null, unanswered_count: null, time_taken_seconds: null };
      s.attempts.push(a);
      return attemptInfo(a);
    }
    case "get_attempt_content": {
      const a = s.attempts.find((x) => x.id === args.p_attempt_id && x.user_id === me) ?? fail("DQ_ATTEMPT_NOT_FOUND");
      myAttempt(me, a!.quiz_id);
      const quiz = s.quizzes.find((q) => q.id === a!.quiz_id)!;
      return {
        attempt: attemptInfo(a!),
        questions: a!.status === "in_progress" ? quiz.question_ids.map((id, i) => { const q = s.questions.find((x) => x.id === id)!; return { id, order: i + 1, prompt: q.prompt, category: q.category_name, options: q.options }; }) : [],
        answers: a!.answers,
      };
    }
    case "save_attempt_answer": {
      const a = s.attempts.find((x) => x.id === args.p_attempt_id && x.user_id === me) ?? fail("DQ_ATTEMPT_NOT_FOUND");
      myAttempt(me, a!.quiz_id);
      if (a!.status === "finalized") return { saved: false, reason: a!.finalization_type === "timeout" ? "expired" : "finalized" };
      if (!s.quizzes.find((q) => q.id === a!.quiz_id)!.question_ids.includes(args.p_quiz_question_id)) fail("DQ_INVALID_QUESTION");
      if (args.p_selected === null) delete a!.answers[args.p_quiz_question_id]; else a!.answers[args.p_quiz_question_id] = args.p_selected;
      return { saved: true };
    }
    case "finalize_attempt": {
      const a = s.attempts.find((x) => x.id === args.p_attempt_id && x.user_id === me) ?? fail("DQ_ATTEMPT_NOT_FOUND");
      finalize(a!, Date.now() >= Date.parse(a!.deadline_at) ? "timeout" : "manual");
      return attemptInfo(a!);
    }
    case "get_my_quiz_review": {
      const a = s.attempts.find((x) => x.id === args.p_attempt_id && (x.user_id === me || isAdmin)) ?? fail("DQ_ATTEMPT_NOT_FOUND");
      myAttempt(a!.user_id, a!.quiz_id);
      if (a!.status !== "finalized") fail("DQ_NOT_FINALIZED");
      const quiz = s.quizzes.find((q) => q.id === a!.quiz_id)!;
      return {
        attempt: attemptInfo(a!), quiz: { id: quiz.id, title: quiz.title, quiz_date: quiz.quiz_date, ends_at: iso(istWallClockToDate(addDays(quiz.quiz_date, 1)).getTime()) }, revealed: true,
        questions: quiz.question_ids.map((id, i) => {
          const q = s.questions.find((x) => x.id === id)!;
          const sel = a!.answers[id] ?? null;
          return { id, order: i + 1, prompt: q.prompt, category: q.category_name, options: q.options, selected_option: sel, correct_index: q.correct_index, is_correct: sel === q.correct_index, explanation: q.explanation, source_reference: q.source_reference };
        }),
      };
    }
    case "get_leaderboard": {
      const type = args.p_type as string;
      const date = args.p_date || todayStr();
      const { ws, rows } = leaderboardRows(type, date, me);
      const limit = args.p_limit ?? 25, offset = args.p_offset ?? 0;
      const strip = ({ user_id: _u, ...r }: any) => r;
      const mine = rows.find((r) => r.is_me);
      return { type, period_start: type === "daily" ? date : ws, period_end: ws ? addDays(ws, 7) : null, total: rows.length, rows: rows.slice(offset, offset + limit).map(strip), me: mine ? strip(mine) : null };
    }
    case "get_my_dashboard_metrics": {
      const mine = s.attempts.filter((a) => a.user_id === me && a.status === "finalized").sort((a, b) => b.quiz_date.localeCompare(a.quiz_date));
      const tot = mine.reduce((n, a) => n + (a.score ?? 0), 0);
      const correct = mine.reduce((n, a) => n + (a.correct_count ?? 0), 0);
      const rk = (type: string) => { const r = leaderboardRows(type, todayStr(), me).rows.find((x) => x.is_me); return r ? { rank: r.rank, points: r.points } : null; };
      return {
        total_points: tot, quizzes_completed: mine.length, average_score: mine.length ? Math.round((tot / mine.length) * 10) / 10 : null,
        accuracy_percent: mine.length ? Math.round((correct / (mine.length * 10)) * 100) : null,
        streak: computeStreaks(mine.map((a) => a.quiz_date), todayStr()), daily_rank: rk("daily"), weekly_rank: rk("weekly"), alltime_rank: rk("alltime"),
        recent: mine.slice(0, 5).map((a) => ({ attempt_id: a.id, quiz_date: a.quiz_date, score: a.score, correct_count: a.correct_count })),
      };
    }
    case "get_my_official_activity": {
      const days = args.p_days ?? 14;
      return Array.from({ length: days }, (_, i) => {
        const date = addDays(todayStr(), -(days - 1 - i));
        const a = s.attempts.find((x) => x.user_id === me && x.quiz_date === date && x.status === "finalized");
        return { date, points: a?.score ?? 0, participated: !!a };
      });
    }
    case "get_my_quiz_history": {
      return s.attempts.filter((a) => a.user_id === me && (!args.p_before || a.quiz_date < args.p_before)).sort((a, b) => b.quiz_date.localeCompare(a.quiz_date)).slice(0, args.p_limit ?? 20).map((a) => {
        const q = s.quizzes.find((x) => x.id === a.quiz_id)!;
        return { attempt_id: a.id, quiz_date: a.quiz_date, title: q.title, status: a.status, finalization_type: a.finalization_type, score: a.score, correct_count: a.correct_count, incorrect_count: a.incorrect_count, unanswered_count: a.unanswered_count, points_awarded: a.score, time_taken_seconds: a.time_taken_seconds, finalized_at: a.finalized_at };
      });
    }
    case "get_my_quiz_calendar": {
      const prefix = `${args.p_year}-${String(args.p_month).padStart(2, "0")}-`;
      const today = todayStr();
      return s.quizzes.filter((q) => q.status === "published" && q.quiz_date.startsWith(prefix)).map((q) => {
        const a = s.attempts.find((x) => x.user_id === me && x.quiz_id === q.id);
        const state = a ? (a.status === "finalized" ? "completed" : "in_progress") : q.quiz_date < today ? "missed" : q.quiz_date === today ? "available" : "upcoming";
        return { date: q.quiz_date, attempt_id: a?.id ?? null, score: a?.score ?? null, state };
      });
    }
    case "get_my_notifications": {
      const items = s.notifications.filter((n) => n.user_id === me).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, args.p_limit ?? 50);
      return { unread: items.filter((n) => !n.read_at).length, items: items.map(({ user_id: _u, ...n }) => n) };
    }
    case "mark_my_notification_read": s.notifications.filter((n) => n.user_id === me && n.id === args.p_notification_id).forEach((n) => (n.read_at ??= iso(Date.now()))); return null;
    case "mark_all_my_notifications_read": s.notifications.filter((n) => n.user_id === me).forEach((n) => (n.read_at ??= iso(Date.now()))); return null;

    case "track_event": return null;
    case "admin_get_retention": {
      requireAdminRole();
      return { new_learners_28d: 8, d1_eligible: 8, d1_returned: 5, d7_eligible: 6, d7_returned: 4, active_quiz_learners_7d: 7, learners_4plus_days_7d: 3, avg_quiz_days_7d: 3.4 };
    }

    // ------------------------------------------------------------------ admin reads
    case "admin_get_overview": {
      requireAdminRole();
      const fin = s.attempts.filter((a) => a.status === "finalized");
      const today = todayStr();
      return {
        registered_users: s.users.length, active_users_7d: new Set(s.attempts.filter((a) => a.quiz_date >= addDays(today, -7)).map((a) => a.user_id)).size,
        live_quizzes: s.quizzes.filter((q) => q.status === "published" || q.status === "scheduled").length,
        question_bank_total: s.questions.length, questions_verified: s.questions.filter((q) => q.verification_status === "verified").length,
        attempts_started: s.attempts.length, attempts_finalized: fin.length, attempts_timed_out: fin.filter((a) => a.finalization_type === "timeout").length,
        average_score: fin.length ? Math.round(fin.reduce((n, a) => n + (a.score ?? 0), 0) / fin.length) : null, highest_score: fin.length ? Math.max(...fin.map((a) => a.score ?? 0)) : null,
        trend: Array.from({ length: 14 }, (_, i) => { const date = addDays(today, -(13 - i)); const at = s.attempts.filter((a) => a.quiz_date === date); return { date, started: at.length, finalized: at.filter((a) => a.status === "finalized").length }; }),
        upcoming: s.quizzes.filter((q) => q.quiz_date > today).map((q) => ({ id: q.id, title: q.title, quiz_date: q.quiz_date, status: q.status })),
        recent_activity: s.audit.slice(0, 5).map((a) => ({ action: a.action, entity_type: a.entity_type, created_at: a.created_at })),
      };
    }
    case "admin_get_analytics": {
      requireAdminRole();
      const days = args.p_days ?? 30, today = todayStr();
      const fin = s.attempts.filter((a) => a.status === "finalized");
      const scores = fin.map((a) => a.score ?? 0).sort((a, b) => a - b);
      const cat = new Map<string, { c: number; t: number }>();
      const qp = s.questions.slice(0, 10).map((q) => {
        const ans = fin.filter((a) => a.answers[q.id] !== undefined);
        const right = ans.filter((a) => a.answers[q.id] === q.correct_index).length;
        const c = cat.get(q.category_name) ?? { c: 0, t: 0 }; c.c += right; c.t += ans.length; cat.set(q.category_name, c);
        return { prompt: q.prompt, category: q.category_name, quiz_date: today, answered: ans.length, attempts: fin.length, correct_rate: ans.length ? Math.round((right / ans.length) * 100) : null };
      });
      return {
        days,
        participation: Array.from({ length: days }, (_, i) => { const date = addDays(today, -(days - 1 - i)); const at = s.attempts.filter((a) => a.quiz_date === date); const f = at.filter((a) => a.status === "finalized"); return { date, started: at.length, finalized: f.length, timed_out: f.filter((a) => a.finalization_type === "timeout").length, average_score: f.length ? Math.round(f.reduce((n, a) => n + (a.score ?? 0), 0) / f.length) : null }; }),
        registrations: s.users.map((u) => ({ date: u.created_at.slice(0, 10), count: 1 })).filter((r) => r.date >= addDays(today, -days)),
        score_distribution: Array.from({ length: 11 }, (_, i) => ({ score: i * 10, count: scores.filter((x) => x === i * 10).length })),
        median_score: scores.length ? scores[Math.floor(scores.length / 2)] : null,
        average_time_seconds: fin.length ? Math.round(fin.reduce((n, a) => n + (a.time_taken_seconds ?? 0), 0) / fin.length) : null,
        question_performance: qp, category_performance: [...cat].map(([category, v]) => ({ category, correct_rate: v.t ? Math.round((v.c / v.t) * 100) : null })),
      };
    }
    case "admin_get_attempts": {
      requireAdminRole();
      const rows = [...s.attempts].sort((a, b) => b.started_at.localeCompare(a.started_at)).map((a) => ({ id: a.id, display_name: name(a.user_id), quiz_date: a.quiz_date, status: a.status, finalization_type: a.finalization_type, score: a.score, correct_count: a.correct_count, incorrect_count: a.incorrect_count, unanswered_count: a.unanswered_count, time_taken_seconds: a.time_taken_seconds, started_at: a.started_at }));
      return page(rows, args.p_filters);
    }
    case "get_admin_audit_logs": {
      requireAdminRole();
      const f = args.p_filters ?? {};
      return page(s.audit.filter((a) => !f.action || a.action.startsWith(f.action)), f);
    }
    case "admin_get_categories": requireAdminRole(); return s.categories.map((c) => ({ ...c, question_count: s.questions.filter((q) => q.category_id === c.id).length }));
    case "get_admin_question_bank": {
      requireAdminRole();
      const f = args.p_filters ?? {};
      const rows = s.questions.filter((q) => (!f.q || q.prompt.toLowerCase().includes(String(f.q).toLowerCase())) && (!f.category_id || q.category_id === f.category_id) && (!f.difficulty || q.difficulty === f.difficulty) && (!f.status || q.verification_status === f.status))
        .map((q) => ({ id: q.id, category_name: q.category_name, prompt: q.prompt, difficulty: q.difficulty, verification_status: q.verification_status, source_reference: q.source_reference, version: q.version }));
      return page(rows, f);
    }
    case "admin_get_question": { requireAdminRole(); const q = s.questions.find((x) => x.id === args.p_id) ?? fail("DQ_NOT_FOUND"); return { ...q!, source_reference: q!.source_reference ?? "", source_published_on: q!.source_published_on ?? "", event_date: q!.event_date ?? "" }; }
    case "get_question_verification_queue": { requireAdminRole(); return page(s.questions.filter((q) => q.verification_status === "pending_verification"), args.p_filters); }
    case "admin_get_users": {
      requireAdminRole();
      const f = args.p_filters ?? {};
      const rows = s.users.filter((u) => !f.q || u.display_name.toLowerCase().includes(String(f.q).toLowerCase())).map((u) => {
        const at = s.attempts.filter((a) => a.user_id === u.user_id);
        return { ...u, attempts: at.length, total_points: at.reduce((n, a) => n + (a.score ?? 0), 0) };
      });
      return page(rows, f);
    }
    case "admin_get_quizzes": {
      requireAdminRole();
      return [...s.quizzes].sort((a, b) => b.quiz_date.localeCompare(a.quiz_date)).map((q) => { const at = s.attempts.filter((a) => a.quiz_id === q.id); return { id: q.id, title: q.title, quiz_date: q.quiz_date, status: q.status, question_count: q.question_ids.length, attempts_started: at.length, attempts_finalized: at.filter((a) => a.status === "finalized").length }; });
    }
    case "admin_get_quiz": {
      requireAdminRole();
      const q = s.quizzes.find((x) => x.id === args.p_quiz_id) ?? fail("DQ_NOT_FOUND");
      const errors: string[] = [];
      if (q!.question_ids.length !== 10) errors.push(`Select exactly 10 questions (currently ${q!.question_ids.length}).`);
      return {
        quiz: { id: q!.id, title: q!.title, description: q!.description, quiz_date: q!.quiz_date, status: q!.status, starts_at: iso(istWallClockToDate(q!.quiz_date, 6).getTime()), ends_at: iso(istWallClockToDate(addDays(q!.quiz_date, 1)).getTime()), points_per_correct: q!.points_per_correct, duration_seconds: q!.duration_seconds, reveal_policy: q!.reveal_policy },
        validation: { errors },
        questions: q!.question_ids.map((id, i) => { const x = s.questions.find((y) => y.id === id)!; return { question_id: id, order: i + 1, prompt: x.prompt, category: x.category_name, options: x.options, correct_index: x.correct_index, explanation: x.explanation, verification_status: x.verification_status, frozen: q!.status !== "draft" }; }),
      };
    }

    // ------------------------------------------------------------------ admin writes (in-memory)
    case "admin_save_category": {
      requireAdminRole();
      const ex = args.p_id ? s.categories.find((c) => c.id === args.p_id) : undefined;
      if (ex) Object.assign(ex, { name: args.p_name, description: args.p_description, is_active: args.p_is_active });
      else s.categories.push({ id: nextId(), name: args.p_name, slug: String(args.p_name).toLowerCase().replace(/\s+/g, "-"), description: args.p_description, is_active: args.p_is_active });
      log("category.save", "category", args.p_id ?? null);
      return null;
    }
    case "admin_save_question": {
      requireAdminRole();
      const p = args.p, cat = s.categories.find((c) => c.id === p.category_id);
      const fields = { category_id: p.category_id, category_name: cat?.name ?? "General", prompt: p.prompt, options: p.options, correct_index: p.correct_index, explanation: p.explanation, difficulty: p.difficulty, source_reference: p.source_reference || null, source_published_on: p.source_published_on || null, event_date: p.event_date || null };
      const ex = args.p_id ? s.questions.find((q) => q.id === args.p_id) : undefined;
      if (ex) { Object.assign(ex, fields, { version: ex.version + 1 }); }
      else s.questions.unshift({ id: nextId(), verification_status: "draft", version: 1, verification_notes: null, ...fields });
      log("question.save", "question", ex?.id ?? null);
      return null;
    }
    case "admin_set_question_status": {
      requireAdminRole();
      const q = s.questions.find((x) => x.id === args.p_id) ?? fail("DQ_NOT_FOUND");
      q!.verification_status = ({ submit: "pending_verification", withdraw: "draft", archive: "archived", restore: "draft" } as Record<string, string>)[args.p_action] ?? q!.verification_status;
      log(`question.${args.p_action}`, "question", q!.id);
      return null;
    }
    case "verify_question": {
      requireAdminRole();
      const q = s.questions.find((x) => x.id === args.p_id) ?? fail("DQ_NOT_FOUND");
      if (args.p_decision === "approve" && !q!.source_reference) fail("DQ_SOURCE_REQUIRED");
      q!.verification_status = args.p_decision === "approve" ? "verified" : "draft";
      q!.verification_notes = args.p_notes ?? null;
      log("question.verify", "question", q!.id, { decision: args.p_decision });
      return null;
    }
    case "admin_import_questions": {
      requireAdminRole();
      let inserted = 0;
      for (const r of args.p_rows as any[]) {
        const cat = s.categories.find((c) => c.name.toLowerCase() === String(r.category).toLowerCase()) ?? s.categories[0];
        s.questions.unshift({ id: nextId(), category_id: cat.id, category_name: cat.name, prompt: r.question, options: r.options, correct_index: r.correct_index, explanation: r.explanation, difficulty: r.difficulty || "medium", verification_status: "draft", source_reference: r.source_url, source_published_on: null, event_date: null, version: 1, verification_notes: null });
        inserted++;
      }
      log("question.import", "question", null, { inserted });
      return { ok: true, errors: [], inserted };
    }
    case "admin_save_quiz": {
      requireAdminRole();
      const ex = args.p_id ? s.quizzes.find((q) => q.id === args.p_id) : undefined;
      if (ex) { if (ex.status !== "draft") fail("DQ_QUIZ_LOCKED"); Object.assign(ex, { title: args.p_title, description: args.p_description, quiz_date: args.p_quiz_date }); log("quiz.save", "quiz", ex.id); return ex.id; }
      const id = nextId();
      s.quizzes.push({ id, title: args.p_title, description: args.p_description, quiz_date: args.p_quiz_date, status: "draft", points_per_correct: 10, duration_seconds: 300, reveal_policy: "after_submission", question_ids: [] });
      log("quiz.create", "quiz", id);
      return id;
    }
    case "admin_set_quiz_questions": {
      requireAdminRole();
      const q = s.quizzes.find((x) => x.id === args.p_quiz_id) ?? fail("DQ_NOT_FOUND");
      if (q!.status !== "draft") fail("DQ_QUIZ_LOCKED");
      q!.question_ids = args.p_question_ids; log("quiz.set_questions", "quiz", q!.id);
      return null;
    }
    case "publish_daily_quiz": {
      requireAdminRole();
      const q = s.quizzes.find((x) => x.id === args.p_quiz_id) ?? fail("DQ_NOT_FOUND");
      if (q!.question_ids.length !== 10) fail("DQ_PUBLICATION_INVALID");
      if (s.quizzes.some((o) => o.id !== q!.id && o.quiz_date === q!.quiz_date && o.status !== "draft" && o.status !== "archived")) fail("DQ_DATE_CONFLICT");
      q!.status = q!.quiz_date > todayStr() ? "scheduled" : "published";
      log("quiz.publish", "quiz", q!.id);
      return { status: q!.status };
    }
    case "admin_archive_quiz": { requireAdminRole(); const q = s.quizzes.find((x) => x.id === args.p_quiz_id) ?? fail("DQ_NOT_FOUND"); q!.status = "archived"; log("quiz.archive", "quiz", q!.id); return null; }
    case "admin_set_account_status": {
      requireAdminRole();
      const u = s.users.find((x) => x.user_id === args.p_user_id) ?? fail("DQ_NOT_FOUND");
      if (args.p_status === "suspended" && u!.role === "admin" && s.users.filter((x) => x.role === "admin" && x.account_status === "active").length <= 1) fail("DQ_LAST_ADMIN");
      u!.account_status = args.p_status; log("user.status_change", "user", u!.user_id, { status: args.p_status });
      return null;
    }
    case "admin_set_user_role": {
      requireAdminRole();
      const u = s.users.find((x) => x.user_id === args.p_user_id) ?? fail("DQ_NOT_FOUND");
      if (args.p_role === "learner" && u!.role === "admin" && s.users.filter((x) => x.role === "admin" && x.account_status === "active").length <= 1) fail("DQ_LAST_ADMIN");
      u!.role = args.p_role; log("user.role_change", "user", u!.user_id, { role: args.p_role });
      return null;
    }
  }
  throw new AppError("DQ_UNKNOWN", `Demo mode does not implement "${fn}".`);
}

export function demoUpdateDisplayName(userId: string, display_name: string) {
  const u = S().users.find((x) => x.user_id === userId);
  if (!u) return false;
  u.display_name = display_name;
  return true;
}
