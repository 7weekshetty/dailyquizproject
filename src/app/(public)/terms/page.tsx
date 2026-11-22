import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of use" };

export default function Terms() {
  return (
    <div className="stack">
      <h1>Terms of use</h1>
      <div className="panel">
        <h2>Fair play</h2>
        <ul>
          <li>Each person may keep one account and take one attempt per daily quiz.</li>
          <li>Do not share questions or answers while a quiz is open, and do not attempt to bypass the timer or the scoring.</li>
          <li>Accounts that abuse the service may be suspended.</li>
        </ul>
      </div>
      <div className="panel">
        <h2>Content</h2>
        <p>Quiz content is provided for learning. We aim for accuracy and cite sources, but we do not guarantee that content is error-free.</p>
      </div>
    </div>
  );
}
