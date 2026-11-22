import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, StatCard, EmptyState, StatusBadge } from "@/components/ui/ui";
import { formatIst, formatQuizDate } from "@/lib/ist-date.mjs";

export const metadata: Metadata = { title: "Admin overview" };

type Overview = {
  registered_users: number; active_users_7d: number; live_quizzes: number; question_bank_total: number; questions_verified: number;
  attempts_started: number; attempts_finalized: number; attempts_timed_out: number; average_score: number | null; highest_score: number | null;
  trend: { date: string; started: number; finalized: number }[];
  upcoming: { id: string; title: string; quiz_date: string; status: string }[];
  recent_activity: { action: string; entity_type: string; created_at: string }[];
};

type Retention = {
  new_learners_28d: number; d1_eligible: number; d1_returned: number; d7_eligible: number; d7_returned: number;
  active_quiz_learners_7d: number; learners_4plus_days_7d: number; avg_quiz_days_7d: number | null;
};
const pct = (n: number, d: number) => (d === 0 ? "—" : `${Math.round((n / d) * 100)}%`);

export default async function AdminDashboard() {
  const { supabase } = await requireAdmin();
  const [o, ret] = await Promise.all([
    rpc<Overview>(supabase, "admin_get_overview"),
    rpc<Retention>(supabase, "admin_get_retention").catch(() => null),
  ]);
  const max = Math.max(1, ...o.trend.map((t) => t.started));
  return (
    <>
      <PageHead title="Admin overview" subtitle="All figures are calculated in the database." />
      <div className="grid cols-4">
        <StatCard label="Registered users" value={o.registered_users} />
        <StatCard label="Active users (7 days)" value={o.active_users_7d} hint="Started an attempt in the last 7 days" />
        <StatCard label="Live quizzes" value={o.live_quizzes} hint="Scheduled or published" />
        <StatCard label="Question bank" value={o.question_bank_total} hint={`${o.questions_verified} verified`} />
        <StatCard label="Attempts started" value={o.attempts_started} />
        <StatCard label="Finalized" value={o.attempts_finalized} />
        <StatCard label="Timed out" value={o.attempts_timed_out} hint="Finalized by the deadline" />
        <StatCard label="Average / highest score" value={o.average_score === null ? "—" : `${o.average_score} / ${o.highest_score}`} />
      </div>
      {ret && (
        <section aria-labelledby="habit-heading" style={{ marginTop: 24 }}>
          <h2 id="habit-heading">Habit and retention</h2>
          <p className="muted small">Goal: more learners finishing a quiz on 4 or more days a week. Based on learners who joined in the last 28 days.</p>
          <div className="grid cols-4">
            <StatCard label="Came back next day" value={pct(ret.d1_returned, ret.d1_eligible)} hint={`${ret.d1_returned} of ${ret.d1_eligible} learners`} accent />
            <StatCard label="Back within 7 days" value={pct(ret.d7_returned, ret.d7_eligible)} hint={`${ret.d7_returned} of ${ret.d7_eligible} learners`} />
            <StatCard label="Quiz days per week" value={ret.avg_quiz_days_7d ?? "—"} hint={`Average across ${ret.active_quiz_learners_7d} active learners`} />
            <StatCard label="4+ quiz days (7d)" value={ret.learners_4plus_days_7d} hint="Learners meeting the goal" />
          </div>
        </section>
      )}
      <div className="grid cols-2" style={{ marginTop: 24 }}>
        <section className="panel">
          <h2>Attempts started, last 14 days</h2>
          <div className="bars" role="img" aria-label={o.trend.map((t) => `${t.date}: ${t.started}`).join(", ")}>
            {o.trend.map((t) => <div key={t.date} className={`bar ${t.started ? "" : "zero"}`} style={{ height: `${(t.started / max) * 100}%` }} title={`${t.date}: ${t.started}`} />)}
          </div>
        </section>
        <section className="panel">
          <h2>Upcoming quizzes</h2>
          {o.upcoming.length === 0 ? <EmptyState title="Nothing scheduled">Create and publish a quiz in <Link href="/admin/quizzes">Quiz Studio</Link>.</EmptyState> : (
            <ul style={{ paddingLeft: 18 }}>{o.upcoming.map((u) => <li key={u.id}><Link href={`/admin/quizzes/${u.id}`}>{formatQuizDate(u.quiz_date)}</Link> {u.title} <StatusBadge status={u.status} /></li>)}</ul>
          )}
        </section>
      </div>
      <section className="panel" style={{ marginTop: 24 }}>
        <h2>Recent admin activity</h2>
        {o.recent_activity.length === 0 ? <p className="muted">No activity yet.</p> : (
          <ul style={{ paddingLeft: 18, margin: 0 }}>{o.recent_activity.map((a, i) => <li key={i}><code>{a.action}</code> · {formatIst(a.created_at)}</li>)}</ul>
        )}
      </section>
    </>
  );
}
