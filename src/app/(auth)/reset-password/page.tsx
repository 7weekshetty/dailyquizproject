import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetForm } from "@/features/auth/AuthForms";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ResetPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?error=link");
  return (
    <>
      <h1>Choose a new password</h1>
      <ResetForm />
    </>
  );
}
