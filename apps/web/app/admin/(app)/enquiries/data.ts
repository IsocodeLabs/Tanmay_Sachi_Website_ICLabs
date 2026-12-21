import type { SupabaseClient } from "@supabase/supabase-js";
import { ENQUIRY_TYPES } from "@/lib/forms/client";

export const TYPE_LABEL: Record<string, string> = Object.fromEntries(ENQUIRY_TYPES);
export const STATUSES = [
  ["new", "New"],
  ["in_progress", "In progress"],
  ["closed", "Closed"],
  // Keeps a volunteer's application from the data-keeping job (0042).
  ["placed", "Placed as volunteer"],
] as const;

/** A callback request is a lead with a preferred time (0029). */
export const KINDS = [
  ["enquiry", "Enquiries"],
  ["callback", "Callbacks"],
] as const;

/** "Help with a scheme or application", or "Callback: …" for a callback request. */
export const about = (l: Pick<Lead, "enquiry_type" | "callback_time">) =>
  `${l.callback_time ? "Callback: " : ""}${TYPE_LABEL[l.enquiry_type] ?? l.enquiry_type}`;

export type Lead = {
  id: string;
  created_at: string;
  enquiry_type: string;
  name: string;
  organisation: string | null;
  email: string | null;
  phone: string | null;
  /** Null only on a callback request. */
  message: string | null;
  callback_time: "any" | "morning" | "afternoon" | "evening" | null;
  source_page: string;
  locale: string;
  consent_notice_version: string;
  status: string;
  assigned_owner: string | null;
};

/** Enquiries filtered by ?status=, ?type= and ?kind=, newest first. Shared by the list and the CSV export. */
export async function listLeads(db: SupabaseClient, filters: { status?: string; type?: string; kind?: string }) {
  // shortcut: newest 1000 only, add paging when enquiries outgrow that.
  let q = db.from("leads").select("*").order("created_at", { ascending: false }).limit(1000);
  if (filters.status && STATUSES.some(([s]) => s === filters.status)) q = q.eq("status", filters.status);
  if (filters.type && filters.type in TYPE_LABEL) q = q.eq("enquiry_type", filters.type);
  if (filters.kind === "callback") q = q.not("callback_time", "is", null);
  if (filters.kind === "enquiry") q = q.is("callback_time", null);
  const { data, error } = await q.returns<Lead[]>();
  return { leads: data ?? [], error };
}

export async function staffNames(db: SupabaseClient) {
  const { data } = await db.from("admin_users").select("id, display_name, is_active").order("display_name");
  return (data ?? []) as Array<{ id: string; display_name: string; is_active: boolean }>;
}
