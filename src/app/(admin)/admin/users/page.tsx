import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, Pager, StatusBadge, EmptyState } from "@/components/ui/ui";
import { setAccountStatus, setUserRole } from "@/features/admin/actions";
import { formatIst } from "@/lib/ist-date.mjs";

export const metadata: Metadata = { title: "Users" };
const PAGE = 25;

type U = { user_id: string; display_name: string; role: string; account_status: string; created_at: string; attempts: number; total_points: number };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; offset?: string }> }) {
  const sp = await searchParams;
  const offset = Math.max(0, Number.parseInt(sp.offset ?? "0", 10) || 0);
  const { supabase, user } = await requireAdmin();
  const data = await rpc<{ total: number; rows: U[] }>(supabase, "admin_get_users", { p_filters: { q: sp.q || undefined, limit: PAGE, offset } });
  return (
    <>
      <PageHead title="Users" subtitle="Suspension and role changes are audited. The last active administrator is protected." />
      <form className="panel row" method="get" style={{ marginBottom: 16, alignItems: "flex-end" }}>
        <div className="form-field" style={{ margin: 0 }}><label htmlFor="q">Search by display name</label><input id="q" name="q" defaultValue={sp.q} /></div>
        <button className="secondary-button" type="submit">Search</button>
      </form>
      {data.rows.length === 0 ? <div className="panel"><EmptyState title="No users found" /></div> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Name</th><th>Role</th><th>Status</th><th className="num">Attempts</th><th className="num">Points</th><th>Joined</th><th>Actions</th></tr></thead>
          <tbody>{data.rows.map((u) => (
            <tr key={u.user_id}>
              <td>{u.display_name}{u.user_id === user.id && <span className="badge" style={{ marginLeft: 6 }}>you</span>}</td>
              <td>{u.role}</td><td><StatusBadge status={u.account_status} /></td>
              <td className="num">{u.attempts}</td><td className="num">{u.total_points}</td><td className="nowrap">{formatIst(u.created_at, { dateStyle: "medium" })}</td>
              <td><div className="row">
                <form action={setAccountStatus} className="inline-form"><input type="hidden" name="id" value={u.user_id} /><input type="hidden" name="status" value={u.account_status === "active" ? "suspended" : "active"} />
                  <button className="link-button" type="submit">{u.account_status === "active" ? "Suspend" : "Reactivate"}</button></form>
                <form action={setUserRole} className="inline-form"><input type="hidden" name="id" value={u.user_id} /><input type="hidden" name="role" value={u.role === "admin" ? "learner" : "admin"} />
                  <button className="link-button" type="submit">{u.role === "admin" ? "Make learner" : "Make admin"}</button></form>
              </div></td>
            </tr>
          ))}</tbody></table></div>
      )}
      <Pager basePath="/admin/users" params={{ q: sp.q }} offset={offset} limit={PAGE} total={data.total} />
    </>
  );
}
