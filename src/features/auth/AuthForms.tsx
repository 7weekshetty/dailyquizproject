"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, signIn, signUp, updatePassword, type FormState } from "./actions";

function Field({ name, label, type = "text", autoComplete, state, help }: { name: string; label: string; type?: string; autoComplete?: string; state: FormState; help?: string }) {
  const err = state?.fieldErrors?.[name];
  return (
    <div className="form-field">
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} autoComplete={autoComplete} required aria-invalid={!!err} aria-describedby={err ? `${name}-err` : help ? `${name}-help` : undefined} />
      {help && !err && <span id={`${name}-help`} className="help">{help}</span>}
      {err && <span id={`${name}-err`} className="field-error">{err}</span>}
    </div>
  );
}

function Feedback({ state }: { state: FormState }) {
  if (state?.error) return <div className="alert error" role="alert">{state.error}</div>;
  if (state?.message) return <div className="alert success" role="status">{state.message}</div>;
  return null;
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} noValidate>
      <Feedback state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field name="email" label="Email" type="email" autoComplete="email" state={state} />
      <Field name="password" label="Password" type="password" autoComplete="current-password" state={state} />
      <button className="primary-button" type="submit" disabled={pending} style={{ width: "100%" }}>{pending ? "Signing in…" : "Sign in"}</button>
      <p className="small" style={{ marginTop: 16 }}><Link href="/forgot-password">Forgot your password?</Link></p>
    </form>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, undefined);
  return (
    <form action={action} noValidate>
      <Feedback state={state} />
      <Field name="display_name" label="Display name" autoComplete="nickname" state={state} help="Shown on leaderboards. Use a nickname if you prefer; do not use your full name or contact details." />
      <Field name="email" label="Email" type="email" autoComplete="email" state={state} />
      <Field name="password" label="Password" type="password" autoComplete="new-password" state={state} help="At least 8 characters." />
      <button className="primary-button" type="submit" disabled={pending} style={{ width: "100%" }}>{pending ? "Creating account…" : "Create account"}</button>
      <p className="small muted" style={{ marginTop: 16 }}>By creating an account you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy notice</Link>.</p>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} noValidate>
      <Feedback state={state} />
      <Field name="email" label="Email" type="email" autoComplete="email" state={state} />
      <button className="primary-button" type="submit" disabled={pending} style={{ width: "100%" }}>{pending ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action} noValidate>
      <Feedback state={state} />
      <Field name="password" label="New password" type="password" autoComplete="new-password" state={state} help="At least 8 characters." />
      <Field name="confirm" label="Confirm new password" type="password" autoComplete="new-password" state={state} />
      <button className="primary-button" type="submit" disabled={pending} style={{ width: "100%" }}>{pending ? "Saving…" : "Update password"}</button>
    </form>
  );
}
