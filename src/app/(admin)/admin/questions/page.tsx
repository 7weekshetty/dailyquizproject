import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, EmptyState, StatusBadge, Pager, Alert } from "@/components/ui/ui";
import { questionStatus } from "@/features/admin/actions";

export const metadata: Metadata = { title: "Question bank" };
const PAGE = 25;

type Row = { id: string; category_name: string; prompt: string; difficulty: string; verification_status: string; source_reference: string | null; version: number };
type Cat = { id: string; name: string };

export default async function QuestionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const offset = Math.max(0, Number.parseInt(sp.offset ?? "0", 10) || 0);
  const filters = { q: sp.q || undefined, category_id: sp.category || undefined, difficulty: sp.difficulty || undefined, status: sp.status || undefined, limit: PAGE, offset };
  const { supabase } = await requireAdmin();
  const [bank, cats] = await Promise.all([
    rpc<{ total: number; rows: Row[] }>(supabase, "get_admin_question_bank", { p_filters: filters }),
    rpc<Cat[]>(supabase, "admin_get_categories"),
  ]);

  return (
    <>
      <PageHead title="Question bank" subtitle={`${bank.total} question${bank.total === 1 ? "" : "s"}`}>
        <div className="row">
          <Link className="secondary-button" href="/admin/questions/import">Import CSV</Link>
          <Link className="primary-button" href="/admin/questions/new">New question</Link>
        </div>
      </PageHead>
      {sp.saved && <Alert kind="success">Question saved.</Alert>}
      <form className="panel row" method="get" style={{ marginBottom: 16, alignItems: "flex-end" }}>
        <div className="form-field" style={{ margin: 0 }}><label htmlFor="q">Search</label><input id="q" name="q" defaultValue={sp.q} /></div>
        <div className="form-field" style={{ margin: 0 }}><label htmlFor="category">Category</label>
          <select id="category" name="category" defaultValue={sp.category ?? ""}><option value="">All</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div className="form-field" style={{ margin: 0 }}><label htmlFor="difficulty">Difficulty</label>
          <select id="difficulty" name="difficulty" defaultValue={sp.difficulty ?? ""}><option value="">All</option><option>easy</option><option>medium</option><option>hard</option></select></div>
        <div className="form-field" style={{ margin: 0 }}><label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={sp.status ?? ""}><option value="">All</option><option value="draft">draft</option><option value="pending_verification">pending verification</option><option value="verified">verified</option><option value="archived">archived</option></select></div>
        <button className="secondary-button" type="submit">Filter</button>
      </form>
      {bank.rows.length === 0 ? <div className="panel"><EmptyState title="No questions match">Create a question or import a CSV.</EmptyState></div> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Question</th><th>Category</th><th>Level</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{bank.rows.map((r) => (
            <tr key={r.id}>
              <td style={{ maxWidth: 380 }}>{r.prompt}{!r.source_reference && <div className="small muted">No source yet</div>}</td>
              <td>{r.category_name}</td><td>{r.difficulty}</td><td><StatusBadge status={r.verification_status} /></td>
              <td>
                <div className="row">
                  {r.verification_status !== "archived" && <Link href={`/admin/questions/${r.id}`}>Edit</Link>}
                  {(["draft", "pending_verification", "archived"] as const).includes(r.verification_status as "draft") && (
                    <form action={questionStatus} className="inline-form"><input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="action" value={r.verification_status === "draft" ? "submit" : r.verification_status === "pending_verification" ? "withdraw" : "restore"} />
                      <button className="link-button" type="submit">{r.verification_status === "draft" ? "Submit for verification" : r.verification_status === "pending_verification" ? "Withdraw" : "Restore"}</button></form>
                  )}
                  {r.verification_status !== "archived" && (
                    <form action={questionStatus} className="inline-form"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value="archive" /><button className="link-button" type="submit">Archive</button></form>
                  )}
                </div>
              </td>
            </tr>
          ))}</tbody></table></div>
      )}
      <Pager basePath="/admin/questions" params={{ q: sp.q, category: sp.category, difficulty: sp.difficulty, status: sp.status }} offset={offset} limit={PAGE} total={bank.total} />
    </>
  );
}
