import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { AppError } from "@/lib/errors";
import { PageHead, StatCard, Alert } from "@/components/ui/ui";
import { formatIst, formatQuizDate } from "@/lib/ist-date.mjs";
import type { Review } from "@/types";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  if (!z.string().uuid().safeParse(attemptId).success) notFound();
  const { supabase } = await requireProfile();

  let review: Review;
  try {
    review = await rpc<Review>(supabase, "get_my_quiz_review", { p_attempt_id: attemptId });
  } catch (e) {
    if (e instanceof AppError && e.code === "DQ_NOT_FINALIZED") {
      return <Alert kind="info">This attempt is still in progress. <Link href="/daily-quiz">Return to the quiz</Link>.</Alert>;
    }
    if (e instanceof AppError && e.code === "DQ_ATTEMPT_NOT_FOUND") notFound();
    throw e;
  }
  const a = review.attempt;

  return (
    <>
      <PageHead title={review.quiz.title} subtitle={`${formatQuizDate(review.quiz.quiz_date)} · submitted ${a.finalized_at ? formatIst(a.finalized_at) : ""}`} />
      <div className="grid cols-4" style={{ marginBottom: 24 }}>
        <StatCard label="Score" value={`${a.score}/100`} hint={a.finalization_type === "timeout" ? "Time ran out" : "Submitted by you"} />
        <StatCard label="Correct" value={a.correct_count ?? 0} />
        <StatCard label="Wrong" value={a.incorrect_count ?? 0} />
        <StatCard label="Unanswered" value={a.unanswered_count ?? 0} />
        <StatCard label="Time" value={`${Math.round(Number(a.time_taken_seconds ?? 0))}s`} hint="Server-recorded" />
      </div>

      {!review.revealed && <Alert kind="info">Answers and explanations for this quiz will be revealed after it closes at midnight IST.</Alert>}

      {review.questions.map((q) => (
        <article key={q.id} className="panel" style={{ marginBottom: 16 }} aria-labelledby={`q-${q.order}`}>
          <div className="row between">
            <span className="small muted">Question {q.order}{q.category ? ` · ${q.category}` : ""}</span>
            <span className={`badge ${q.selected_option === null ? "" : q.is_correct ? "success" : "danger"}`}>
              {q.selected_option === null ? "Unanswered" : q.is_correct ? "Correct (+10)" : "Incorrect"}
            </span>
          </div>
          <h2 id={`q-${q.order}`}>{q.prompt}</h2>
          <ul className="options">
            {q.options.map((text, i) => {
              const isCorrect = i === q.correct_index;
              const isChosen = i === q.selected_option;
              return (
                <li key={i} className={`option ${isCorrect ? "correct" : isChosen ? "wrong" : ""}`}>
                  <span className="letter" aria-hidden="true">{"ABCD"[i]}</span>
                  <span>
                    {text}
                    {isCorrect && <strong> — correct answer</strong>}
                    {isChosen && !isCorrect && <strong> — your answer</strong>}
                    {isChosen && isCorrect && <strong> — your answer</strong>}
                  </span>
                </li>
              );
            })}
          </ul>
          <p><strong>Explanation:</strong> {q.explanation}</p>
          {q.source_reference && <p className="small"><a href={q.source_reference} target="_blank" rel="noopener noreferrer">Source</a></p>}
        </article>
      ))}
      <Link className="secondary-button" href="/leaderboards">See leaderboards</Link>
    </>
  );
}
