"use server";

import { headers } from "next/headers";
import { requestPasswordReset, type ResetState } from "@/lib/admin/password-reset";
import { clientIp } from "@/lib/forms/guard";
import { publicDb } from "@/lib/supabase/public";

/** Emails a link to choose a new password. It opens /admin/email-link (template in docs/operations.md). */
export async function sendResetLink(_prev: ResetState, form: FormData): Promise<ResetState> {
  return requestPasswordReset(publicDb(), String(form.get("email") ?? ""), clientIp((await headers()).get("x-forwarded-for")));
}
