import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { PageHead, EmptyState } from "@/components/ui/ui";
import { markAllNotificationsRead, markNotificationRead } from "@/features/profiles/actions";
import { formatIst } from "@/lib/ist-date.mjs";
import type { NotificationItem } from "@/types";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const { supabase } = await requireProfile();
  const data = await rpc<{ unread: number; items: NotificationItem[] }>(supabase, "get_my_notifications", { p_limit: 50 });
  return (
    <>
      <PageHead title="Notifications" subtitle={data.unread ? `${data.unread} unread` : "You are all caught up."}>
        {data.unread > 0 && <form action={markAllNotificationsRead}><button className="secondary-button" type="submit">Mark all as read</button></form>}
      </PageHead>
      {data.items.length === 0 ? (
        <div className="panel"><EmptyState title="No notifications">We will tell you here when an attempt is scored automatically after time runs out.</EmptyState></div>
      ) : (
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {data.items.map((n) => (
            <li key={n.id} className="panel">
              <div className="row between">
                <h2 style={{ marginBottom: 4 }}>{n.title} {!n.read_at && <span className="badge warning">New</span>}</h2>
                <span className="small muted">{formatIst(n.created_at)}</span>
              </div>
              <p>{n.body}</p>
              <div className="row">
                {typeof n.metadata.attempt_id === "string" && <Link href={`/results/${n.metadata.attempt_id}`}>View results</Link>}
                {!n.read_at && <form action={markNotificationRead}><input type="hidden" name="id" value={n.id} /><button className="link-button" type="submit">Mark as read</button></form>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
