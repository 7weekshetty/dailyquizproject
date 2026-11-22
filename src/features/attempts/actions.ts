"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpc } from "@/lib/rpc";
import { AppError, errorMessage } from "@/lib/errors";
import { track } from "@/lib/track";
import type { AttemptInfo } from "@/types";

const uuid = z.string().uuid();

export type StartState = { error?: string } | undefined;

/** Start (or resume) today's official attempt. All rules (window, one attempt, deadline) are enforced by the database. */
export async function startAttempt(_prev: StartState): Promise<StartState> {
  try {
    const supabase = await createClient();
    await rpc<AttemptInfo>(supabase, "start_daily_attempt");
    await track(supabase, "quiz_start");
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/daily-quiz");
  redirect("/daily-quiz");
}

export type SaveResult = { saved: boolean; reason?: "finalized" | "expired"; error?: string };

export async function saveAnswer(attemptId: string, quizQuestionId: string, selected: number | null): Promise<SaveResult> {
  try {
    const input = z.object({ a: uuid, q: uuid, s: z.number().int().min(0).max(3).nullable() }).parse({ a: attemptId, q: quizQuestionId, s: selected });
    const supabase = await createClient();
    const r = await rpc<{ saved: boolean; reason?: "finalized" | "expired" }>(supabase, "save_attempt_answer", {
      p_attempt_id: input.a, p_quiz_question_id: input.q, p_selected: input.s,
    });
    return r;
  } catch (e) {
    if (e instanceof z.ZodError) return { saved: false, error: "Invalid answer." };
    return { saved: false, error: errorMessage(e) };
  }
}

export type SubmitResult = { ok: boolean; error?: string };

export async function submitAttempt(attemptId: string): Promise<SubmitResult> {
  try {
    const id = uuid.parse(attemptId);
    const supabase = await createClient();
    await rpc<AttemptInfo>(supabase, "finalize_attempt", { p_attempt_id: id });
    await track(supabase, "quiz_submit");
    revalidatePath("/dashboard");
    revalidatePath("/daily-quiz");
    return { ok: true };
  } catch (e) {
    if (e instanceof AppError || e instanceof z.ZodError) return { ok: false, error: errorMessage(e) };
    return { ok: false, error: "Could not submit. Please try again." };
  }
}
