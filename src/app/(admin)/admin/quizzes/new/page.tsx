import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { PageHead } from "@/components/ui/ui";
import { QuizMetaForm } from "@/features/admin/forms";

export const metadata: Metadata = { title: "New quiz" };

export default async function NewQuiz() {
  await requireAdmin();
  return (
    <>
      <PageHead title="New quiz" subtitle="Create the draft, then choose exactly 10 verified questions." />
      <div className="panel" style={{ maxWidth: 560 }}><QuizMetaForm /></div>
    </>
  );
}
