import { AppShell } from "@/components/layout/AppShell";
import { requireProfile } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireProfile();
  if (profile.account_status === "suspended") {
    return (
      <main id="main" className="public-main">
        <div className="panel auth-card">
          <h1>Account suspended</h1>
          <p>This account is currently suspended, so quizzes and leaderboards are unavailable. If you think this is a mistake, please contact the DailyQuiz administrators.</p>
          <form action="/auth/signout" method="post"><button className="secondary-button" type="submit">Sign out</button></form>
        </div>
      </main>
    );
  }
  return (
    <AppShell isAdmin={profile.role === "admin"} displayName={profile.display_name}>
      {children}
    </AppShell>
  );
}
