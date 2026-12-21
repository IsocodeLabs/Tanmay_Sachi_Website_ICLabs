import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { allRows } from "@/lib/all-rows";
import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";
import { byDonor, MODE_LABEL, registration, TYPE_LABEL, type Receipt } from "@/lib/receipts";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { loadSettings, RECEIPT_COLUMNS } from "../data";

export const metadata: Metadata = { title: "Form 10BE" };

const cell = { padding: "6px 8px 6px 0", borderBottom: "1px solid var(--rule)", textAlign: "left", verticalAlign: "top" } as const;

/*
 * Form 10BE certificates (Rule 18AB), one per donor, from the year's live
 * receipts and the Form 10BD acknowledgement staff entered. Printable; each
 * certificate starts a new page.
 * shortcut: built from our own records; if the portal issues its own 10BE download for the filing, send that instead.
 */
export default async function Form10bePage({ searchParams }: { searchParams: Promise<{ fy?: string }> }) {
  await requireStaff("administrator");
  const { fy = "" } = await searchParams;
  if (!/^\d{4}-\d{2}$/.test(fy)) notFound();
  const db = await adminDb();
  const [{ data: filing }, { data: receipts, error }, s] = await Promise.all([
    db.from("form_10bd_filings").select("acknowledgement_number, filed_on").eq("financial_year", fy).maybeSingle(),
    allRows((from, to) => db.from("receipts").select(RECEIPT_COLUMNS).eq("financial_year", fy).is("voided_at", null).order("serial").range(from, to).returns<Receipt[]>()),
    loadSettings(db),
  ]);
  if (error) throw new Error("Could not read every receipt."); // some certificates missing would go unnoticed
  if (!filing) {
    return (
      <>
        <h1 className="h-xl">Form 10BE, {fy}</h1>
        <p className="lede">Enter the Form 10BD acknowledgement number for {fy} on the Receipts page first.</p>
      </>
    );
  }
  const donors = byDonor(receipts, s).map((group) => ({ group, reg: registration(group[0]!, s) }));

  return (
    <>
      <h1 className="h-xl">Form 10BE, {fy}</h1>
      <p className="small" style={{ marginBottom: "20px" }}>{donors.length} certificates. Use your browser&apos;s Print to print or save as PDF.</p>
      <div className="print-doc">
        {donors.map(({ group, reg }, i) => (
          <article key={group[0]!.id} className="page-break" style={{ maxWidth: "760px", border: "1px solid var(--rule)", padding: "32px", marginBottom: "32px" }}>
            <h2 className="h-md">Form No. 10BE</h2>
            <p className="small" style={{ marginBottom: "16px" }}>Certificate of donation under section 80G(5)(ix) of the Income-tax Act, 1961 (see rule 18AB)</p>
            <dl style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: "4px 12px", marginBottom: "16px" }}>
              <dt className="small">Certificate</dt><dd>{`${filing.acknowledgement_number}/${i + 1}`}</dd>
              <dt className="small">Name of the reporting person</dt><dd>{s.legal_name ?? "—"}</dd>
              <dt className="small">PAN of the reporting person</dt><dd>{s.trust_pan ?? "—"}</dd>
              <dt className="small">Address</dt><dd style={{ whiteSpace: "pre-wrap" }}>{s.registered_address ?? "—"}</dd>
              <dt className="small">Unique Registration Number (80G)</dt><dd>{reg.reg_80g_number ?? "—"}</dd>
              <dt className="small">Date of issuance of URN</dt><dd>{reg.reg_80g_valid_from ? formatDate(reg.reg_80g_valid_from) : "—"}</dd>
              <dt className="small">Form 10BD acknowledgement</dt><dd>{filing.acknowledgement_number}, filed {formatDate(filing.filed_on)}</dd>
              <dt className="small">Financial year</dt><dd>{fy}</dd>
              <dt className="small">Name of donor</dt><dd>{group[0]!.donor_name}</dd>
              <dt className="small">Address of donor</dt><dd style={{ whiteSpace: "pre-wrap" }}>{group[0]!.donor_address ?? "—"}</dd>
              {/* shortcut: donor PAN/Aadhaar not shown because it is not stored (no KMS); add once PAN collection is enabled. */}
              <dt className="small">Donor ID (PAN / Aadhaar)</dt><dd>—</dd>
              <dt className="small">Section</dt><dd>Section 80G</dd>
            </dl>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th scope="col" style={cell}>Receipt</th>
                  <th scope="col" style={cell}>Date</th>
                  <th scope="col" style={cell}>Donation type</th>
                  <th scope="col" style={cell}>Mode of receipt</th>
                  <th scope="col" style={cell}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {group.map((r) => (
                  <tr key={r.id}>
                    <td style={cell}>{r.receipt_number}</td>
                    <td style={cell}>{formatDate(r.received_at)}</td>
                    <td style={cell}>{TYPE_LABEL[r.donation_type]}</td>
                    <td style={cell}>{MODE_LABEL[r.mode]}</td>
                    <td style={cell}>{formatPaise(r.amount_paise)}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" colSpan={4} style={cell}>Total</th>
                  <td style={cell}>{formatPaise(group.reduce((sum, r) => sum + r.amount_paise, 0))}</td>
                </tr>
              </tbody>
            </table>
            <footer style={{ marginTop: "32px" }}>
              <p>{s.signatory_name ?? "—"}</p>
              <p className="small">{s.signatory_designation ?? "Authorised signatory"}</p>
            </footer>
          </article>
        ))}
      </div>
    </>
  );
}
