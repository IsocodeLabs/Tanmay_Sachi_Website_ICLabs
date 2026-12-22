"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { fromCsv } from "@/lib/csv";
import { storedRedirect } from "@/lib/redirects";
import { siteUrl } from "@/lib/seo";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Redirects (TDD §10.6), administrators only. The database judges every row
 * (0031: shape, admin and outside addresses, duplicates, loops, chains) and its
 * messages are shown as they are. The middleware picks changes up within a minute.
 */

const schema = z.object({
  from_path: z.string().max(1000),
  to_path: z.string().max(2000),
  status_code: z.enum(["301", "302", "307", "308"]),
  is_external: z.literal("on").optional(),
});

export async function saveRedirect(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff("administrator");
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const v = parsed.data;
  const row = { ...storedRedirect(v.from_path, v.to_path, siteUrl()), status_code: Number(v.status_code), is_external: v.is_external === "on" && !v.to_path.trim().startsWith("/") };
  const db = await adminDb();
  const { error } = id ? await db.from("redirects").update(row).eq("id", id) : await db.from("redirects").insert({ ...row, created_by: staff.id });
  if (error) {
    console.error("redirect save failed", error.code);
    return { status: "error", message: dbErrorMessage(error), values };
  }
  redirect("/admin/redirects?done=saved");
}

export async function setRedirectActive(id: string, active: boolean) {
  await requireStaff("administrator");
  const { error } = await (await adminDb()).from("redirects").update({ is_active: active }).eq("id", id);
  finish("switch", error, active ? "on" : "off");
}

export async function deleteRedirect(id: string) {
  await requireStaff("administrator");
  const { error } = await (await adminDb()).from("redirects").delete().eq("id", id);
  finish("delete", error, "deleted");
}

function finish(what: string, error: { code?: string; message?: string } | null, done: string): never {
  if (error) {
    console.error(`redirect ${what} failed`, error.code);
    redirect(`/admin/redirects?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  redirect(`/admin/redirects?done=${done}`);
}

/** Like the scheme import, a list with a bad row saves nothing; here every bad row is named at once. */
export async function importRedirects(_prev: FormState, form: FormData): Promise<FormState> {
  await requireStaff("administrator");
  const csv = String(form.get("csv") ?? "");
  const outside = form.get("is_external") === "on";
  const values: Record<string, string> = { csv, ...(outside ? { is_external: "on" } : {}) };
  const fail = (message: string, field?: string): FormState => ({ status: "error", message, field, values });

  const list = fromCsv(csv);
  if (!list.length || !list.some((r) => r.from && r.to)) return fail("The first row must hold the column names from, to, status code, with one redirect in each row below it.", "csv");
  if (list.length > 500) return fail(`That is ${list.length} redirects. Import at most 500 at a time.`, "csv");
  const rows = list.map((r) => {
    const code = r["status code"] ?? r.status_code ?? "308";
    const row = storedRedirect(r.from ?? "", r.to ?? "", siteUrl());
    // 0 is a status the database refuses by name.
    return { ...row, status_code: /^\d{3}$/.test(code) ? Number(code) : 0, is_external: outside && !row.to_path.startsWith("/") };
  });

  const { data, error } = await (await adminDb()).rpc("import_redirects", { p_rows: rows });
  if (error) {
    console.error("redirect import failed", error.code);
    return fail(dbErrorMessage(error));
  }
  const problems = data as { row: number; reason: string }[];
  if (problems.length) {
    const lines = problems.map((p) => `Entry ${p.row} (${list[p.row - 1]?.from ?? "no old address"}): ${p.reason}`);
    return fail([`${problems.length} of ${rows.length} entries need fixing. Nothing was imported.`, ...lines].join("\n"), "csv");
  }
  redirect(`/admin/redirects?done=imported&count=${rows.length}`);
}
