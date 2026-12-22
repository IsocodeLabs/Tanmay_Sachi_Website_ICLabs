"use client";

import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/primitives";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";
import { codeProblem, signInProblem, type PasswordProblem } from "@/lib/admin/password";
import { endWithBrowser } from "@/lib/supabase/session-cookie";

/*
 * Admin sign-in (TDD §9.2): email and password, then a time-based code from an
 * authenticator app, required for both roles. These run in the browser with
 * the publishable key and the session cookie; what the session may do is
 * decided by the database.
 */

export type Config = { url: string; key: string };

// Same cookie options as SESSION_COOKIE in lib/supabase/public.ts: Firebase Hosting forwards only __session.
export const client = (config: Config) =>
  createBrowserClient(config.url, config.key, {
    cookieOptions: { name: "__session", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => parseCookieHeader(document.cookie),
      setAll: (list) => {
        for (const { name, value, options } of list) document.cookie = serializeCookieHeader(name, value, endWithBrowser(options));
      },
    },
  });

type State = { status: "idle" } | ({ status: "refused" } & PasswordProblem);
const refused = (problem: PasswordProblem): State => ({ status: "refused", ...problem });

export function SignInForm({ config }: { config: Config }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const answer = useAnswerFocus(state);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setState({ status: "idle" });
    const { error } = await client(config).auth.signInWithPassword({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    setBusy(false);
    if (error) return setState(refused(signInProblem(error)));
    router.replace("/admin/two-step");
    router.refresh();
  }

  const problem = state.status === "refused" ? state : null;
  // Which of the two is wrong is never said, so both are marked.
  const wrong = problem?.field ? { "aria-invalid": true, "aria-describedby": "form-error" } : {};
  return (
    <form ref={answer} onSubmit={submit} style={{ maxWidth: "420px" }}>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required {...wrong} />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required {...wrong} />
      </div>
      {problem && (
        <p className="small" role="alert" id="form-error" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {problem.message}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        Sign in
      </Button>
    </form>
  );
}

/** Enrol an authenticator app (first sign-in) or enter its current code. */
export function TwoStepForm({ config, factorId }: { config: Config; factorId: string | null }) {
  const router = useRouter();
  const [factor, setFactor] = useState(factorId);
  const [qr, setQr] = useState<{ image: string; secret: string } | null>(null);
  const [state, setState] = useState<State>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const answer = useAnswerFocus(state);

  async function enrol(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setState({ status: "idle" });
    const db = client(config);
    // A half-finished enrolment blocks a new one; clear it first.
    const { data: list } = await db.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await db.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator app" });
    setBusy(false);
    if (error || !data) return setState(refused({ field: null, message: "Could not start two-step set-up. Try again." }));
    setFactor(data.id);
    setQr({ image: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factor) return;
    setBusy(true);
    setState({ status: "idle" });
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s/g, "");
    const { error } = await client(config).auth.mfa.challengeAndVerify({ factorId: factor, code });
    setBusy(false);
    if (error) return setState(refused(codeProblem(error) ?? { field: null, message: "The code could not be checked. Check your internet connection and try again. If it keeps happening, sign in again." }));
    router.replace("/admin");
    router.refresh();
  }

  const problem = state.status === "refused" ? state : null;
  if (!factor) {
    return (
      <form ref={answer} onSubmit={enrol} style={{ maxWidth: "520px" }}>
        <p className="lede">Staff accounts need a second step: a code from an authenticator app on your phone.</p>
        {problem && (
          <p className="small" role="alert" style={{ margin: "16px 0", color: "var(--coral-ink)" }}>
            {problem.message}
          </p>
        )}
        <Button type="submit" disabled={busy} style={{ marginTop: "20px" }}>
          Set up two-step sign-in
        </Button>
      </form>
    );
  }

  return (
    <form ref={answer} onSubmit={verify} style={{ maxWidth: "420px" }}>
      {qr && (
        <div style={{ marginBottom: "20px" }}>
          <p className="small">Scan this with your authenticator app, or type the key.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL from Supabase, not an optimisable asset */}
          <img src={qr.image} alt="QR code for your authenticator app" width={180} height={180} />
          <p className="small" style={{ wordBreak: "break-all" }}>
            Key: <code>{qr.secret}</code>
          </p>
        </div>
      )}
      <div className="field">
        <label htmlFor="code">Six-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required aria-invalid={problem?.field === "code" || undefined} aria-describedby={problem?.field === "code" ? "form-error" : undefined} />
      </div>
      {problem && (
        <p className="small" role="alert" id="form-error" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {problem.message}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        Continue
      </Button>
    </form>
  );
}

export function SignOutButton({ config }: { config: Config }) {
  const router = useRouter();
  return (
    <Button
      ghost
      sm
      onClick={async () => {
        await client(config).auth.signOut();
        router.replace("/admin/sign-in");
        router.refresh();
      }}
    >
      Sign out
    </Button>
  );
}
