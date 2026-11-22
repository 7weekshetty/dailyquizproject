import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { rpc } from "@/lib/rpc";
import { getDemoUserId } from "@/lib/demo/session";

export type Profile = {
  user_id: string;
  display_name: string;
  role: "learner" | "admin";
  account_status: "active" | "suspended";
};

/** Authenticated user + database profile (role/status are database-authoritative). Redirects when signed out. */
export async function requireProfile() {
  const demoUser = await getDemoUserId();
  if (demoUser) {
    const supabase = await createClient();
    const profile = await rpc<Profile | null>(supabase, "get_my_profile");
    if (!profile) redirect("/login");
    return { supabase, user: { id: demoUser, email: `${profile.role === "admin" ? "demo.admin" : "demo.student"}@example.com` }, profile };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const profile = await rpc<Profile | null>(supabase, "get_my_profile");
  if (!profile) redirect("/login");
  return { supabase, user, profile };
}

export async function requireAdmin() {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "admin" || ctx.profile.account_status !== "active") redirect("/dashboard");
  return ctx;
}
