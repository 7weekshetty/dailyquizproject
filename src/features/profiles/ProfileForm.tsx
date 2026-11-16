"use client";

import { useActionState } from "react";
import { updateDisplayName } from "./actions";

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, action, pending] = useActionState(updateDisplayName, undefined);
  return (
    <form action={action}>
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      {state?.message && <div className="alert success" role="status">{state.message}</div>}
      <div className="form-field">
        <label htmlFor="display_name">Display name</label>
        <input id="display_name" name="display_name" defaultValue={displayName} maxLength={60} required aria-describedby="dn-help" />
        <span id="dn-help" className="help">Shown on public leaderboards. Avoid your full name or contact details.</span>
      </div>
      <button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
    </form>
  );
}
