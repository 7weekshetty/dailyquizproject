import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="public-main">
      <div className="panel error-page">
        <h1>Page not found</h1>
        <p className="muted">That page doesn&apos;t exist or may have moved. Let&apos;s get you back on track.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link className="primary-button" href="/dashboard">Go to dashboard</Link>
          <Link className="secondary-button" href="/">Home</Link>
        </div>
      </div>
    </main>
  );
}
