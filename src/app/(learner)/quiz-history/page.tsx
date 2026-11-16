import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, EmptyState, StatusBadge } from "@/components/ui/ui";
import { formatQuizDate } from "@/lib/ist-date.mjs";
import type { HistoryRow } from "@/types";

export const metadata: Metadata = { title: "Quiz history" };
const PAGE = 20;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { before } = await searchParams;
  const { supabase } = await requireProfile();
  const safeBefore = before && /^\d{4}-\d{2}-\d{2}$/.test(before) ? before : null;
  const rows = await rpc<HistoryRow[]>(supabase, "get_my_quiz_history", { p_limit: PAGE, p_before: safeBefore });

  return (
    <>
      <PageHead title="Quiz history" subtitle="Your official daily quiz attempts." />
      {rows.length === 0 ? (
        <div className="panel"><EmptyState title="No attempts yet">Take today&apos;s quiz and your history will appear here.</EmptyState></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Quiz</th><th>Status</th><th className="num">Score</th><th className="num">Correct / Wrong / Skipped</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.attempt_id}>
                  <td className="nowrap">{formatQuizDate(r.quiz_date)}</td>
                  <td>{r.title}</td>
                  <td><StatusBadge status={r.status === "finalized" ? (r.finalization_type === "timeout" ? "timed out" : "finalized") : r.status} /></td>
                  <td className="num">{r.score ?? "—"}</td>
                  <td className="num">{r.status === "finalized" ? `${r.correct_count} / ${r.incorrect_count} / ${r.unanswered_count}` : "—"}</td>
                  <td>{r.status === "finalized" ? <Link href={`/results/${r.attempt_id}`}>Review</Link> : <Link href="/daily-quiz">Resume</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length === PAGE && (
        <p style={{ marginTop: 16 }}><Link className="secondary-button" href={`/quiz-history?before=${rows[rows.length - 1].quiz_date}`}>Older attempts</Link></p>
      )}
    </>
  );
}
