"use client";

import Link from "next/link";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="public-main">
      <div className="panel error-page">
        <h1>Something went wrong</h1>
        <p className="muted">We couldn&apos;t load this page. Your quiz answers are saved on the server, so nothing you submitted has been lost.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="primary-button" type="button" onClick={() => reset()}>Try again</button>
          <Link className="secondary-button" href="/dashboard">Back to dashboard</Link>
        </div>
      </div>
    </main>
  );
}
