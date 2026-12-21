import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReceiptDocument } from "@/components/receipt-document";
import { Button } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format/date";
import type { Receipt, ReceiptSettings } from "@/lib/receipts";
import { siteUrl } from "@/lib/seo";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { voidReceipt } from "../actions";
import { RECEIPT_COLUMNS, signatureUrl } from "../data";

export const metadata: Metadata = { title: "Receipt" };

export default async function ReceiptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ link?: string; mailed?: string; error?: string }> }) {
  await requireStaff("administrator");
  const [{ id }, { link, mailed, error }] = await Promise.all([params, searchParams]);
  const db = await adminDb();
  const { data: r } = await db.from("receipts").select(`${RECEIPT_COLUMNS}, issuer`).eq("id", id).maybeSingle<Receipt & { issuer: ReceiptSettings & { signature_media_id: string | null } }>();
  if (!r) notFound();
  const site = siteUrl();

  return (
    <>
      <h1 className="h-xl">Receipt {r.receipt_number}</h1>
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}
      {link && /^[\w-]{43}$/.test(link) && (
        <p className="small" role="status" style={{ border: "1px solid var(--rule)", padding: "12px", marginBottom: "16px" }}>
          Receipt issued. {mailed === "yes" ? "The link was emailed to the donor." : "It was not emailed: send the donor this link yourself."} The donor&apos;s link, shown only now: <code style={{ wordBreak: "break-all" }}>{`${site}/en/receipt/${link}`}</code>
        </p>
      )}
      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", marginBottom: "20px" }}>
        <p className="small">Use your browser&apos;s Print to print or save as PDF.</p>
      </div>

      <ReceiptDocument r={{ ...r, voided: !!r.voided_at }} s={r.issuer} signatureUrl={await signatureUrl(db, r.issuer.signature_media_id)} />

      {r.voided_at ? (
        <p className="small" style={{ marginTop: "20px" }}>Voided on {formatDate(r.voided_at)}: {r.void_reason}</p>
      ) : (
        <form action={voidReceipt.bind(null, r.id)} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", marginTop: "32px", maxWidth: "760px" }}>
          <div className="field" style={{ flex: "1 1 320px", marginBottom: 0 }}>
            <label htmlFor="void_reason">Reason for voiding</label>
            <input id="void_reason" name="void_reason" required maxLength={500} aria-describedby="void-hint" />
            <div className="hint" id="void-hint">The number stays used. Issue a new receipt for the gift afterwards if needed.</div>
          </div>
          <Button type="submit" ghost sm>Void receipt</Button>
        </form>
      )}
    </>
  );
}
