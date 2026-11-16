import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, Pager, EmptyState } from "@/components/ui/ui";
import { formatIst } from "@/lib/ist-date.mjs";

export const metadata: Metadata = { title: "Audit logs" };
const PAGE = 50;
const GROUPS = ["", "quiz.", "question.", "category.", "user."];

type L = { id: number; created_at: string; action: string; entity_type: string; entity_id: string | null; metadata: Record<string, unknown>; actor: string | null };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; offset?: string }> }) {
  const sp = await searchParams;
  const action = GROUPS.includes(sp.action ?? "") ? sp.action || undefined : undefined;
  const offset = Math.max(0, Number.parseInt(sp.offset ?? "0", 10) || 0);
  const { supabase } = await requireAdmin();
  const data = await rpc<{ total: number; rows: L[] }>(supabase, "get_admin_audit_logs", { p_filters: { action, limit: PAGE, offset } });
  return (
    <>
      <PageHead title="Audit logs" subtitle="Append-only record of administrative actions." />
      <nav className="tabs" aria-label="Filter by area">
        {GROUPS.map((g) => <Link key={g} href={`/admin/audit-logs${g ? `?action=${g}` : ""}`} aria-current={(action ?? "") === g ? "page" : undefined}>{g ? g.replace(".", "") : "All"}</Link>)}
      </nav>
      {data.rows.length === 0 ? <div className="panel"><EmptyState title="No entries" /></div> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>When (IST)</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>{data.rows.map((l) => (
            <tr key={l.id}><td className="nowrap">{formatIst(l.created_at)}</td><td>{l.actor ?? "system"}</td><td><code>{l.action}</code></td>
              <td className="small">{l.entity_type}{l.entity_id ? ` · ${l.entity_id.slice(0, 8)}…` : ""}</td><td className="small"><code>{JSON.stringify(l.metadata)}</code></td></tr>
          ))}</tbody></table></div>
      )}
      <Pager basePath="/admin/audit-logs" params={{ action }} offset={offset} limit={PAGE} total={data.total} />
    </>
  );
}
