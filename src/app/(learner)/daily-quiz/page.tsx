import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, Alert } from "@/components/ui/ui";
import { QuizPlayer } from "@/components/quiz/QuizPlayer";
import { StartButton } from "@/components/quiz/StartButton";
import { formatIst, formatQuizDate } from "@/lib/ist-date.mjs";
import type { AttemptContent, DailyQuizState } from "@/types";

export const metadata: Metadata = { title: "Daily Quiz" };

export default async function DailyQuizPage() {
  const { supabase } = await requireProfile();
  const state = await rpc<DailyQuizState>(supabase, "get_daily_quiz_state");
  const a = state.attempt;

  // Live attempt: render the player with answer-free content straight from the database.
  if (a?.status === "in_progress") {
    const content = await rpc<AttemptContent>(supabase, "get_attempt_content", { p_attempt_id: a.attempt_id });
    if (content.attempt.status === "in_progress") {
      return (
        <>
          <PageHead title={state.quiz?.title ?? "Daily Quiz"} subtitle={state.quiz ? formatQuizDate(state.quiz.quiz_date) : undefined} />
          <QuizPlayer content={content} />
        </>
      );
    }
  }

  const fresh = a?.status === "in_progress" ? await rpc<DailyQuizState>(supabase, "get_daily_quiz_state") : state;
  const done = fresh.attempt?.status === "finalized" ? fresh.attempt : null;

  return (
    <>
      <PageHead title="Daily Quiz" subtitle={formatIst(fresh.server_now, { dateStyle: "full" }) + " (IST)"} />
      {fresh.availability === "none" && <Alert kind="info">No quiz has been published for today yet. Please check back later.</Alert>}
      {fresh.availability === "upcoming" && fresh.quiz && <Alert kind="info">{fresh.quiz.title} opens at {formatIst(fresh.quiz.starts_at, { timeStyle: "short" })} IST today.</Alert>}
      {fresh.availability === "closed" && <Alert kind="info">Today&apos;s quiz has closed. A new quiz opens at 6:00 AM IST on its date.</Alert>}

      {done && (
        <div className="panel">
          <h2>{done.finalization_type === "timeout" ? "Time ran out" : "Quiz submitted"}</h2>
          <p>Your score: <strong>{done.score}/100</strong> · {done.correct_count} correct · {done.incorrect_count} wrong · {done.unanswered_count} unanswered.</p>
          <p className="muted small">You have used your attempt for today&apos;s quiz.</p>
          <Link className="primary-button" href={`/results/${done.attempt_id}`}>View results &amp; explanations</Link>
        </div>
      )}

      {fresh.quiz && fresh.availability === "open" && !fresh.attempt && (
        <div className="panel stack">
          <h2>{fresh.quiz.title}</h2>
          {fresh.quiz.description && <p>{fresh.quiz.description}</p>}
          <ul>
            <li>10 questions · 5 minutes · +10 points per correct answer · no negative marking.</li>
            <li>The timer is controlled by the server and starts the moment you press Start.</li>
            <li><strong>You get one attempt.</strong> Leaving the page does not pause the timer or give you another try.</li>
            <li>Closes at midnight IST; if you start late, your time ends at midnight.</li>
          </ul>
          <StartButton />
        </div>
      )}
    </>
  );
}
