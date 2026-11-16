import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead } from "@/components/ui/ui";
import { istDateString, monthGrid } from "@/lib/ist-date.mjs";
import type { CalendarDay } from "@/types";

export const metadata: Metadata = { title: "Calendar" };

const LABEL: Record<CalendarDay["state"], string> = { completed: "Completed", in_progress: "In progress", missed: "Missed", available: "Open now", upcoming: "Upcoming" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ y?: string; m?: string }> }) {
  const sp = await searchParams;
  const today = istDateString(new Date());
  const year = Number(sp.y) || Number(today.slice(0, 4));
  const month = Number(sp.m) || Number(today.slice(5, 7));
  const valid = Number.isInteger(year) && year >= 2000 && year <= 2200 && month >= 1 && month <= 12;
  const [y, m] = valid ? [year, month] : [Number(today.slice(0, 4)), Number(today.slice(5, 7))];

  const { supabase } = await requireProfile();
  const days = await rpc<CalendarDay[]>(supabase, "get_my_quiz_calendar", { p_year: y, p_month: m });
  const byDate = new Map(days.map((d) => [d.date, d]));
  const grid = monthGrid(y, m);
  const prev = m === 1 ? [y - 1, 12] : [y, m - 1];
  const next = m === 12 ? [y + 1, 1] : [y, m + 1];
  const title = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));

  return (
    <>
      <PageHead title="Calendar" subtitle="Your official participation by quiz date (IST).">
        <div className="row">
          <Link className="secondary-button" href={`/calendar?y=${prev[0]}&m=${prev[1]}`} aria-label="Previous month">‹</Link>
          <strong>{title}</strong>
          <Link className="secondary-button" href={`/calendar?y=${next[0]}&m=${next[1]}`} aria-label="Next month">›</Link>
        </div>
      </PageHead>
      <div className="panel">
        <div className="calendar" role="grid" aria-label={title}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="dow" role="columnheader">{d}</div>)}
          {Array.from({ length: grid.leadingBlanks }, (_, i) => <div key={`b${i}`} className="day blank" />)}
          {grid.days.map((date) => {
            const info = byDate.get(date);
            const dayNum = Number(date.slice(8));
            const content = (
              <>
                <strong>{dayNum}</strong>
                {info && <span className="state">{LABEL[info.state]}{info.score !== null ? ` · ${info.score}` : ""}</span>}
              </>
            );
            return info?.attempt_id && info.state === "completed" ? (
              <Link key={date} href={`/results/${info.attempt_id}`} className={`day ${info.state}`} style={{ textDecoration: "none", color: "inherit" }}>{content}</Link>
            ) : (
              <div key={date} className={`day ${info?.state ?? ""}`}>{content}</div>
            );
          })}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>Days without a quiz are left blank.</p>
      </div>
    </>
  );
}
