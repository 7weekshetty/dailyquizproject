"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="public-main">
      <div className="panel auth-card" role="alert">
        <h1>Something went wrong</h1>
        <p className="muted">We could not load this page. Your quiz progress is saved on the server. Please try again.</p>
        <button className="primary-button" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
