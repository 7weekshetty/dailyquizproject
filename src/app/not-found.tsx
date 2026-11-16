import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="public-main">
      <div className="panel auth-card">
        <h1>Page not found</h1>
        <p className="muted">The page you are looking for does not exist or you do not have access to it.</p>
        <Link className="primary-button" href="/">Go home</Link>
      </div>
    </main>
  );
}
