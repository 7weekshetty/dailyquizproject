"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpc } from "@/lib/rpc";
import { errorMessage } from "@/lib/errors";

// Every action validates input with zod, then calls an RPC that independently verifies the caller is an admin.
// These functions are API surfaces: the admin layout redirect is a convenience, never the authorization.

export type ActionState = { error?: string; message?: string; details?: unknown } | undefined;

const uuid = z.string().uuid();
const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");

async function guarded<T>(fn: (s: Awaited<ReturnType<typeof createClient>>) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await fn(await createClient()) };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid input." };
    return { ok: false, error: errorMessage(e) };
  }
}

// ---------------------------------------------------------------- categories
export async function saveCategory(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await guarded(async (s) => {
    const v = z.object({
      id: uuid.optional().or(z.literal("").transform(() => undefined)),
      name: z.string().trim().min(1, "Enter a name").max(80),
      description: optionalText(500),
      is_active: z.string().optional().transform((x) => x === "on"),
    }).parse(Object.fromEntries(fd));
    await rpc(s, "admin_save_category", { p_id: v.id ?? null, p_name: v.name, p_description: v.description, p_is_active: v.is_active });
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/categories");
  return { message: "Category saved." };
}

// ---------------------------------------------------------------- questions
const questionSchema = z.object({
  id: uuid.optional().or(z.literal("").transform(() => undefined)),
  category_id: uuid,
  prompt: z.string().trim().min(1, "Enter the question").max(1000),
  option_0: z.string().trim().min(1, "Option A is required").max(300),
  option_1: z.string().trim().min(1, "Option B is required").max(300),
  option_2: z.string().trim().min(1, "Option C is required").max(300),
  option_3: z.string().trim().min(1, "Option D is required").max(300),
  correct_index: z.coerce.number().int().min(0).max(3),
  explanation: z.string().trim().min(1, "Enter an explanation").max(2000),
  difficulty: z.enum(["easy", "medium", "hard"]),
  source_reference: z.string().trim().max(500).refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Source must be an https:// link").optional(),
  source_published_on: z.string().optional(),
  event_date: z.string().optional(),
});

export async function saveQuestion(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await guarded(async (s) => {
    const v = questionSchema.parse(Object.fromEntries(fd));
    const opts = [v.option_0, v.option_1, v.option_2, v.option_3];
    if (new Set(opts.map((o) => o.toLowerCase())).size !== 4) throw new z.ZodError([{ code: "custom", path: ["options"], message: "The four options must be different." }]);
    await rpc(s, "admin_save_question", {
      p_id: v.id ?? null,
      p: {
        category_id: v.category_id, prompt: v.prompt, options: opts, correct_index: v.correct_index, explanation: v.explanation,
        difficulty: v.difficulty, source_reference: v.source_reference ?? "", source_published_on: v.source_published_on ?? "", event_date: v.event_date ?? "",
      },
    });
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/questions");
  redirect("/admin/questions?saved=1");
}

export async function questionStatus(fd: FormData) {
  const v = z.object({ id: uuid, action: z.enum(["submit", "withdraw", "archive", "restore"]) }).safeParse(Object.fromEntries(fd));
  if (!v.success) return;
  const r = await guarded((s) => rpc(s, "admin_set_question_status", { p_id: v.data.id, p_action: v.data.action }));
  if (!r.ok) console.error("[admin] question status failed");
  revalidatePath("/admin/questions");
  revalidatePath("/admin/verification");
}

export async function verifyQuestion(fd: FormData) {
  const v = z.object({ id: uuid, decision: z.enum(["approve", "reject"]), notes: optionalText(1000) }).safeParse(Object.fromEntries(fd));
  if (!v.success) return;
  await guarded((s) => rpc(s, "verify_question", { p_id: v.data.id, p_decision: v.data.decision, p_notes: v.data.notes }));
  revalidatePath("/admin/verification");
  revalidatePath("/admin/questions");
}

export type ImportRow = { category: string; question: string; options: string[]; correct_index: number; explanation: string; source_url: string | null; difficulty: string };
export type ImportResult = { ok: boolean; error?: string; inserted?: number; errors?: { row: number; field: string; message: string }[] };

export async function importQuestions(rows: ImportRow[]): Promise<ImportResult> {
  const schema = z.array(z.object({
    category: z.string().max(80), question: z.string().max(1000), options: z.array(z.string().max(300)).length(4),
    correct_index: z.number().int().min(0).max(3), explanation: z.string().max(2000), source_url: z.string().max(500).nullable(), difficulty: z.string(),
  })).min(1).max(250);
  const r = await guarded(async (s) => {
    const parsed = schema.parse(rows);
    return rpc<{ ok: boolean; errors: { row: number; field: string; message: string }[]; inserted: number }>(s, "admin_import_questions", { p_rows: parsed });
  });
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath("/admin/questions");
  return r.value;
}

// ---------------------------------------------------------------- quizzes
export async function saveQuiz(_p: ActionState, fd: FormData): Promise<ActionState> {
  let newId: string | null = null;
  const r = await guarded(async (s) => {
    const v = z.object({
      id: uuid.optional().or(z.literal("").transform(() => undefined)),
      title: z.string().trim().min(1, "Enter a title").max(120),
      description: optionalText(1000),
      quiz_date: dateStr,
    }).parse(Object.fromEntries(fd));
    const id = await rpc<string>(s, "admin_save_quiz", { p_id: v.id ?? null, p_title: v.title, p_description: v.description, p_quiz_date: v.quiz_date });
    if (!v.id) newId = id;
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/quizzes");
  if (newId) redirect(`/admin/quizzes/${newId}`);
  return { message: "Quiz details saved." };
}

export async function saveQuizQuestions(quizId: string, ids: string[]): Promise<ActionState> {
  const r = await guarded((s) => rpc(s, "admin_set_quiz_questions", { p_quiz_id: uuid.parse(quizId), p_question_ids: z.array(uuid).max(10).parse(ids) }));
  if (!r.ok) return { error: r.error };
  revalidatePath(`/admin/quizzes/${quizId}`);
  return { message: `Saved ${ids.length} question${ids.length === 1 ? "" : "s"}.` };
}

export async function publishQuiz(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await guarded((s) => rpc<{ status: string }>(s, "publish_daily_quiz", { p_quiz_id: uuid.parse(fd.get("id")) }));
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/quizzes");
  return { message: r.value.status === "scheduled" ? "Quiz scheduled. It opens automatically at 6:00 AM IST on its date." : "Quiz published and open now." };
}

export async function archiveQuiz(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await guarded((s) => rpc(s, "admin_archive_quiz", { p_quiz_id: uuid.parse(fd.get("id")) }));
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/quizzes");
  return { message: "Quiz archived." };
}

// ---------------------------------------------------------------- users
export async function setAccountStatus(fd: FormData) {
  const v = z.object({ id: uuid, status: z.enum(["active", "suspended"]) }).safeParse(Object.fromEntries(fd));
  if (!v.success) return;
  await guarded((s) => rpc(s, "admin_set_account_status", { p_user_id: v.data.id, p_status: v.data.status, p_reason: null }));
  revalidatePath("/admin/users");
}

export async function setUserRole(fd: FormData) {
  const v = z.object({ id: uuid, role: z.enum(["learner", "admin"]) }).safeParse(Object.fromEntries(fd));
  if (!v.success) return;
  await guarded((s) => rpc(s, "admin_set_user_role", { p_user_id: v.data.id, p_role: v.data.role }));
  revalidatePath("/admin/users");
}
