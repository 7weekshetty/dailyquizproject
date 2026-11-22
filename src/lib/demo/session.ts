// DEMO ONLY: cookie-based fake session for the offline demo (NEXT_PUBLIC_DEMO_OFFLINE=true).
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_ADMIN_ID, DEMO_COOKIE, DEMO_STUDENT_ID, demoEnabled } from "./store";

export const DEMO_ACCOUNTS = [
  { label: "Administrator", email: "demo.admin@example.com", password: "Demo@12345", role: "admin", id: DEMO_ADMIN_ID },
  { label: "Student", email: "demo.student@example.com", password: "Demo@12345", role: "student", id: DEMO_STUDENT_ID },
] as const;

export function matchDemoLogin(email: string, password: string) {
  return DEMO_ACCOUNTS.find((a) => a.email === email && a.password === password) ?? null;
}

export async function getDemoUserId(): Promise<string | null> {
  if (!demoEnabled()) return null;
  const v = (await cookies()).get(DEMO_COOKIE)?.value;
  return DEMO_ACCOUNTS.find((a) => a.role === v)?.id ?? null;
}

export type DemoClient = { __demo: true; userId: string };
export const isDemoClient = (c: unknown): c is DemoClient => !!c && typeof c === "object" && (c as DemoClient).__demo === true;
export const asClient = (userId: string) => ({ __demo: true, userId }) as unknown as SupabaseClient;
