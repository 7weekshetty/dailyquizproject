"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpc } from "@/lib/rpc";
import { errorMessage } from "@/lib/errors";
import { getDemoUserId } from "@/lib/demo/session";
import { demoUpdateDisplayName } from "@/lib/demo/store";

export type SimpleState = { error?: string; message?: string } | undefined;

export async function updateDisplayName(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  const parsed = z.object({ display_name: z.string().trim().min(1, "Enter a display name").max(60, "At most 60 characters") }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const demoUser = await getDemoUserId();
  if (demoUser) {
    demoUpdateDisplayName(demoUser, parsed.data.display_name);
    revalidatePath("/", "layout");
    return { message: "Saved." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  // Column-level grant + RLS: a learner can only change display_name on their own row.
  const { data, error } = await supabase.from("profiles").update({ display_name: parsed.data.display_name }).eq("user_id", user.id).select("user_id");
  if (error || !data?.length) return { error: "Could not update your name. Please try again." };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function markNotificationRead(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await rpc(supabase, "mark_my_notification_read", { p_notification_id: id.data }).catch((e) => console.error(errorMessage(e)));
  revalidatePath("/notifications");
}

export async function markAllNotificationsRead() {
  const supabase = await createClient();
  await rpc(supabase, "mark_all_my_notifications_read").catch((e) => console.error(errorMessage(e)));
  revalidatePath("/notifications");
}
