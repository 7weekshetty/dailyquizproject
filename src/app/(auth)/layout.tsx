import { Brand } from "@/components/ui/Brand";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-shell">
      <header className="public-header">
        <Brand flush />
        <ThemeToggle />
      </header>
      <main id="main" className="public-main">
        <div className="panel auth-card">{children}</div>
      </main>
    </div>
  );
}
