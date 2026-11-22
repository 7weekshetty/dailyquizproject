import Link from "next/link";
import { Brand } from "@/components/ui/Brand";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-shell">
      <header className="public-header">
        <Brand flush />
        <nav aria-label="Public" className="row">
          <Link href="/how-it-works">How it works</Link>
          <ThemeToggle />
          <Link href="/login">Sign in</Link>
          <Link className="primary-button" href="/signup">Create account</Link>
        </nav>
      </header>
      <main id="main" className="public-main">{children}</main>
      <footer className="public-footer">
        <p>DailyQuiz by fundabuoy · <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
      </footer>
    </div>
  );
}
