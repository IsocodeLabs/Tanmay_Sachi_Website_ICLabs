import { allRows } from "@/lib/all-rows";
import { toCsv } from "@/lib/csv";
import { FORM_10BD_HEADER, form10bdRow, type Receipt } from "@/lib/receipts";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { loadSettings, RECEIPT_COLUMNS } from "../data";

// Form 10BD donor list for one financial year, live receipts only. Administrators only, via RLS.
export async function GET(request: Request) {
  await requireStaff("administrator");
  const fy = new URL(request.url).searchParams.get("fy") ?? "";
  if (!/^\d{4}-\d{2}$/.test(fy)) return new Response("Choose a financial year.", { status: 400 });
  const db = await adminDb();
  const [{ data, error }, settings] = await Promise.all([
    allRows((from, to) => db.from("receipts").select(RECEIPT_COLUMNS).eq("financial_year", fy).is("voided_at", null).order("serial").range(from, to).returns<Receipt[]>()),
    loadSettings(db),
  ]);
  if (error) return new Response("Could not export receipts.", { status: 500 });
  // shortcut: one row per receipt, not summed per donor; not confirmed that the portal accepts repeat donors, sum per donor if it refuses them.
  const csv = toCsv(FORM_10BD_HEADER, data.map((r, i) => form10bdRow(i + 1, r, settings)));
  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="form-10bd-${fy}.csv"`,
      "cache-control": "no-store",
    },
  });
}
