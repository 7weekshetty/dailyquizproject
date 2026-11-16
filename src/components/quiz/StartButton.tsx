"use client";

import { useActionState } from "react";
import { startAttempt } from "@/features/attempts/actions";

export function StartButton({ label = "Start quiz" }: { label?: string }) {
  const [state, action, pending] = useActionState(startAttempt, undefined);
  return (
    <form action={action}>
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      <button className="primary-button" type="submit" disabled={pending}>{pending ? "Starting…" : label}</button>
    </form>
  );
}
