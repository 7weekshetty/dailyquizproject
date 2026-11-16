import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "@/features/auth/AuthForms";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1>Create your account</h1>
      <SignupForm />
      <p className="small" style={{ marginTop: 16 }}>Already registered? <Link href="/login">Sign in</Link></p>
    </>
  );
}
