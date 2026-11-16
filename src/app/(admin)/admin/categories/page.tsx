import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead } from "@/components/ui/ui";
import { CategoryForm } from "@/features/admin/forms";

export const metadata: Metadata = { title: "Categories" };

type Cat = { id: string; name: string; slug: string; description: string | null; is_active: boolean; question_count: number };

export default async function CategoriesPage() {
  const { supabase } = await requireAdmin();
  const cats = await rpc<Cat[]>(supabase, "admin_get_categories");
  return (
    <>
      <PageHead title="Categories" subtitle="Add or rename categories without changing code. Inactive categories cannot be used for new questions." />
      <div className="grid cols-2">
        <section className="panel"><h2>Add a category</h2><CategoryForm /></section>
        <section className="panel">
          <h2>All categories ({cats.length})</h2>
          {cats.map((c) => (
            <details key={c.id} style={{ borderBottom: "1px solid var(--border)", padding: "8px 0" }}>
              <summary>{c.name} <span className="muted small">· {c.question_count} questions {c.is_active ? "" : "· inactive"}</span></summary>
              <div style={{ paddingTop: 12 }}><CategoryForm category={c} /></div>
            </details>
          ))}
        </section>
      </div>
    </>
  );
}
