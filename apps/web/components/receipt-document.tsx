import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";
import { MODE_LABEL, TYPE_LABEL, type Receipt, type ReceiptSettings } from "@/lib/receipts";

/*
 * The 80G receipt as printed (Income-tax Rule 18AB): the Foundation's name,
 * address, PAN and registrations, the donor, amount, date and mode, and the
 * signatory. English only: it is a legal document. Used by the admin copy and
 * the donor's link; `.print-doc` is all that prints (globals.css).
 */

type Props = {
  r: Pick<Receipt, "receipt_number" | "financial_year" | "donor_name" | "donor_address" | "amount_paise" | "received_at" | "mode" | "donation_type"> & {
    voided: boolean;
  };
  s: ReceiptSettings;
  signatureUrl?: string | null;
};

const row = { display: "grid", gridTemplateColumns: "220px 1fr", gap: "12px", padding: "6px 0", borderBottom: "1px solid var(--rule)" } as const;
const missing = "(not set)";

export function ReceiptDocument({ r, s, signatureUrl }: Props) {
  const lines: Array<[string, string]> = [
    ["Receipt number", r.receipt_number],
    ["Financial year", r.financial_year],
    ["Received from", r.donor_name],
    ["Donor address", r.donor_address || "—"],
    ["Amount", formatPaise(r.amount_paise)],
    ["Date received", formatDate(r.received_at)],
    ["Mode of receipt", MODE_LABEL[r.mode]],
    ["Donation type", TYPE_LABEL[r.donation_type]],
  ];
  return (
    <article className="print-doc" style={{ maxWidth: "760px", border: "1px solid var(--rule)", padding: "32px", background: "var(--paper)", position: "relative" }}>
      {r.voided && (
        <p role="status" style={{ border: "2px solid var(--coral-ink)", color: "var(--coral-ink)", padding: "8px 12px", fontWeight: 600, marginBottom: "16px" }}>
          VOID. This receipt has been cancelled and is not valid for a tax deduction.
        </p>
      )}
      <header style={{ marginBottom: "20px" }}>
        <h1 className="h-md" style={{ marginBottom: "4px" }}>{s.legal_name || missing}</h1>
        <p className="small" style={{ whiteSpace: "pre-wrap" }}>{s.registered_address || missing}</p>
        <p className="small">PAN: {s.trust_pan || missing}</p>
        <p className="small">12A / 12AB registration: {s.reg_12a_number || missing}</p>
        <p className="small">
          80G registration: {s.reg_80g_number || missing}
          {s.reg_80g_valid_from && `, valid from ${formatDate(s.reg_80g_valid_from)}`}
          {s.reg_80g_valid_to && ` to ${formatDate(s.reg_80g_valid_to)}`}
        </p>
      </header>
      <h2 className="h-sm" style={{ marginBottom: "8px" }}>{s.reg_80g_number ? "Receipt for donation under section 80G of the Income-tax Act, 1961" : "Receipt for donation"}</h2>
      <dl>
        {lines.map(([k, v]) => (
          <div key={k} style={row}>
            <dt className="small">{k}</dt>
            <dd style={{ whiteSpace: "pre-wrap", margin: 0 }}>{v}</dd>
          </div>
        ))}
      </dl>
      {s.reg_80g_number && (
        <p className="small" style={{ marginTop: "16px" }}>
          Donations in cash above ₹2,000 are not eligible for deduction under section 80G. The deduction is allowed on the basis of the Form 10BE certificate issued after the Foundation files Form 10BD.
        </p>
      )}
      <footer style={{ marginTop: "32px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, short-lived */}
        {signatureUrl && <img src={signatureUrl} alt={`Signature of ${s.signatory_name ?? "the signatory"}`} style={{ maxHeight: "60px", width: "auto" }} />}
        <p>{s.signatory_name || missing}</p>
        <p className="small">{s.signatory_designation || "Authorised signatory"}</p>
      </footer>
    </article>
  );
}
