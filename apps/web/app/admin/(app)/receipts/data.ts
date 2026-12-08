import type { adminDb } from "@/lib/supabase/admin";
import type { ReceiptSettings } from "@/lib/receipts";

type Db = Awaited<ReturnType<typeof adminDb>>;
type Bilingual = { en?: string } | null;

/** Receipt settings from the organisation record, plus a short-lived URL for the signature image. */
export async function loadSettings(db: Db): Promise<{ settings: ReceiptSettings; signatureUrl: string | null }> {
  const { data: o } = await db
    .from("organisation_record")
    .select("legal_name, registered_address, reg_80g_number, reg_80g_valid_from, reg_80g_valid_to, reg_12a_number, trust_pan, signatory_name, signatory_designation, signature_media_id")
    .maybeSingle();
  let signatureUrl: string | null = null;
  if (o?.signature_media_id) {
    const { data: m } = await db.from("media").select("storage_path").eq("id", o.signature_media_id).maybeSingle();
    if (m) signatureUrl = (await db.storage.from("media-private").createSignedUrl(m.storage_path, 600)).data?.signedUrl ?? null;
  }
  return {
    settings: {
      legal_name: (o?.legal_name as Bilingual)?.en ?? null,
      registered_address: (o?.registered_address as Bilingual)?.en ?? null,
      reg_80g_number: o?.reg_80g_number ?? null,
      reg_80g_valid_from: o?.reg_80g_valid_from ?? null,
      reg_80g_valid_to: o?.reg_80g_valid_to ?? null,
      reg_12a_number: o?.reg_12a_number ?? null,
      trust_pan: o?.trust_pan ?? null,
      signatory_name: o?.signatory_name ?? null,
      signatory_designation: o?.signatory_designation ?? null,
    },
    signatureUrl,
  };
}

export const RECEIPT_COLUMNS = "id, receipt_number, financial_year, donor_name, donor_address, donor_email, amount_paise, received_at, mode, donation_type, created_at, voided_at, void_reason";
