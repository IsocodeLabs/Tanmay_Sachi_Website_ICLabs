"use client";

import { useEffect, useRef, useState } from "react";
import { formatPaise, rupeesToPaise } from "@/lib/format/money";

/**
 * Live effect of a gift (sign 1) or refund (sign -1) on a project's raised
 * figure, before saving (task1 Stage 6.2). Reads its own form's amount field and,
 * without a fixed projectId, its `project_id` select. Display only; the server saves.
 */
export function RaisedPreview({ raised, amountField, projectId, sign }: { raised: Record<string, number>; amountField: string; projectId?: string; sign: 1 | -1 }) {
  const ref = useRef<HTMLOutputElement>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const update = () => {
      const data = new FormData(form);
      const project = projectId ?? String(data.get("project_id") ?? "");
      const paise = rupeesToPaise(String(data.get(amountField) ?? ""));
      const now = raised[project];
      setText(now !== undefined && paise ? `Raised figure ${formatPaise(now)} → ${formatPaise(now + sign * paise)}` : "");
    };
    form.addEventListener("input", update);
    return () => form.removeEventListener("input", update);
  }, [raised, amountField, projectId, sign]);

  return <output ref={ref} className="small" aria-live="polite">{text}</output>;
}
