import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { AppError } from "@/lib/errors";
import { PageHead } from "@/components/ui/ui";
import { QuestionForm, type CategoryOption, type QuestionDraft } from "@/features/admin/forms";

export const metadata: Metadata = { title: "Edit question" };

export default async function EditQuestion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { supabase } = await requireAdmin();
  const cats = await rpc<CategoryOption[]>(supabase, "admin_get_categories");
  let q: QuestionDraft & { verification_notes: string | null };
  try {
    q = await rpc(supabase, "admin_get_question", { p_id: id });
  } catch (e) {
    if (e instanceof AppError && e.code === "DQ_NOT_FOUND") notFound();
    throw e;
  }
  if (q.verification_status === "archived") notFound();
  return (
    <>
      <PageHead title="Edit question" subtitle={`Status: ${(q.verification_status ?? "").replaceAll("_", " ")}`} />
      {q.verification_notes && <div className="alert info">Reviewer notes: {q.verification_notes}</div>}
      <div className="panel" style={{ maxWidth: 760 }}><QuestionForm categories={cats} question={q} /></div>
    </>
  );
}
