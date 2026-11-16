import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, EmptyState } from "@/components/ui/ui";
import { verifyQuestion } from "@/features/admin/actions";

export const metadata: Metadata = { title: "Source verification" };

type Row = { id: string; category_name: string; prompt: string; options: string[]; correct_index: number; explanation: string; difficulty: string; source_reference: string | null; source_published_on: string | null; event_date: string | null; version: number };

export default async function VerificationPage() {
  const { supabase } = await requireAdmin();
  const q = await rpc<{ total: number; rows: Row[] }>(supabase, "get_question_verification_queue", { p_filters: { limit: 50 } });
  return (
    <>
      <PageHead title="Source verification" subtitle={`${q.total} awaiting review. Open the source and confirm the answer before approving.`} />
      {q.rows.length === 0 ? <div className="panel"><EmptyState title="Queue is empty">Questions appear here after they are submitted for verification.</EmptyState></div> : q.rows.map((r) => (
        <article key={r.id} className="panel" style={{ marginBottom: 16 }}>
          <p className="small muted">{r.category_name} · {r.difficulty}{r.event_date ? ` · event ${r.event_date}` : ""}</p>
          <h2>{r.prompt}</h2>
          <ol type="A">{r.options.map((o, i) => <li key={i} style={{ fontWeight: i === r.correct_index ? 700 : 400 }}>{o}{i === r.correct_index ? " ✓ correct" : ""}</li>)}</ol>
          <p><strong>Explanation:</strong> {r.explanation}</p>
          <p>{r.source_reference ? <a href={r.source_reference} target="_blank" rel="noopener noreferrer">Open source ({new URL(r.source_reference).hostname})</a> : <span className="badge danger">No source provided: cannot be approved</span>}</p>
          <form action={verifyQuestion}>
            <input type="hidden" name="id" value={r.id} />
            <div className="form-field"><label htmlFor={`n-${r.id}`}>Reviewer notes (optional)</label><input id={`n-${r.id}`} name="notes" maxLength={1000} /></div>
            <div className="row">
              <button className="primary-button" type="submit" name="decision" value="approve" disabled={!r.source_reference}>Approve (verified)</button>
              <button className="secondary-button" type="submit" name="decision" value="reject">Send back to draft</button>
            </div>
          </form>
        </article>
      ))}
    </>
  );
}
