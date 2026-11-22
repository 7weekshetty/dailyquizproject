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

export default async function ResultsPage({ params, searchParams }: { params: Promise<{ attemptId: string }>; searchParams: Promise<{ show?: string }> }) {
  const { attemptId } = await params;
  const wrongOnly = (await searchParams).show === "wrong";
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
      <section className="score-hero" aria-label="Your score">
        <div className="score-big" aria-label={`${a.score} out of 100`}>{a.score}<span>/100</span></div>
        <div>
          <p className="score-msg">{(a.score ?? 0) >= 80 ? "Excellent work!" : (a.score ?? 0) >= 50 ? "Good effort. Keep the streak going." : "Every attempt teaches something. Review the answers below."}</p>
          <p className="muted small">{a.finalization_type === "timeout" ? "Time ran out, and your saved answers were scored." : "Submitted by you."}</p>
          <div className="row">
            <Link className="primary-button" href="/leaderboards">See leaderboards</Link>
            <Link className="secondary-button" href="/dashboard">Back to dashboard</Link>
          </div>
        </div>
      </section>
      <div className="grid cols-4" style={{ marginBottom: 24 }}>
        <StatCard label="Correct" value={a.correct_count ?? 0} />
        <StatCard label="Wrong" value={a.incorrect_count ?? 0} />
        <StatCard label="Unanswered" value={a.unanswered_count ?? 0} />
        <StatCard label="Time" value={`${Math.round(Number(a.time_taken_seconds ?? 0))}s`} hint="Server-recorded" />
      </div>

      {!review.revealed && <Alert kind="info">Answers and explanations for this quiz will be revealed after it closes at midnight IST.</Alert>}

      <nav className="q-markers" aria-label="Jump to a question">
        {review.questions.map((q) => (
          <a key={q.id} href={`#q-${q.order}`} className={q.selected_option === null ? "skip" : q.is_correct ? "ok" : "bad"} aria-label={`Question ${q.order}: ${q.selected_option === null ? "unanswered" : q.is_correct ? "correct" : "incorrect"}`}>{q.order}</a>
        ))}
      </nav>
      <nav className="tabs" aria-label="Filter questions">
        <Link href={`/results/${attemptId}`} aria-current={wrongOnly ? undefined : "page"}>All questions</Link>
        <Link href={`/results/${attemptId}?show=wrong`} aria-current={wrongOnly ? "page" : undefined}>Needs review</Link>
      </nav>
      {wrongOnly && review.questions.every((q) => q.is_correct) && <Alert kind="success">Nothing to review. Every answer was correct.</Alert>}

      {review.questions.filter((q) => !wrongOnly || !q.is_correct).map((q) => (
        <article key={q.id} className="panel" style={{ marginBottom: 16 }} aria-labelledby={`q-${q.order}`}>
          <div className="row between">
            <span className="small muted">Question {q.order}{q.category ? ` · ${q.category}` : ""}</span>
            <span className={`badge ${q.selected_option === null ? "" : q.is_correct ? "success" : "danger"}`}>
              {q.selected_option === null ? "Unanswered" : q.is_correct ? "Correct (+10)" : "Incorrect"}
            </span>
          </div>
          <h2 id={`q-${q.order}`} className="question-prompt">{q.prompt}</h2>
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
