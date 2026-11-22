import type { Metadata } from "next";
import { requireProfile } from "@/lib/session";
import { PageHead, StatCard } from "@/components/ui/ui";
import { rpc } from "@/lib/rpc";
import type { DashboardMetrics } from "@/types";
import { ProfileForm } from "@/features/profiles/ProfileForm";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { profile, user, supabase } = await requireProfile();
  const m = await rpc<DashboardMetrics>(supabase, "get_my_dashboard_metrics").catch(() => null);
  return (
    <>
      <PageHead title="Profile" subtitle="Your name appears on leaderboards." />
      {m && (
        <section className="grid cols-4" aria-label="Your numbers" style={{ marginBottom: 24 }}>
          <StatCard label="Total points" value={m.total_points} accent />
          <StatCard label="Quizzes completed" value={m.quizzes_completed} />
          <StatCard label="Current streak" value={`${m.streak.current} day${m.streak.current === 1 ? "" : "s"}`} hint={`Longest: ${m.streak.longest}`} />
          <StatCard label="Accuracy" value={m.accuracy_percent === null ? "—" : `${m.accuracy_percent}%`} />
        </section>
      )}
      <div className="panel" style={{ maxWidth: 520 }}>
        <p className="muted small">Signed in as {user.email}</p>
        <ProfileForm displayName={profile.display_name} />
      </div>
    </>
  );
}
