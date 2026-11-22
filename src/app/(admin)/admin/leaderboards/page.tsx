import type { Metadata } from "next";
import { LeaderboardView } from "@/features/leaderboards/LeaderboardView";

export const metadata: Metadata = { title: "Leaderboards" };

export default function AdminLeaderboardsPage({ searchParams }: { searchParams: Promise<{ type?: string; date?: string; offset?: string }> }) {
  return <LeaderboardView basePath="/admin/leaderboards" searchParams={searchParams} />;
}
