"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * The Foundation's legal identity and contact points (TDD §9.1 "Organisation
 * record"): one row, administrators edit, everyone else reads. Registration
 * numbers are credentials, which have their own certificate rule.
 */

export type Contact = { role: string; name: string; designation?: string; email: string; phone: string };

const bilingual = (en: string, hi: string) => (en ? { en, ...(hi ? { hi } : {}) } : null);

export async function saveOrganisation(_prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff("administrator");
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v).trim()]));
  const get = (k: string) => values[k] ?? "";
  const tooLong = Object.entries({ en_legal_name: 300, en_registered_address: 1000, en_track_record: 300, states_of_operation: 1000 }).find(([k, max]) => get(k).length > max);
  if (tooLong) {
    return { status: "error", message: "That is longer than allowed.", field: tooLong[0], values };
  }
  const date = (k: string) => get(k) || null;
  const wrongDate = ["reg_80g_valid_from", "reg_80g_valid_to"].find((k) => get(k) && !/^\d{4}-\d{2}-\d{2}$/.test(get(k)));
  if (wrongDate) {
    return { status: "error", message: "Enter 80G validity dates as YYYY-MM-DD.", field: wrongDate, values };
  }
  const { error } = await (await adminDb()).from("organisation_record").upsert({
    id: true,
    legal_name: bilingual(get("en_legal_name"), get("hi_legal_name")),
    legal_form: get("legal_form") || null,
    grievance_officer_id: get("grievance_officer_id") || null,
    registered_address: bilingual(get("en_registered_address"), get("hi_registered_address")),
    track_record: bilingual(get("en_track_record"), get("hi_track_record")),
    states_of_operation: get("states_of_operation").split(",").map((s) => s.trim()).filter(Boolean),
    // Receipt settings (0023); the database checks the PAN and prefix shapes.
    reg_80g_number: get("reg_80g_number") || null,
    reg_80g_valid_from: date("reg_80g_valid_from"),
    reg_80g_valid_to: date("reg_80g_valid_to"),
    reg_12a_number: get("reg_12a_number") || null,
    trust_pan: get("trust_pan").toUpperCase() || null,
    signatory_name: get("signatory_name") || null,
    signatory_designation: get("signatory_designation") || null,
    signature_media_id: get("signature_media_id") || null,
    receipt_prefix: get("receipt_prefix").toUpperCase() || "TMEF",
    updated_by: staff.id,
  });
  if (error) {
    console.error("organisation save failed", error.code);
    return { status: "error", message: dbErrorMessage(error), values };
  }
  refresh();
  redirect("/admin/organisation?saved=1");
}

export async function addContact(form: FormData) {
  const staff = await requireStaff("administrator");
  const c: Contact = {
    role: String(form.get("role") ?? "").trim(),
    name: String(form.get("name") ?? "").trim(),
    designation: String(form.get("designation") ?? "").trim(),
    email: String(form.get("email") ?? "").trim(),
    phone: String(form.get("phone") ?? "").trim(),
  };
  if (!c.role || (!c.email && !c.phone)) redirect(`/admin/organisation?error=${encodeURIComponent("A contact needs a role and an email or phone.")}`);
  const db = await adminDb();
  const { data } = await db.from("organisation_record").select("contacts").maybeSingle();
  await saveContacts(db, [...((data?.contacts as Contact[]) ?? []), c], staff.id);
}

export async function removeContact(index: number) {
  const staff = await requireStaff("administrator");
  const db = await adminDb();
  const { data } = await db.from("organisation_record").select("contacts").maybeSingle();
  await saveContacts(db, ((data?.contacts as Contact[]) ?? []).filter((_, i) => i !== index), staff.id);
}

async function saveContacts(db: Awaited<ReturnType<typeof adminDb>>, contacts: Contact[], staffId: string) {
  const { error } = await db.from("organisation_record").upsert({ id: true, contacts, updated_by: staffId });
  if (error) {
    console.error("contacts save failed", error.code);
    redirect(`/admin/organisation?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  refresh();
  redirect("/admin/organisation");
}

function refresh() {
  revalidateTag("organisation"); // also on the home and other pages that read it
  // The contact page and footer show these details.
  for (const locale of ["en", "hi"]) {
    revalidatePath(`/${locale}/contact`);
    revalidatePath(`/${locale}/about`);
  }
  revalidatePath("/admin/organisation");
}
