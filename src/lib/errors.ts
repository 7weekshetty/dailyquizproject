// Maps stable database error codes (DQ_*) to learner-safe messages. SQL internals are never shown.

const MESSAGES: Record<string, string> = {
  DQ_NOT_AUTHENTICATED: "Please sign in to continue.",
  DQ_NO_PROFILE: "Your profile is not ready yet. Please sign out and in again.",
  DQ_ACCOUNT_SUSPENDED: "This account is suspended. Contact the administrators if you think this is a mistake.",
  DQ_FORBIDDEN: "You do not have permission to do that.",
  DQ_QUIZ_NOT_OPEN: "There is no daily quiz open right now. It opens at 6:00 AM IST on the quiz date.",
  DQ_ATTEMPT_NOT_FOUND: "That attempt was not found.",
  DQ_ATTEMPT_FINALIZED: "This attempt has already been submitted.",
  DQ_ATTEMPT_EXPIRED: "Time is up for this attempt.",
  DQ_NOT_FINALIZED: "Results are available after you submit the quiz.",
  DQ_INVALID_QUESTION: "That question does not belong to this quiz.",
  DQ_INVALID_INPUT: "Some of the values are not valid. Please check the form and try again.",
  DQ_INVALID_TRANSITION: "That action is not allowed in the current state.",
  DQ_QUIZ_LOCKED: "This quiz is published and can no longer be edited.",
  DQ_DUPLICATE: "An item with that name already exists.",
  DQ_DUPLICATE_QUESTION: "A question can only appear once in a quiz.",
  DQ_QUESTION_NOT_VERIFIED: "Only verified questions can be added to a quiz.",
  DQ_SOURCE_REQUIRED: "A source link (https) is required before a question can be verified.",
  DQ_DATE_CONFLICT: "Another quiz is already published for that date.",
  DQ_PUBLICATION_INVALID: "The quiz is not ready to publish.",
  DQ_LAST_ADMIN: "You cannot remove or suspend the last active administrator.",
  DQ_NOT_FOUND: "That item was not found.",
  DQ_TOO_MANY_ROWS: "An import can contain at most 250 rows.",
};

const GENERIC = "Something went wrong. Please try again.";

export class AppError extends Error {
  constructor(
    public code: string,
    message?: string,
  ) {
    super(message ?? MESSAGES[code] ?? GENERIC);
  }
}

/** Convert a Supabase/PostgREST error into a safe AppError. Logs a short server-side diagnostic only. */
export function toAppError(error: { message?: string; code?: string } | null | undefined): AppError {
  const raw = error?.message ?? "";
  const dq = /DQ_[A-Z_]+/.exec(raw)?.[0];
  if (dq) {
    const detail = dq === "DQ_PUBLICATION_INVALID" ? raw.split(": ").slice(1).join(": ") : undefined;
    return new AppError(dq, detail ? `${MESSAGES[dq]} ${detail}` : undefined);
  }
  if (/JWT|not authenticated|permission denied/i.test(raw)) return new AppError("DQ_NOT_AUTHENTICATED");
  console.error("[db-error]", error?.code ?? "unknown"); // never log the message body: it may contain row data
  return new AppError("DQ_UNKNOWN", GENERIC);
}

export function errorMessage(e: unknown): string {
  if (e instanceof AppError) return e.message;
  return GENERIC;
}
