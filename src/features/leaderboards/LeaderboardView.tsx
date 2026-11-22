import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, EmptyState, Pager, Alert } from "@/components/ui/ui";
import { formatQuizDate } from "@/lib/ist-date.mjs";
import type { Leaderboard } from "@/types";

const PAGE = 25;
const TYPES = [["daily", "Daily"], ["weekly", "Weekly"], ["alltime", "All-Time"]] as const;

/** Shared by the learner page (/leaderboards) and the admin page (/admin/leaderboards). */
export async function LeaderboardView({ basePath, searchParams }: { basePath: string; searchParams: Promise<{ type?: string; date?: string; offset?: string }> }) {
  const sp = await searchParams;
  const type = (TYPES.map((t) => t[0]) as string[]).includes(sp.type ?? "") ? (sp.type as "daily" | "weekly" | "alltime") : "daily";
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : null;
  const offset = Math.max(0, Number.parseInt(sp.offset ?? "0", 10) || 0);

  const { supabase } = await requireProfile();
  const lb = await rpc<Leaderboard>(supabase, "get_leaderboard", { p_type: type, p_date: date, p_limit: PAGE, p_offset: offset });
  const meOnPage = lb.rows.some((r) => r.is_me);

  const period =
    type === "daily" && lb.period_start ? formatQuizDate(lb.period_start)
    : type === "weekly" && lb.period_start && lb.period_end ? `${formatQuizDate(lb.period_start)} – Sunday (Mon 00:00 to Mon 00:00 IST)`
    : "All finalized official quizzes";

  return (
    <>
      <PageHead title="Leaderboards" subtitle={period} />
      <nav className="tabs" aria-label="Leaderboard type">
        {TYPES.map(([key, label]) => (
          <Link key={key} href={`${basePath}?type=${key}`} aria-current={key === type ? "page" : undefined}>{label}</Link>
        ))}
      </nav>

      {lb.me && !meOnPage && (
        <Alert kind="info">Your rank: <strong>#{lb.me.rank}</strong> with {lb.me.points} points.</Alert>
      )}

      {lb.rows.length === 0 ? (
        <div className="panel"><EmptyState title="No results yet">Rankings appear once people finish a quiz for this period.</EmptyState></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <caption className="sr-only">{type} leaderboard</caption>
            <thead>
              <tr><th scope="col">Rank</th><th scope="col">Name</th><th scope="col" className="num">Points</th><th scope="col" className="num">Correct</th>{type === "daily" && <th scope="col" className="num">Time</th>}</tr>
            </thead>
            <tbody>
              {lb.rows.map((r, i) => (
                <tr key={`${r.rank}-${i}`} className={r.is_me ? "me" : undefined}>
                  <td>{r.rank <= 3 ? <span className={`rank-medal rank-${r.rank}`} aria-label={`Rank ${r.rank}`}>{r.rank}</span> : <span className="rank-n">#{r.rank}</span>}</td>
                  <td>{r.display_name}{r.is_me && <span className="badge success" style={{ marginLeft: 8 }}>You</span>}</td>
                  <td className="num">{r.points}</td>
                  <td className="num">{r.correct_count}</td>
                  {type === "daily" && <td className="num">{r.time_taken_seconds === null ? "—" : `${Math.round(Number(r.time_taken_seconds))}s`}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager basePath={basePath} params={{ type, date: date ?? undefined }} offset={offset} limit={PAGE} total={lb.total} />
      <p className="small muted" style={{ marginTop: 16 }}>Equal results share a rank. Daily ties are broken by faster time, then earlier submission.</p>
    </>
  );
}
