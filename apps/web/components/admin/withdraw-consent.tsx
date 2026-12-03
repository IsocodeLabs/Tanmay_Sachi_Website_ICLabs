"use client";

import { useActionState } from "react";
import type { WithdrawalReport } from "@/app/admin/(app)/media/actions";
import { Button } from "@/components/ui/primitives";

const PURGE_LABEL = { purged: "purged from the CDN", failed: "CDN purge failed", not_configured: "CDN purge not configured yet: copies may stay cached until they expire" };

/** Withdraws consent and shows what was affected, path by path (TDD §9.3 step 5). */
export function WithdrawConsent({ available, action }: { available: boolean; action: (prev: WithdrawalReport, form: FormData) => Promise<WithdrawalReport> }) {
  const [state, run, pending] = useActionState(action, { status: "idle" });

  if (state.status === "done") {
    return (
      <div role="status" style={{ border: "1px solid var(--rule)", padding: "16px" }}>
        <p><strong>Consent withdrawn.</strong> The image is unpublished and its public files are deleted.</p>
        <h3 className="h-sm" style={{ marginTop: "12px" }}>Pages affected</h3>
        {state.affected.length === 0 ? (
          <p className="small">No page records using this image.</p>
        ) : (
          <ul>{state.affected.map((a) => <li key={`${a.entity_type}-${a.entity_id}-${a.slot}`}>{a.entity_type} {a.entity_id}{a.slot && ` (${a.slot})`}: refreshed</li>)}</ul>
        )}
        <h3 className="h-sm" style={{ marginTop: "12px" }}>Public files</h3>
        {state.purges.length === 0 ? (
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
