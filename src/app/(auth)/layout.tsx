import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-shell">
      <header className="public-header">
        <Link href="/" className="brand" style={{ marginBottom: 0 }}><strong>DailyQuiz</strong><span>by fundabuoy</span></Link>
      </header>
      <main id="main" className="public-main">
        <div className="panel auth-card">{children}</div>
      </main>
    </div>
  );
}
