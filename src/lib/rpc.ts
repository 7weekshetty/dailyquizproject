import type { SupabaseClient } from "@supabase/supabase-js";
import { toAppError } from "./errors";

/** Call a database RPC and return its JSON result, converting failures into AppError. */
export async function rpc<T>(supabase: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}
