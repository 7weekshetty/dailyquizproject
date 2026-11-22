import type { Metadata } from "next";
import { Alert } from "@/components/ui/ui";

export const metadata: Metadata = { title: "Privacy notice" };

export default function Privacy() {
  return (
    <div className="stack">
      <h1>Privacy notice</h1>
      <p className="muted small">Last updated: 22 November 2026</p>
      <Alert kind="warning">
        This is a plain-language draft describing how the platform works technically. It has not had legal review and must be reviewed
        (including obligations under India&apos;s Digital Personal Data Protection Act, 2023 and any parental-consent requirements for
        users under 18) before public launch.
      </Alert>
      <div className="panel">
        <h2>What we collect</h2>
        <ul>
          <li>Your email address and password (stored by our authentication provider; we never see your password).</li>
          <li>A display name you choose. It appears on public leaderboards, so please do not use your full name or contact details.</li>
          <li>Your quiz attempts, answers, scores, points and timestamps.</li>
          <li>Optional: what you are preparing for (school exams, PUC / Class 11–12, college, competitive exams or just for fun), if you choose to tell us at sign-up. You can leave it blank.</li>
          <li>Simple activity records: the date you opened the app, started a quiz or submitted a quiz. We use these only to understand whether learners come back and how many days a week they take the quiz.</li>
        </ul>
        <p>We do not ask for your phone number, date of birth, school or location, and we do not record your device, browsing history or the pages you view.</p>
      </div>
      <div className="panel">
        <h2>How we use it</h2>
        <ul>
          <li>To run the daily quiz, score it fairly and show leaderboards.</li>
          <li>To show you your own history, streaks and progress.</li>
          <li>To improve the service, using combined totals such as &ldquo;how many new learners returned the next day&rdquo;. Administrators see these totals, not a list of your individual activity records.</li>
        </ul>
        <p>We do not sell your data and we do not show advertising.</p>
      </div>
      <div className="panel">
        <h2>Cookies</h2>
        <p>We use only the cookies needed to keep you signed in. There are no advertising or tracking cookies, and no third-party analytics scripts.</p>
      </div>
      <div className="panel">
        <h2>How long we keep it</h2>
        <p>Your activity records are deleted when your profile is deleted. There is no automatic expiry yet, and the account-deletion process, including how leaderboard history is treated afterwards, is still to be defined before launch.</p>
      </div>
      <div className="panel">
        <h2>Who can see it</h2>
        <ul>
          <li>Other learners see only your display name, rank and points on leaderboards.</li>
          <li>Administrators can see attempts and results for operating the service, and their actions are logged.</li>
          <li>Your optional &ldquo;what you are preparing for&rdquo; answer is not shown to other learners.</li>
        </ul>
      </div>
      <div className="panel">
        <h2>Processors</h2>
        <p>The service uses Supabase (database and authentication) and Vercel (hosting). Data retention, deletion and the treatment of leaderboard history after account deletion are to be defined before launch.</p>
      </div>
    </div>
  );
}
