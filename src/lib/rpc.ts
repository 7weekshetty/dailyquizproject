import type { SupabaseClient } from "@supabase/supabase-js";
import { toAppError } from "./errors";
import { demoRpc } from "./demo/store";
import { isDemoClient } from "./demo/session";

/** Call a database RPC and return its JSON result, converting failures into AppError. */
export async function rpc<T>(supabase: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (isDemoClient(supabase)) return demoRpc(fn, args, supabase.userId) as T; // offline demo mode
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}
