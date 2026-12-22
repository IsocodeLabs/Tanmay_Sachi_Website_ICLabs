"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { CHANNELS, KEYS, LANGUAGES, STATUSES } from "./fields";

/* WhatsApp and SMS wordings (WP25, WP26). Administrators only; row-level security refuses anyone else. */

const oneOf = (options: ReadonlyArray<readonly [string, string]>) => z.enum(options.map(([v]) => v) as [string, ...string[]]);
const schema = z.object({
  key: oneOf(KEYS),
  channel: oneOf(CHANNELS),
  language: oneOf(LANGUAGES),
  status: oneOf(STATUSES),
  provider_ref: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(1000),
});

// An approved sign-up message is what makes a channel appear on the scheme pages.
function refresh() {
  revalidateTag("schemes");
  revalidatePath("/admin/message-templates");
}

export async function saveTemplate(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff("administrator");
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: "Fill in the provider's name or ID and the wording (up to 1,000 characters).", field: parsed.error.issues[0]?.path.join("."), values };
  const row = { ...parsed.data, updated_by: staff.id };
  const table = (await adminDb()).from("message_templates");
  const { data, error } = id ? await table.update(row).eq("id", id).select("id") : await table.insert(row).select("id");
  if (error || !data.length) {
    if (error) console.error("message template save failed", error.code);
    const message =
      error?.code === "23505" ? "There is already a message for that channel and language. Edit that one."
      : error?.code === "23514" ? "Check the variables: only the four listed are allowed, and the required link must be there."
      : dbErrorMessage(error);
    return { status: "error", message, field: error?.code === "23514" ? "body" : undefined, values };
  }
  refresh();
  redirect("/admin/message-templates?saved=1");
}

export async function deleteTemplate(id: string) {
  await requireStaff("administrator");
  const { error } = await (await adminDb()).from("message_templates").delete().eq("id", id);
  if (error) {
    console.error("message template delete failed", error.code);
    redirect(`/admin/message-templates?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  refresh();
  redirect("/admin/message-templates?deleted=1");
}
