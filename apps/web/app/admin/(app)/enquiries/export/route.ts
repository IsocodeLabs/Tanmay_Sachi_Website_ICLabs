import { toCsv } from "@/lib/csv";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { listLeads, TYPE_LABEL } from "../data";

// CSV of the enquiries the filters select. Same rights as the list: staff only, via RLS.
export async function GET(request: Request) {
  await requireStaff();
  const params = new URL(request.url).searchParams;
  const { leads, error } = await listLeads(await adminDb(), { status: params.get("status") ?? undefined, type: params.get("type") ?? undefined, kind: params.get("kind") ?? undefined });
  if (error) return new Response("Could not export enquiries.", { status: 500 });
  const csv = toCsv(
    ["Received", "About", "Name", "Organisation", "Email", "Phone", "Message", "Status", "Page", "Language", "Notice version", "Callback time"],
    leads.map((l) => [l.created_at, TYPE_LABEL[l.enquiry_type] ?? l.enquiry_type, l.name, l.organisation, l.email, l.phone, l.message, l.status, l.source_page, l.locale, l.consent_notice_version, l.callback_time]),
  );
  // The byte-order mark makes Excel read UTF-8, so Hindi names are not garbled.
  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="enquiries-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
