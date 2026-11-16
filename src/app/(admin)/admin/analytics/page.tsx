import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, StatCard, EmptyState } from "@/components/ui/ui";
import { formatQuizDate } from "@/lib/ist-date.mjs";

export const metadata: Metadata = { title: "Analytics" };

type Analytics = {
  days: number;
  participation: { date: string; started: number; finalized: number; timed_out: number; average_score: number | null }[];
  registrations: { date: string; count: number }[];
  score_distribution: { score: number; count: number }[];
  median_score: number | null;
  average_time_seconds: number | null;
  question_performance: { prompt: string; category: string; quiz_date: string; answered: number; attempts: number; correct_rate: number | null }[];
  category_performance: { category: string; correct_rate: number | null }[];
};

export default async function AnalyticsPage() {
  const { supabase } = await requireAdmin();
  const a = await rpc<Analytics>(supabase, "admin_get_analytics", { p_days: 30 });
  const maxStarted = Math.max(1, ...a.participation.map((p) => p.started));
  const maxScore = Math.max(1, ...a.score_distribution.map((s) => s.count));
  const totalFinalized = a.score_distribution.reduce((n, s) => n + s.count, 0);
  const hasData = a.participation.some((p) => p.started > 0);

  return (
    <>
      <PageHead title="Analytics" subtitle="Last 30 IST days. A started attempt counts as completed only when finalized; timed-out attempts are finalized with their saved answers and included in score statistics." />
      <div className="grid cols-4">
        <StatCard label="Median score" value={a.median_score ?? "—"} />
        <StatCard label="Average time" value={a.average_time_seconds === null ? "—" : `${a.average_time_seconds}s`} />
        <StatCard label="Finalized attempts" value={totalFinalized} />
        <StatCard label="Registrations (30d)" value={a.registrations.reduce((n, r) => n + r.count, 0)} />
      </div>
      {!hasData && <div className="panel" style={{ marginTop: 24 }}><EmptyState title="No attempts in this period">Charts fill in as learners take quizzes.</EmptyState></div>}
      <div className="grid cols-2" style={{ marginTop: 24 }}>
        <section className="panel"><h2>Participation (attempts started)</h2>
          <div className="bars" role="img" aria-label={a.participation.map((p) => `${p.date}: ${p.started}`).join(", ")}>
            {a.participation.map((p) => <div key={p.date} className={`bar ${p.started ? "" : "zero"}`} style={{ height: `${(p.started / maxStarted) * 100}%` }} title={`${p.date}: ${p.started} started, ${p.finalized} finalized, ${p.timed_out} timed out`} />)}
          </div></section>
        <section className="panel"><h2>Score distribution</h2>
          <div className="bars" role="img" aria-label={a.score_distribution.map((s) => `${s.score}: ${s.count}`).join(", ")}>
            {a.score_distribution.map((s) => <div key={s.score} className={`bar ${s.count ? "" : "zero"}`} style={{ height: `${(s.count / maxScore) * 100}%` }} title={`${s.score} pts: ${s.count}`} />)}
          </div>
          <p className="small muted">Left to right: 0, 10, … 100 points.</p></section>
      </div>
      <section className="panel" style={{ marginTop: 24 }}><h2>Category performance (correct-answer rate)</h2>
        {a.category_performance.length === 0 ? <p className="muted">No data yet.</p> : (
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Category</th><th className="num">Correct rate</th></tr></thead>
            <tbody>{a.category_performance.map((c) => <tr key={c.category}><td>{c.category}</td><td className="num">{c.correct_rate === null ? "—" : `${c.correct_rate}%`}</td></tr>)}</tbody></table></div>
        )}</section>
      <section className="panel" style={{ marginTop: 24 }}><h2>Question performance</h2>
        {a.question_performance.length === 0 ? <p className="muted">No published quizzes yet.</p> : (
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Quiz date</th><th>Question</th><th className="num">Correct rate</th><th className="num">Finalized attempts</th></tr></thead>
            <tbody>{a.question_performance.map((q, i) => <tr key={i}><td className="nowrap">{formatQuizDate(q.quiz_date)}</td><td>{q.prompt}</td><td className="num">{q.correct_rate === null ? "—" : `${q.correct_rate}%`}</td><td className="num">{q.attempts}</td></tr>)}</tbody></table></div>
        )}</section>
    </>
  );
}
