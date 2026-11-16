import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead } from "@/components/ui/ui";
import { ImportForm } from "@/features/admin/forms";

export const metadata: Metadata = { title: "Import questions" };

export default async function ImportPage() {
  const { supabase } = await requireAdmin();
  const cats = await rpc<{ name: string; is_active: boolean }[]>(supabase, "admin_get_categories");
  return (
    <>
      <PageHead title="Import questions (CSV)" />
      <ImportForm categoryNames={cats.filter((c) => c.is_active).map((c) => c.name)} />
    </>
  );
}
