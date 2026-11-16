import { AppShell } from "@/components/layout/AppShell";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireAdmin();
  return (
    <AppShell isAdmin displayName={profile.display_name}>
      {children}
    </AppShell>
  );
}
