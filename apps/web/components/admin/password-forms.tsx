"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { sendResetLink } from "@/app/admin/forgot-password/actions";
import { client, type Config } from "@/components/admin/auth-forms";
import { Button } from "@/components/ui/primitives";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";
import { changePassword, PASSWORD_RULE, readEmailLink, type PasswordProblem } from "@/lib/admin/password";
import type { ResetState } from "@/lib/admin/password-reset";

const errorStyle = { marginBottom: "16px", color: "var(--coral-ink)" } as const;

const RESET_ERROR = {
  invalid: "Enter an email address, like name@example.org.",
  limited: "Too many requests. Try again in an hour.",
  error: "The request could not be sent. Try again later.",
};

/** Asks for a reset link. The answer never says whether the address has an account. */
export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<ResetState, FormData>(sendResetLink, { status: "idle" });
  const answer = useAnswerFocus(state);

  if (state.status === "sent") {
    return (
      <div ref={answer} role="status" tabIndex={-1} style={{ maxWidth: "52ch" }}>
        <h2 className="h-sm">Check your email</h2>
        <p style={{ marginTop: "10px" }}>
          If that address has a staff account, a link to choose a new password is on its way. If nothing comes in a few minutes, look in the spam folder, then ask an administrator.
        </p>
      </div>
    );
  }

  // Send without React's automatic form reset, so a refused address stays in the field.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  const invalid = state.status === "invalid";
  return (
    <form ref={answer} action={action} onSubmit={send} noValidate style={{ maxWidth: "420px" }}>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state.email} aria-invalid={invalid || undefined} aria-describedby={invalid ? "reset-error" : undefined} />
      </div>
      {state.status !== "idle" && <p className="small" role="alert" id="reset-error" style={errorStyle}>{RESET_ERROR[state.status]}</p>}
      <Button type="submit" disabled={pending}>Email me a link</Button>
    </form>
  );
}

/**
 * Opens an emailed link. Only pressing the button uses the link up, so mail
 * scanners that open every address leave it working.
 */
export function EmailLinkForm({ config }: { config: Config }) {
  const router = useRouter();
  const [state, setState] = useState({ status: "idle", message: "" });
  const [busy, setBusy] = useState(false);
  const answer = useAnswerFocus(state);

  async function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const link = readEmailLink(window.location.hash);
    if (!link) return setState({ status: "refused", message: "This address is not complete. Open the link from the email again." });
    setBusy(true);
    const { error } = await client(config).auth.verifyOtp(link);
    if (error) {
      setBusy(false);
      return setState({
        status: "refused",
        message: error.code === "otp_expired" ? "This link has expired or was already used. Ask for a new one below." : "The link could not be checked. Try again.",
      });
    }
    router.replace("/admin/password");
    router.refresh();
  }

  return (
    <form ref={answer} onSubmit={open}>
      {state.message && <p className="small" role="alert" style={errorStyle}>{state.message}</p>}
      <Button type="submit" disabled={busy}>Continue</Button>
      <p className="small" style={{ marginTop: "20px" }}>
        <Link href="/admin/forgot-password">Ask for a new link</Link>
      </p>
    </form>
  );
}

type PasswordState = { status: "idle" | "saved" } | ({ status: "refused" } & PasswordProblem);

/** A new password, with the current authenticator code when the account has one. */
export function PasswordForm({ config, email, factorId }: { config: Config; email: string; factorId: string | null }) {
  const [state, setState] = useState<PasswordState>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const answer = useAnswerFocus(state);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const problem = await changePassword(client(config).auth, String(form.get("password")), factorId, String(form.get("code") ?? ""));
    setBusy(false);
    setState(problem ? { status: "refused", ...problem } : { status: "saved" });
  }

  if (state.status === "saved") {
    return (
      <div ref={answer} role="status" tabIndex={-1}>
        <h2 className="h-sm">Your password is saved</h2>
        <p style={{ margin: "10px 0 20px" }}>Any other device signed in to this account has been signed out.</p>
        {/* Goes on to the admin when the code was already given. */}
        <Link className="btn" href="/admin/two-step">Continue</Link>
      </div>
    );
  }

  const problem = state.status === "refused" ? state : null;
  const onPassword = problem?.field === "password";
  const onCode = problem?.field === "code";
  return (
    <form ref={answer} onSubmit={save} noValidate style={{ maxWidth: "420px" }}>
      <div className="field">
        <label htmlFor="email">Email</label>
        {/* Also tells a password manager which account this is. */}
        <input id="email" name="email" type="email" autoComplete="username" value={email} readOnly />
      </div>
      <div className="field">
        <label htmlFor="password">New password</label>
        <input id="password" name="password" type={shown ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" spellCheck={false} required aria-invalid={onPassword || undefined} aria-describedby={onPassword ? "password-rule form-error" : "password-rule"} />
        <p className="hint" id="password-rule">{PASSWORD_RULE}</p>
      </div>
      <label className="small" style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "16px" }}>
        <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /> Show password
      </label>
      {factorId && (
        <div className="field">
          <label htmlFor="code">Six-digit code</label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required aria-invalid={onCode || undefined} aria-describedby={onCode ? "code-hint form-error" : "code-hint"} />
          <p className="hint" id="code-hint">The current code from your authenticator app.</p>
        </div>
      )}
      {problem && <p className="small" role="alert" id="form-error" style={errorStyle}>{problem.message}</p>}
      <Button type="submit" disabled={busy}>Save password</Button>
      <p className="small" style={{ marginTop: "24px" }}>
        <Link href="/admin">Leave without changing it</Link>
      </p>
    </form>
  );
}
