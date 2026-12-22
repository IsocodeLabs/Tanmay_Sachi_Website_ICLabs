import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Choosing a password: from an invitation or reset email, or while signed in.
 * Runs in the browser. Supabase holds the real rules: with an authenticator set
 * up it refuses a new password outside a two-step session, and a new password
 * ends every other session of that account.
 */

/** Keep equal to the minimum length in Supabase, which enforces it (docs/operations.md, supabase/config.toml). */
export const MIN_PASSWORD_LENGTH = 12;
export const PASSWORD_RULE = `At least ${MIN_PASSWORD_LENGTH} characters. Do not use one you have on another site.`;

/**
 * What the emailed link carries. It is after the `#`, which browsers never send:
 * the token stays out of server logs and referrers. Null when incomplete.
 */
export function readEmailLink(hash: string): { token_hash: string; type: "invite" | "recovery" } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const token_hash = params.get("token_hash");
  const type = params.get("type");
  return token_hash && (type === "invite" || type === "recovery") ? { token_hash, type } : null;
}

export type PasswordProblem = { field: "password" | "code" | null; message: string };

/** What a refused sign-in or code says: the visitor's mistake, or a check that never happened. */
export function signInProblem(error: { status?: number }): PasswordProblem {
  // Status 0: no answer. 429 and 5xx: Supabase answered, but did not look at the password.
  if (!error.status || error.status === 429 || error.status >= 500) return { field: null, message: "Sign-in could not be checked. Check your internet connection, wait a minute and try again." };
  // One message for every other refusal, so it never says whether an account exists.
  return { field: "password", message: "That email and password do not match a staff account." };
}

/** The same for a code from the authenticator app. Null when the code itself was not refused. */
export function codeProblem(error: { code?: string }): PasswordProblem | null {
  // validation_failed: no code was typed. Anything else, such as a session another device ended, is not the code's fault.
  return error.code === "mfa_verification_failed" || error.code === "validation_failed" ? { field: "code", message: "That code did not work. Codes change every 30 seconds; try the current one." } : null;
}

/** Saves a new password, after the authenticator code when the account has one. Null when saved, else what to fix. */
export async function changePassword(
  auth: Pick<SupabaseClient["auth"], "updateUser" | "mfa">,
  password: string,
  factorId: string | null,
  code: string,
): Promise<PasswordProblem | null> {
  if (password.length < MIN_PASSWORD_LENGTH) return { field: "password", message: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  // Supabase refuses more than 72 bytes; check before a code is spent.
  if (new TextEncoder().encode(password).length > 72) return { field: "password", message: "That password is too long. Choose a shorter one." };
  const notSaved: PasswordProblem = { field: null, message: "The password could not be saved. Try again. If it keeps happening, ask for a new link from the sign-in page." };
  if (factorId) {
    const { error } = await auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, "") });
    if (error) return codeProblem(error) ?? notSaved;
  }
  const { error } = await auth.updateUser({ password });
  if (!error) return null;
  if (error.code === "same_password") return { field: "password", message: "That is already your password. Choose a different one." };
  if (error.code === "weak_password") return { field: "password", message: "That password is too easy to guess. Choose a longer or less common one." };
  return notSaved;
}
