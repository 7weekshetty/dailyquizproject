import Link from "next/link";

export function PageHead({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="page-head row between">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function StatCard({ label, value, hint, accent }: { label: string; value: React.ReactNode; hint?: string; accent?: boolean }) {
  return (
    <div className={`stat-card${accent ? " accent" : ""}`}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Alert({ kind = "info", children }: { kind?: "error" | "success" | "info" | "warning"; children: React.ReactNode }) {
  return (
    <div className={`alert ${kind}`} role={kind === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Pager({ basePath, params, offset, limit, total }: { basePath: string; params: Record<string, string | undefined>; offset: number; limit: number; total: number }) {
  const href = (o: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    sp.set("offset", String(o));
    return `${basePath}?${sp.toString()}`;
  };
  if (total <= limit) return null;
  return (
    <nav className="row between" aria-label="Pagination" style={{ marginTop: 16 }}>
      {offset > 0 ? <Link className="secondary-button" href={href(Math.max(0, offset - limit))}>Previous</Link> : <span />}
      <span className="muted small">{offset + 1}–{Math.min(offset + limit, total)} of {total}</span>
      {offset + limit < total ? <Link className="secondary-button" href={href(offset + limit)}>Next</Link> : <span />}
    </nav>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const kind = ["verified", "published", "completed", "active", "finalized"].includes(status)
    ? "success"
    : ["pending_verification", "scheduled", "in_progress", "available"].includes(status)
      ? "warning"
      : ["suspended", "archived", "missed"].includes(status)
        ? "danger"
        : "";
  return <span className={`badge ${kind}`}>{status.replaceAll("_", " ")}</span>;
}
