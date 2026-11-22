import type { Metadata } from "next";
import { LeaderboardView } from "@/features/leaderboards/LeaderboardView";

export const metadata: Metadata = { title: "Leaderboards" };

export default function LeaderboardsPage({ searchParams }: { searchParams: Promise<{ type?: string; date?: string; offset?: string }> }) {
  return <LeaderboardView basePath="/leaderboards" searchParams={searchParams} />;
}
