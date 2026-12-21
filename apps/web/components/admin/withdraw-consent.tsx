"use client";

import { useActionState } from "react";
import type { WithdrawalReport } from "@/app/admin/(app)/media/actions";
import { usageText } from "@/app/admin/(app)/media/usage";
import { Button } from "@/components/ui/primitives";

const PURGE_LABEL = { purged: "purged from the CDN", failed: "CDN purge failed", not_configured: "CDN purge not configured yet: copies may stay cached until they expire" };
// Every page that used the picture is refreshed; receipts are not pages (0039).
const EFFECT: Record<string, string> = { receipt_signature: "left off new receipts", issued_receipt: "they keep it" };

/** Withdraws consent and shows what was affected, path by path (TDD §9.3 step 5). */
export function WithdrawConsent({ available, filesLeft, action }: { available: boolean; filesLeft: boolean; action: (prev: WithdrawalReport, form: FormData) => Promise<WithdrawalReport> }) {
  const [state, run, pending] = useActionState(action, { status: "idle" });

  if (state.status === "done") {
    // Turns false once a second try has deleted them.
    const left = !state.purges && filesLeft;
    return (
      <div role="status" style={{ border: "1px solid var(--rule)", padding: "16px" }}>
        <p><strong>Consent withdrawn.</strong> The image is unpublished{left ? "." : " and its public files are deleted."}</p>
        <h3 className="h-sm" style={{ marginTop: "12px" }}>Where it was used</h3>
        {state.affected.length === 0 ? (
          <p className="small">Nowhere.</p>
        ) : (
          <ul>{state.affected.map((a) => <li key={`${a.entity_type}-${a.entity_id}-${a.slot}`}>{usageText(a)}: {EFFECT[a.entity_type] ?? "refreshed"}</li>)}</ul>
        )}
        <h3 className="h-sm" style={{ marginTop: "12px" }}>Public files</h3>
        {left ? (
          <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>They could not be deleted, so anyone with their address can still open them. Select <strong>Delete public files</strong> at the top of this page to try again.</p>
        ) : !state.purges ? (
          <p className="small">Deleted at the second try.</p>
        ) : state.purges.length === 0 ? (
          <p className="small">None were public.</p>
        ) : (
          <ul>{state.purges.map((p) => <li key={p.path} className="small">{p.path}: deleted; {PURGE_LABEL[p.status]}</li>)}</ul>
        )}
      </div>
    );
  }

  if (!available) return null;
  return (
    <form action={run}>
      <label style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "12px" }}>
        <input type="checkbox" name="confirm" style={{ width: "auto" }} />
        The person (or their guardian) has withdrawn consent
      </label>
      {state.status === "error" && <p className="small" role="alert" style={{ color: "var(--coral-ink)", marginBottom: "12px" }}>{state.message}</p>}
      <Button type="submit" ghost disabled={pending}>Withdraw consent</Button>
    </form>
  );
}
