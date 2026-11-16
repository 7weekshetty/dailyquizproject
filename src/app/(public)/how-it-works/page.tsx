import type { Metadata } from "next";

export const metadata: Metadata = { title: "How it works" };

export default function HowItWorks() {
  return (
    <div className="stack">
      <h1>How DailyQuiz works</h1>
      <div className="panel">
        <h2>The daily quiz</h2>
        <ul>
          <li>Exactly <strong>10 questions</strong>, each with four options and one correct answer.</li>
          <li><strong>5 minutes</strong> on a server-controlled timer. Refreshing or switching devices never resets it.</li>
          <li>The quiz opens at <strong>6:00 AM IST</strong> and closes at <strong>midnight IST</strong>. If you start close to midnight, your time ends at midnight.</li>
          <li><strong>One attempt</strong> per quiz. Starting uses it, even if you leave without answering.</li>
        </ul>
      </div>
      <div className="panel">
        <h2>Scoring</h2>
        <ul>
          <li><strong>+10</strong> for each correct answer. Wrong or unanswered questions score 0. There is no negative marking.</li>
          <li>The maximum is <strong>100</strong> points per quiz. Streaks are for motivation only and never add points.</li>
        </ul>
      </div>
      <div className="panel">
        <h2>Leaderboards</h2>
        <ul>
          <li><strong>Daily</strong>, <strong>Weekly</strong> (Monday to Sunday, IST) and <strong>All-Time</strong>.</li>
          <li>Equal results share a rank (for example 1, 2, 2, 4). Ties on the daily board are broken by faster time, then earlier submission.</li>
          <li>Only your display name, rank and points are shown to others.</li>
        </ul>
      </div>
    </div>
  );
}
