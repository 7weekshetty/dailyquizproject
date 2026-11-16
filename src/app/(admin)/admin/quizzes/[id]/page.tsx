import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { AppError } from "@/lib/errors";
import { PageHead, StatusBadge, Alert } from "@/components/ui/ui";
import { PublishControls, QuizMetaForm, QuizQuestionPicker, type PickQuestion } from "@/features/admin/forms";
import { formatIst } from "@/lib/ist-date.mjs";

export const metadata: Metadata = { title: "Edit quiz" };

type Quiz = {
  quiz: { id: string; title: string; description: string | null; quiz_date: string; status: string; starts_at: string; ends_at: string; points_per_correct: number; duration_seconds: number; reveal_policy: string };
  validation: { errors: string[] };
  questions: { question_id: string; order: number; prompt: string; category: string; options: string[]; correct_index: number; explanation: string; verification_status: string; frozen: boolean }[];
};

export default async function QuizEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { supabase } = await requireAdmin();
  let data: Quiz;
  try {
    data = await rpc<Quiz>(supabase, "admin_get_quiz", { p_quiz_id: id });
  } catch (e) {
    if (e instanceof AppError && e.code === "DQ_NOT_FOUND") notFound();
    throw e;
  }
  const { quiz } = data;
  const locked = quiz.status !== "draft";
  const verified = locked ? null : await rpc<{ rows: (PickQuestion & { category_name: string })[] }>(supabase, "get_admin_question_bank", { p_filters: { status: "verified", limit: 100 } });
  const errors = data.validation.errors;

  return (
    <>
      <PageHead title={quiz.title} subtitle={`Opens ${formatIst(quiz.starts_at)} · closes ${formatIst(quiz.ends_at)} (IST)`}>
        <StatusBadge status={quiz.status} />
      </PageHead>
      {locked && <Alert kind="info">This quiz is {quiz.status}. Its questions, date and scoring are frozen so past results stay reproducible.</Alert>}

      <div className="grid cols-2" style={{ marginBottom: 24 }}>
        <section className="panel"><h2>Details</h2><QuizMetaForm quiz={quiz} locked={locked} /></section>
        <section className="panel">
          <h2>Publication readiness</h2>
          {locked ? <p className="muted">Already {quiz.status}.</p> : errors.length === 0 ? <Alert kind="success">Ready to publish.</Alert> : (
            <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          )}
          <p className="small muted">Scoring: +{quiz.points_per_correct} per correct answer · {quiz.duration_seconds / 60} minutes · answers revealed {quiz.reveal_policy.replaceAll("_", " ")}.</p>
          <PublishControls quizId={quiz.id} status={quiz.status} ready={errors.length === 0} />
        </section>
      </div>

      <QuizQuestionPicker
        quizId={quiz.id}
        locked={locked}
        initial={data.questions.map((q) => ({ id: q.question_id, prompt: q.prompt, category_name: q.category }))}
        available={verified?.rows ?? []}
      />

      {locked && (
        <section className="panel" style={{ marginTop: 24 }}>
          <h2>Question preview with answer key</h2>
          {data.questions.map((q) => (
            <div key={q.question_id} style={{ marginBottom: 12 }}>
              <strong>{q.order}. {q.prompt}</strong>
              <ol type="A" className="small">{q.options.map((o, i) => <li key={i} style={{ fontWeight: i === q.correct_index ? 700 : 400 }}>{o}{i === q.correct_index ? " ✓" : ""}</li>)}</ol>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
