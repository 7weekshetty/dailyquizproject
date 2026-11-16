import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead } from "@/components/ui/ui";
import { QuestionForm, type CategoryOption } from "@/features/admin/forms";

export const metadata: Metadata = { title: "New question" };

export default async function NewQuestion() {
  const { supabase } = await requireAdmin();
  const cats = await rpc<CategoryOption[]>(supabase, "admin_get_categories");
  return (
    <>
      <PageHead title="New question" subtitle="Saved as an unverified draft. Add a source, submit it, then verify it before it can be used in a quiz." />
      <div className="panel" style={{ maxWidth: 760 }}><QuestionForm categories={cats} /></div>
    </>
  );
}
