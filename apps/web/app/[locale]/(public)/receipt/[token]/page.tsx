import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { Locale } from "@/i18n/routing";
import { ReceiptDocument } from "@/components/receipt-document";
import { hashToken } from "@/lib/forms/newsletter";
import type { Receipt, ReceiptSettings } from "@/lib/receipts";
import { publicDb } from "@/lib/supabase/public";

/*
 * The donor's copy of an 80G receipt, reached only by the unguessable link in
 * their email (public.receipt_by_token in 0023 looks it up by the token's hash).
 * The receipt is English only: it is a legal document. Never indexed or cached.
 * shortcut: no signature image here, it sits in private storage; show it once signatures are published to public storage.
 */

type Props = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: "Receipt" });
  return { title: t("title"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export const dynamic = "force-dynamic";

type Row = Pick<Receipt, "receipt_number" | "financial_year" | "donor_name" | "donor_address" | "amount_paise" | "received_at" | "mode" | "donation_type"> &
  ReceiptSettings & { voided: boolean };

export default async function DonorReceiptPage({ params }: Props) {
  const { locale, token } = await params;
  const db = publicDb();
  if (!db || !/^[\w-]{43}$/.test(token)) notFound();
  const { data } = await db.rpc("receipt_by_token", { p_token_hash: hashToken(token) });
  const r = data as Row | null;
  if (!r) notFound();
  const t = await getTranslations("Receipt");
  return (
    <section lang="en" style={{ padding: "40px clamp(16px, 4vw, 56px)" }}>
      <p className="small" lang={locale} style={{ marginBottom: "16px" }}>{t("print")}</p>
      <ReceiptDocument r={r} s={r} />
    </section>
  );
}
