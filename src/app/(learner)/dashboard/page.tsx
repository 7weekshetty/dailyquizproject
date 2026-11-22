import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { track } from "@/lib/track";
import { PageHead, StatCard, EmptyState, Alert } from "@/components/ui/ui";
import { formatIst, formatQuizDate, greetingBand } from "@/lib/ist-date.mjs";
import type { ActivityDay, DailyQuizState, DashboardMetrics } from "@/types";

export const metadata: Metadata = { title: "Dashboard" };

const rankText = (r: { rank: number } | null) => (r ? `#${r.rank}` : "—");

export default async function Dashboard() {
  const { supabase, profile } = await requireProfile();
  const [, state, metrics, activity] = await Promise.all([
    track(supabase, "app_open").then(() => null),
    rpc<DailyQuizState>(supabase, "get_daily_quiz_state"),
    rpc<DashboardMetrics>(supabase, "get_my_dashboard_metrics"),
    rpc<ActivityDay[]>(supabase, "get_my_official_activity", { p_days: 14 }),
  ]);
  const a = state.attempt;
  const maxPts = Math.max(10, ...activity.map((d) => d.points));

  return (
    <>
      <PageHead title={`Good ${greetingBand(new Date(state.server_now))}, ${profile.display_name}`} subtitle={formatIst(state.server_now, { dateStyle: "full" })} />

      <section className="hero-card" aria-labelledby="today-heading" style={{ marginBottom: 24 }}>
        <h2 id="today-heading">Today&apos;s Daily Quiz</h2>
        {state.availability === "none" && <p>No quiz has been published for today yet. Check back later.</p>}
        {state.availability === "upcoming" && state.quiz && <p>{state.quiz.title} opens at {formatIst(state.quiz.starts_at, { timeStyle: "short" })} IST.</p>}
        {state.availability === "closed" && <p>Today&apos;s quiz has closed.</p>}
        {state.quiz && state.availability === "open" && !a && (
          <>
            <p>{state.quiz.title}: 10 questions, 5 minutes, one attempt. You will see the rules before the timer starts.</p>
            <Link className="primary-button" href="/daily-quiz">Open today&apos;s quiz</Link>
          </>
        )}
        {a?.status === "in_progress" && (
          <>
            <p>You have an attempt in progress. Your original deadline still applies.</p>
            <Link className="secondary-button" href="/daily-quiz">Resume quiz</Link>
          </>
        )}
        {a?.status === "finalized" && (
          <>
            <p>You scored <strong>{a.score}/100</strong> ({a.correct_count} correct).</p>
            <Link className="secondary-button" href={`/results/${a.attempt_id}`}>Review answers</Link>
          </>
        )}
      </section>

      <section className="grid cols-4" aria-label="Your numbers">
        <StatCard label="Total points" value={metrics.total_points} accent />
        <StatCard label="Quizzes completed" value={metrics.quizzes_completed} />
        <StatCard label="Average score" value={metrics.average_score ?? "—"} hint={metrics.average_score === null ? "Complete a quiz to see this" : "out of 100"} />
        <StatCard label="Accuracy" value={metrics.accuracy_percent === null ? "—" : `${metrics.accuracy_percent}%`} />
        <StatCard label="Current streak" value={`${metrics.streak.current} day${metrics.streak.current === 1 ? "" : "s"}`} hint={`Longest: ${metrics.streak.longest}. Streaks never add points.`} />
        <StatCard label="Today's rank" value={rankText(metrics.daily_rank)} />
        <StatCard label="This week" value={rankText(metrics.weekly_rank)} />
        <StatCard label="All-time" value={rankText(metrics.alltime_rank)} />
      </section>

      <div className="grid cols-2" style={{ marginTop: 24 }}>
        <section className="panel" aria-labelledby="activity-heading">
          <h2 id="activity-heading">Last 14 days</h2>
          <div className="bars" role="img" aria-label={`Points per day over the last 14 days: ${activity.map((d) => `${d.date}: ${d.points}`).join(", ")}`}>
            {activity.map((d) => (
              <div key={d.date} className={`bar ${d.participated ? "" : "zero"}`} style={{ height: `${(d.points / maxPts) * 100}%` }} title={`${d.date}: ${d.participated ? d.points + " pts" : "no attempt"}`} />
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>Grey bars are days without an official attempt.</p>
        </section>
        <section className="panel" aria-labelledby="recent-heading">
          <h2 id="recent-heading">Recent quizzes</h2>
          {metrics.recent.length === 0 ? (
            <EmptyState title="No finished quizzes yet">Your results will appear here after your first attempt.</EmptyState>
          ) : (
            <ul style={{ paddingLeft: 18, margin: 0 }}>
              {metrics.recent.slice(0, 5).map((r) => (
                <li key={r.attempt_id}><Link href={`/results/${r.attempt_id}`}>{formatQuizDate(r.quiz_date)}</Link>: {r.score}/100</li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {state.availability === "open" && !a && <Alert kind="info">Remember: starting the quiz uses your one attempt for today.</Alert>}
    </>
  );
}
