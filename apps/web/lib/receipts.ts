/*
 * 80G receipts, Form 10BD and Form 10BE (WP3, migration 0023). The database
 * numbers receipts; this file holds the shared labels, the financial-year rule
 * (same as app.financial_year) and the 10BD CSV row. No donor PAN is stored.
 */

export type ReceiptMode = "cash" | "kind" | "electronic" | "others";
export type DonationType = "corpus" | "specific_grant" | "others";

export type Receipt = {
  id: string;
  receipt_number: string;
  financial_year: string;
  donor_name: string;
  donor_address: string | null;
  donor_email: string | null;
  amount_paise: number;
  received_at: string;
  mode: ReceiptMode;
  donation_type: DonationType;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  /** The Foundation's details, copied when the receipt was issued (0039). */
  issuer: ReceiptSettings & { signature_media_id: string | null };
};

/** Receipt settings on organisation_record (0023), edited on /admin/organisation. */
export type ReceiptSettings = {
  legal_name: string | null;
  registered_address: string | null;
  reg_80g_number: string | null;
  reg_80g_valid_from: string | null;
  reg_80g_valid_to: string | null;
  reg_12a_number: string | null;
  trust_pan: string | null;
  signatory_name: string | null;
  signatory_designation: string | null;
};

// The wording the Form 10BD template uses for each code.
export const MODE_LABEL: Record<ReceiptMode, string> = {
  cash: "Cash",
  kind: "Kind",
  electronic: "Electronic modes including account payee cheque/draft",
  others: "Others",
};
export const TYPE_LABEL: Record<DonationType, string> = { corpus: "Corpus", specific_grant: "Specific grant", others: "Others" };

/** "2026-27" for any moment from 1 April 2026 to 31 March 2027, on the India calendar day. */
export function financialYear(at: string | Date = new Date()): string {
  const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" })
    .format(new Date(at))
    .split("-")
    .map(Number) as [number, number];
  const start = m < 4 ? y - 1 : y;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** 12345 paise → "123.45"; 10000 → "100". No floating point. */
export const paiseToRupees = (p: number) => `${Math.floor(p / 100)}${p % 100 ? `.${String(p % 100).padStart(2, "0")}` : ""}`;

/** "2026-05-01T…" → "01-05-2026" on the India calendar day. */
const ddmmyyyy = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso)).replace(/\//g, "-");

/*
 * Form 10BD, Schedule A (donor-wise details), in the e-filing portal's CSV template order:
 *  1 Sr. No.  2 Pre Acknowledgement Number  3 ID Code  4 Unique Identification Number
 *  5 Section Code  6 Unique Registration Number (URN)  7 Date of Issuance of URN
 *  8 Name of donor  9 Address of donor  10 Donation Type  11 Mode of receipt
 *  12 Amount of donation (Indian rupees)
 * shortcut: column order and code wording are from the 2022 template as remembered, confirm against the current portal template before the first filing (due 31 May).
 */
export const FORM_10BD_HEADER = [
  "Sr. No.",
  "Pre Acknowledgement Number",
  "ID Code",
  "Unique Identification Number",
  "Section Code",
  "Unique Registration Number (URN)",
  "Date of Issuance of Unique Registration Number",
  "Name of donor",
  "Address of donor",
  "Donation Type",
  "Mode of receipt",
  "Amount of donation (Indian rupees)",
];

type Registration = Pick<ReceiptSettings, "reg_80g_number" | "reg_80g_valid_from">;

/** The 80G registration printed on the receipt, so the forms agree with it; today's fills in what the receipt lacks. */
export function registration(r: Receipt, today: Registration): Registration {
  const { reg_80g_number, reg_80g_valid_from } = r.issuer;
  if (!reg_80g_number || (!reg_80g_valid_from && reg_80g_number === today.reg_80g_number)) return today;
  return { reg_80g_number, reg_80g_valid_from };
}

/** One 10BD row per live receipt. */
export function form10bdRow(srNo: number, r: Receipt, today: Registration): string[] {
  const s = registration(r, today);
  return [
    String(srNo),
    "", // only for a donation reported in an earlier 10BD
    // shortcut: ID code and number (PAN/Aadhaar) left empty because donor PAN is not stored (no KMS); fill once PAN_COLLECTION_ENABLED and KMS are live.
    "",
    "",
    "Section 80G",
    s.reg_80g_number ?? "",
    s.reg_80g_valid_from ? ddmmyyyy(s.reg_80g_valid_from) : "",
    r.donor_name,
    (r.donor_address ?? "").replace(/\s*\n\s*/g, ", "),
    TYPE_LABEL[r.donation_type],
    MODE_LABEL[r.mode],
    paiseToRupees(r.amount_paise),
  ];
}

/**
 * Live receipts grouped by donor and 80G registration for Form 10BE, one certificate each.
 * shortcut: donors are matched by name and address because no ID number is stored; match by PAN once it is.
 */
export function byDonor(receipts: Receipt[], today: Registration): Receipt[][] {
  const groups = new Map<string, Receipt[]>();
  for (const r of receipts) {
    if (r.voided_at) continue;
    const reg = registration(r, today);
    const key = `${r.donor_name}|${r.donor_address ?? ""}|${reg.reg_80g_number ?? ""}|${reg.reg_80g_valid_from ?? ""}`.toLowerCase().replace(/\s+/g, " ").trim();
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()];
}
