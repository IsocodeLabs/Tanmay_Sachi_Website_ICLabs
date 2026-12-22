import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { overRateLimit } from "../forms/guard.ts";

export type ResetState = { status: "idle" | "sent" | "invalid" | "limited" | "error"; email?: string };

const ANSWER_AFTER_MS = 2000;

/**
 * Asks Supabase to email a reset link. The answer and the time it takes are the
 * same whether or not the address has an account, so neither gives that away;
 * a mail that could not be sent shows only in the log.
 */
export async function requestPasswordReset(db: SupabaseClient | null, input: string, ip: string, answerAfterMs = ANSWER_AFTER_MS): Promise<ResetState> {
  const parsed = z.string().trim().toLowerCase().max(320).pipe(z.email()).safeParse(input);
  if (!parsed.success) return { status: "invalid", email: input };
  if (!db) return { status: "error", email: input };
  if (await overRateLimit(db, "password_reset", ip, 5)) return { status: "limited", email: input };

  const email = parsed.data;
  const send = async () => {
    // Silent: that inbox already has this hour's links.
    if (await overRateLimit(db, "password_reset_to", email, 3)) return;
    const { error } = await db.auth.resetPasswordForEmail(email);
    if (error) console.error("password reset email failed", error.code);
  };
  // Not awaited: sending takes longer for an address that has an account.
  void send().catch(() => console.error("password reset email failed"));
  await new Promise((resolve) => setTimeout(resolve, answerAfterMs));
  return { status: "sent" };
}
