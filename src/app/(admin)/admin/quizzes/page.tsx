import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, EmptyState, StatusBadge } from "@/components/ui/ui";
import { formatQuizDate } from "@/lib/ist-date.mjs";

export const metadata: Metadata = { title: "Quiz Studio" };

type Row = { id: string; title: string; quiz_date: string; status: string; question_count: number; attempts_started: number; attempts_finalized: number };

export default async function QuizzesPage() {
  const { supabase } = await requireAdmin();
  const rows = await rpc<Row[]>(supabase, "admin_get_quizzes", { p_filters: { limit: 100 } });
  return (
    <>
      <PageHead title="Quiz Studio" subtitle="One live quiz per IST date. Publishing validates everything in the database.">
        <Link className="primary-button" href="/admin/quizzes/new">New quiz</Link>
      </PageHead>
      {rows.length === 0 ? <div className="panel"><EmptyState title="No quizzes yet">Create a draft, pick 10 verified questions, then publish.</EmptyState></div> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Date (IST)</th><th>Title</th><th>Status</th><th className="num">Questions</th><th className="num">Started / Finalized</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}><td className="nowrap">{formatQuizDate(r.quiz_date)}</td><td>{r.title}</td><td><StatusBadge status={r.status} /></td>
              <td className="num">{r.question_count}/10</td><td className="num">{r.attempts_started} / {r.attempts_finalized}</td>
              <td><Link href={`/admin/quizzes/${r.id}`}>Open</Link></td></tr>
          ))}</tbody></table></div>
      )}
    </>
  );
}
