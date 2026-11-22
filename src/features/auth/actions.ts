"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { cookies } from "next/headers";
import { matchDemoLogin } from "@/lib/demo/session";
import { DEMO_COOKIE, demoEnabled } from "@/lib/demo/store";

export type FormState = { error?: string; message?: string; fieldErrors?: Record<string, string> } | undefined;

const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
const password = z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters");

async function origin() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || (host ? `${proto}://${host}` : "http://localhost:3000");
}

function fieldErrors(error: z.ZodError): FormState {
  const fe: Record<string, string> = {};
  for (const issue of error.issues) fe[String(issue.path[0])] ??= issue.message;
  return { fieldErrors: fe };
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password") }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  // DEMO ONLY: offline demo accounts sign in without contacting Supabase.
  const demo = demoEnabled() ? matchDemoLogin(parsed.data.email, parsed.data.password) : null;
  if (demo) {
    (await cookies()).set(DEMO_COOKIE, demo.role, { httpOnly: true, sameSite: "lax", path: "/" });
    const next = String(formData.get("next") ?? "");
    redirect(next ? safeNext(next) : demo.role === "admin" ? "/admin/dashboard" : "/dashboard");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Incorrect email or password, or the email is not verified yet." };
  redirect(safeNext(String(formData.get("next") ?? "")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ email, password, display_name: z.string().trim().min(1, "Enter a display name").max(60, "At most 60 characters"), preparing_for: z.enum(["school", "puc", "college", "competitive", "fun"]).optional().catch(undefined) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { display_name: parsed.data.display_name, preparing_for: parsed.data.preparing_for ?? null }, emailRedirectTo: `${await origin()}/auth/callback` },
  });
  if (error) return { error: "We could not create that account. If you already registered, try signing in or resetting your password." };
  if (data.session) redirect("/dashboard");
  return { message: "Account created. Check your email for a verification link, then sign in." };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ email }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${await origin()}/auth/callback?next=/reset-password` });
  // Same response whether or not the account exists (no account enumeration).
  return { message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Could not update the password. The reset link may have expired; request a new one." };
  redirect("/dashboard");
}
