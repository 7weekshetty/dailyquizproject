import type { Metadata } from "next";
import { Alert } from "@/components/ui/ui";

export const metadata: Metadata = { title: "Privacy notice" };

export default function Privacy() {
  return (
    <div className="stack">
      <h1>Privacy notice</h1>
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
        </ul>
        <p>We do not ask for your phone number, date of birth, school or location.</p>
      </div>
      <div className="panel">
        <h2>Who can see it</h2>
        <ul>
          <li>Other learners see only your display name, rank and points on leaderboards.</li>
          <li>Administrators can see attempts and results for operating the service, and their actions are logged.</li>
        </ul>
      </div>
      <div className="panel">
        <h2>Processors</h2>
        <p>The service uses Supabase (database and authentication) and Vercel (hosting). Data retention, deletion and the treatment of leaderboard history after account deletion are to be defined before launch.</p>
      </div>
    </div>
  );
}
