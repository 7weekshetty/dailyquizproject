import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, Pager, StatusBadge, EmptyState } from "@/components/ui/ui";
import { formatIst, formatQuizDate } from "@/lib/ist-date.mjs";

export const metadata: Metadata = { title: "Attempts" };
const PAGE = 25;

type A = { id: string; display_name: string; quiz_date: string; status: string; finalization_type: string | null; score: number | null; correct_count: number | null; incorrect_count: number | null; unanswered_count: number | null; time_taken_seconds: number | null; started_at: string };

export default async function AttemptsPage({ searchParams }: { searchParams: Promise<{ offset?: string }> }) {
  const sp = await searchParams;
  const offset = Math.max(0, Number.parseInt(sp.offset ?? "0", 10) || 0);
  const { supabase } = await requireAdmin();
  const data = await rpc<{ total: number; rows: A[] }>(supabase, "admin_get_attempts", { p_filters: { limit: PAGE, offset } });
  return (
    <>
      <PageHead title="Attempts and results" subtitle={`${data.total} official attempt${data.total === 1 ? "" : "s"}`} />
      {data.rows.length === 0 ? <div className="panel"><EmptyState title="No attempts yet" /></div> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Learner</th><th>Quiz date</th><th>State</th><th className="num">Score</th><th className="num">C / W / U</th><th className="num">Time</th><th>Started (IST)</th></tr></thead>
          <tbody>{data.rows.map((a) => (
            <tr key={a.id}><td>{a.display_name}</td><td className="nowrap">{formatQuizDate(a.quiz_date)}</td>
              <td><StatusBadge status={a.status === "finalized" ? (a.finalization_type === "timeout" ? "timed out" : "finalized") : a.status} /></td>
              <td className="num">{a.score ?? "—"}</td><td className="num">{a.status === "finalized" ? `${a.correct_count}/${a.incorrect_count}/${a.unanswered_count}` : "—"}</td>
              <td className="num">{a.time_taken_seconds === null ? "—" : `${Math.round(Number(a.time_taken_seconds))}s`}</td><td className="nowrap">{formatIst(a.started_at)}</td></tr>
          ))}</tbody></table></div>
      )}
      <Pager basePath="/admin/attempts" params={{}} offset={offset} limit={PAGE} total={data.total} />
    </>
  );
}
