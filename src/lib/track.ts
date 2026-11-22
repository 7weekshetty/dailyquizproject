import type { SupabaseClient } from "@supabase/supabase-js";
import { rpc } from "./rpc";

/** Best-effort product analytics (see migration 0008). Never blocks or breaks the page if it fails. */
export async function track(supabase: SupabaseClient, name: "app_open" | "quiz_start" | "quiz_submit") {
  try {
    await rpc(supabase, "track_event", { p_name: name });
  } catch {
    // analytics must never affect the learner experience
  }
}
