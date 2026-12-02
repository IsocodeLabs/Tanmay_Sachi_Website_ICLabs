import type { SupabaseClient } from "@supabase/supabase-js";
import { ENQUIRY_TYPES } from "@/lib/forms/enquiry";

export const TYPE_LABEL: Record<string, string> = Object.fromEntries(ENQUIRY_TYPES);
export const STATUSES = [
  ["new", "New"],
  ["in_progress", "In progress"],
  ["closed", "Closed"],
] as const;

export type Lead = {
  id: string;
  created_at: string;
  enquiry_type: string;
  name: string;
  organisation: string | null;
  email: string | null;
  phone: string | null;
  message: string;
  source_page: string;
  locale: string;
  consent_notice_version: string;
  status: string;
  assigned_owner: string | null;
};

/** Enquiries filtered by ?status= and ?type=, newest first. Shared by the list and the CSV export. */
export async function listLeads(db: SupabaseClient, filters: { status?: string; type?: string }) {
  // shortcut: newest 1000 only, add paging when enquiries outgrow that.
  let q = db.from("leads").select("*").order("created_at", { ascending: false }).limit(1000);
  if (filters.status && STATUSES.some(([s]) => s === filters.status)) q = q.eq("status", filters.status);
  if (filters.type && filters.type in TYPE_LABEL) q = q.eq("enquiry_type", filters.type);
  const { data, error } = await q.returns<Lead[]>();
  return { leads: data ?? [], error };
}

export async function staffNames(db: SupabaseClient) {
  const { data } = await db.from("admin_users").select("id, display_name, is_active").order("display_name");
  return (data ?? []) as Array<{ id: string; display_name: string; is_active: boolean }>;
}
