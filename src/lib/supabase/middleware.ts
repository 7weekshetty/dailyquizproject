import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

const PROTECTED = ["/dashboard", "/daily-quiz", "/results", "/quiz-history", "/calendar", "/leaderboards", "/notifications", "/profile", "/admin"];
const AUTH_PAGES = ["/login", "/signup", "/forgot-password"];

const matches = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(`${p}/`));

/** Refreshes the Supabase session cookie and gates protected routes. Role checks happen in the database, not here. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  // DEMO ONLY: offline demo session (NEXT_PUBLIC_DEMO_OFFLINE=true). Role checks still happen in the demo RPC layer.
  if (process.env.NEXT_PUBLIC_DEMO_OFFLINE === "true") {
    const demo = request.cookies.get("dq_demo")?.value;
    if (demo === "admin" || demo === "student") {
      if (matches(request.nextUrl.pathname, AUTH_PAGES)) {
        const url = request.nextUrl.clone();
        url.pathname = demo === "admin" ? "/admin/dashboard" : "/dashboard";
        url.search = "";
        return NextResponse.redirect(url);
      }
      return response;
    }
  }
  const env = getSupabaseEnv();
  if (!env) {
    // Fail CLOSED: with no auth backend configured, protected routes must never render.
    if (matches(request.nextUrl.pathname, PROTECTED)) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return response;
  }

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() validates the JWT with the Auth server; never trust getSession() alone on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;

  if (!user && matches(path, PROTECTED)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (user && matches(path, AUTH_PAGES)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}
