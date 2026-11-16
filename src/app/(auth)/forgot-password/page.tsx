import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "@/features/auth/AuthForms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <>
      <h1>Reset your password</h1>
      <ForgotForm />
      <p className="small" style={{ marginTop: 16 }}><Link href="/login">Back to sign in</Link></p>
    </>
  );
}
