import type { Metadata } from "next";
import { requireProfile } from "@/lib/session";
import { PageHead } from "@/components/ui/ui";
import { ProfileForm } from "@/features/profiles/ProfileForm";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { profile, user } = await requireProfile();
  return (
    <>
      <PageHead title="Profile" />
      <div className="panel" style={{ maxWidth: 520 }}>
        <p className="muted small">Signed in as {user.email}</p>
        <ProfileForm displayName={profile.display_name} />
      </div>
    </>
  );
}
