"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Issued } from "@/app/admin/(app)/receipts/actions";
import { Button } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";
import { MODE_LABEL, TYPE_LABEL } from "@/lib/receipts";

export type Unreceipted = {
  id: string;
  amount_paise: number;
  refunded_amount_paise: number;
  received_at: string;
  offline_flag: boolean;
  audit_note: string | null;
  donation_intents: { name: string; email: string; address: string | null } | null;
};

/** The gifts without a receipt. The donor's link is shown here once and never put in a page address, which browsers and servers keep. */
export function IssueReceipts({ gifts, action }: { gifts: Unreceipted[]; action: (prev: Issued | null, form: FormData) => Promise<Issued | null> }) {
  const [issued, run, busy] = useActionState(action, null);
  return (
    <>
      {issued && (
        <p key={issued.id} ref={(el) => el?.focus()} tabIndex={-1} className="small" role="status" style={{ border: "1px solid var(--rule)", padding: "12px", margin: "12px 0" }}>
          Receipt <Link href={`/admin/receipts/${issued.id}`}>{issued.number}</Link> issued. {issued.mailed ? "The link was emailed to the donor." : "It was not emailed: send the donor this link yourself."} The donor&apos;s link, shown only now: <code style={{ wordBreak: "break-all" }}>{issued.link}</code>
        </p>
      )}
      {gifts.length === 0 ? (
        <p className="small" style={{ marginTop: "8px" }}>Every recorded gift has a receipt.</p>
      ) : (
        gifts.map((d) => (
          <form key={d.id} action={run} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", padding: "12px 0", borderBottom: "1px solid var(--rule)" }}>
            <input type="hidden" name="donation_id" value={d.id} />
            <div style={{ flex: "1 1 160px" }}>
              <strong>{formatPaise(d.amount_paise - d.refunded_amount_paise)}</strong>
              <div className="small">{formatDate(d.received_at)} · {d.offline_flag ? `Offline: ${d.audit_note ?? ""}` : "Razorpay"}</div>
            </div>
            {[
              ["donor_name", "Donor name", d.donation_intents?.name],
              ["donor_address", "Donor address", d.donation_intents?.address],
              ["donor_email", "Donor email", d.donation_intents?.email],
            ].map(([n, label, value]) => (
              <div key={n} className="field" style={{ flex: "1 1 180px", marginBottom: 0 }}>
                <label htmlFor={`${n}-${d.id}`}>{label}</label>
                <input id={`${n}-${d.id}`} name={n!} type={n === "donor_email" ? "email" : "text"} defaultValue={value ?? ""} required={n === "donor_name"} />
              </div>
            ))}
            <div className="field" style={{ flex: "1 1 160px", marginBottom: 0 }}>
              <label htmlFor={`mode-${d.id}`}>Mode</label>
              <select id={`mode-${d.id}`} name="mode" defaultValue={d.offline_flag ? "" : "electronic"} required>
                <option value="" disabled>Choose</option>
                {Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="field" style={{ flex: "1 1 140px", marginBottom: 0 }}>
              <label htmlFor={`type-${d.id}`}>Donation type</label>
              <select id={`type-${d.id}`} name="donation_type" defaultValue="others">
                {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <Button type="submit" sm disabled={busy}>Issue receipt</Button>
          </form>
        ))
      )}
    </>
  );
}
