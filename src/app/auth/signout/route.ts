import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

// POST only: sign-out must not be triggerable by a cross-site GET (link prefetch, image tag).
export async function POST(request: NextRequest) {
  const res = NextResponse.redirect(new URL("/", request.nextUrl.origin), { status: 303 });
  res.cookies.delete("dq_demo"); // offline demo session
  if (getSupabaseEnv() && !request.cookies.get("dq_demo")) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  return res;
}
