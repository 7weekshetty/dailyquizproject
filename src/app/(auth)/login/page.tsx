import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/features/auth/AuthForms";
import { Alert } from "@/components/ui/ui";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <h1>Sign in</h1>
      {sp.error === "link" && <Alert kind="error">That link is invalid or has expired. Please try again.</Alert>}
      <LoginForm next={sp.next} />
      <p className="small" style={{ marginTop: 16 }}>New here? <Link href="/signup">Create an account</Link></p>
    </>
  );
}
