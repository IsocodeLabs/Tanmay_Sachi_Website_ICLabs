import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReceiptDocument } from "@/components/receipt-document";
import { hashToken } from "@/lib/forms/newsletter";
import type { Receipt, ReceiptSettings } from "@/lib/receipts";
import { publicDb } from "@/lib/supabase/public";

/*
 * The donor's copy of an 80G receipt, reached only by the unguessable link in
 * their email (public.receipt_by_token in 0023 looks it up by the token's hash).
 * English only: it is a legal document. Never indexed or cached.
 * shortcut: no signature image here, it sits in private storage; show it once signatures are published to public storage.
 */

export const metadata: Metadata = { title: "Donation receipt", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

type Row = Pick<Receipt, "receipt_number" | "financial_year" | "donor_name" | "donor_address" | "amount_paise" | "received_at" | "mode" | "donation_type"> &
  ReceiptSettings & { voided: boolean };

export default async function DonorReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = publicDb();
  if (!db || !/^[\w-]{43}$/.test(token)) notFound();
  const { data } = await db.rpc("receipt_by_token", { p_token_hash: hashToken(token) });
  const r = data as Row | null;
  if (!r) notFound();
  return (
    <section lang="en" style={{ padding: "40px clamp(16px, 4vw, 56px)" }}>
      <p className="small" style={{ marginBottom: "16px" }}>Use your browser&apos;s Print to print or save this receipt as a PDF.</p>
      <ReceiptDocument r={r} s={r} />
    </section>
  );
}
