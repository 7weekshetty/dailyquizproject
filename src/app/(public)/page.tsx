import Link from "next/link";
import { BadgeCheck, CalendarClock, GraduationCap, LineChart, Scale, Trophy } from "lucide-react";

export default function Landing() {
  return (
    <>
      <section className="landing-hero">
        <span className="eyebrow">Daily learning habit</span>
        <h1>One Quiz. <span className="hl">Every Day.</span></h1>
        <p className="muted" style={{ fontSize: "1.1rem", maxWidth: 620 }}>
          Ten questions, five minutes, one attempt. Build a daily learning habit for school, college and competitive exams, and see how you rank fairly each day, week and all-time.
        </p>
        <div className="row">
          <Link className="primary-button" href="/signup">Create a free account</Link>
          <Link className="secondary-button" href="/how-it-works">How it works</Link>
        </div>
      </section>
      <section className="grid cols-2" aria-label="Highlights">
        <div className="panel feature interactive"><span className="icon" aria-hidden="true"><Scale size={22} /></span><h3>Fair by design</h3><p className="muted">The server keeps the clock and the score. Your device cannot change either.</p></div>
        <div className="panel feature interactive"><span className="icon" aria-hidden="true"><BadgeCheck size={22} /></span><h3>Checked content</h3><p className="muted">Questions are reviewed against a cited source before they can be published.</p></div>
        <div className="panel feature interactive"><span className="icon" aria-hidden="true"><LineChart size={22} /></span><h3>Learn from every attempt</h3><p className="muted">After you submit, see the correct answers with explanations and track your progress.</p></div>
        <div className="panel feature interactive"><span className="icon" aria-hidden="true"><CalendarClock size={22} /></span><h3>Opens 6:00 AM IST</h3><p className="muted">Each day&apos;s quiz is open from 6:00 AM until midnight, India time.</p></div>
        <div className="panel feature interactive"><span className="icon" aria-hidden="true"><Trophy size={22} /></span><h3>Daily, weekly and all-time ranks</h3><p className="muted">One attempt per quiz keeps every leaderboard honest, so your rank reflects what you know.</p></div>
        <div className="panel feature interactive"><span className="icon" aria-hidden="true"><GraduationCap size={22} /></span><h3>Built for every learner</h3><p className="muted">Ten questions in five minutes, for school, college and competitive exam preparation.</p></div>
      </section>
    </>
  );
}
