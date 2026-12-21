"use client";

import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/primitives";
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

export function SignInForm({ config }: { config: Config }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    const { error } = await client(config).auth.signInWithPassword({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    setBusy(false);
    if (error) return setError("That email and password do not match a staff account.");
    router.replace("/admin/two-step");
    router.refresh();
  }

  return (
    <form onSubmit={submit} style={{ maxWidth: "420px" }}>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error && (
        <p className="small" role="alert" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {error}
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
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function enrol() {
    setBusy(true);
    setError("");
    const db = client(config);
    // A half-finished enrolment blocks a new one; clear it first.
    const { data: list } = await db.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await db.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator app" });
    setBusy(false);
    if (error || !data) return setError("Could not start two-step set-up. Try again.");
    setFactor(data.id);
    setQr({ image: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factor) return;
    setBusy(true);
    setError("");
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s/g, "");
    const { error } = await client(config).auth.mfa.challengeAndVerify({ factorId: factor, code });
    setBusy(false);
    if (error) return setError("That code did not work. Codes change every 30 seconds; try the current one.");
    router.replace("/admin");
    router.refresh();
  }

  if (!factor) {
    return (
      <div style={{ maxWidth: "520px" }}>
        <p className="lede">Staff accounts need a second step: a code from an authenticator app on your phone.</p>
        {error && (
          <p className="small" role="alert" style={{ margin: "16px 0", color: "var(--coral-ink)" }}>
            {error}
          </p>
        )}
        <Button onClick={enrol} disabled={busy} style={{ marginTop: "20px" }}>
          Set up two-step sign-in
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={verify} style={{ maxWidth: "420px" }}>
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
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required />
      </div>
      {error && (
        <p className="small" role="alert" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {error}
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
