"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/primitives";

type Item = { locale: "en" | "hi"; label: string; exists: boolean; published: boolean; blockedReason?: string };

/**
 * Per-language publish state (TDD §9.4). A disabled button always says why
 * (App. B "seed safety": publish disabled with a stated reason).
 */
export function PublishControls({
  items,
  action,
}: {
  items: Item[];
  action: (locale: "en" | "hi", publish: boolean) => Promise<{ ok: boolean; message: string }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [done, setDone] = useState("");

  return (
    <div style={{ display: "flex", gap: "24px", flexWrap: "wrap", margin: "8px 0 24px" }}>
      {items.map((item) => {
        const reason = !item.exists ? `Write the ${item.label} version first.` : item.published ? undefined : item.blockedReason;
        return (
          <div key={item.locale} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="small">
              {item.label}: <strong>{item.published ? "Published" : "Draft"}</strong>
            </span>
            <Button
              sm
              ghost={item.published}
              disabled={pending || Boolean(reason)}
              aria-describedby={reason ? `why-${item.locale}` : undefined}
              onClick={() =>
                start(async () => {
                  const res = await action(item.locale, !item.published);
                  setMessage(res.ok ? "" : res.message);
                  setDone(res.ok ? `${item.label} ${item.published ? "withdrawn" : "published"}.` : "");
                  router.refresh();
                })
              }
            >
              {item.published ? "Withdraw" : "Publish"}<span className="sr-only"> {item.label}</span>
            </Button>
            {reason && (
              <span className="small" id={`why-${item.locale}`}>
                {reason}
              </span>
            )}
          </div>
        );
      })}
      <span className="sr-only" role="status">{done}</span>
      {items.some((item) => item.published) && (
        <p className="small" style={{ width: "100%" }}>
          A published language is live: saving changes its page at once.
        </p>
      )}
      {message && (
        <p className="small" role="alert" style={{ color: "var(--coral-ink)", width: "100%" }}>
          {message}
        </p>
      )}
    </div>
  );
}
