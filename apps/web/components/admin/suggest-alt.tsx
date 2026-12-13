"use client";

import { useState, useTransition } from "react";
import type { AltSuggestion } from "@/lib/admin/alt-text";
import { Button } from "@/components/ui/primitives";

/** Fills the form's English alt field (#en_alt) with a suggestion to edit. It never saves: the person selects Save. */
export function SuggestAlt({ action }: { action: () => Promise<AltSuggestion> }) {
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  function suggest() {
    setMessage("");
    start(async () => {
      const result = await action().catch((): AltSuggestion => ({ error: "No suggestion just now. Try again later." }));
      if ("error" in result) return setMessage(result.error);
      const field = document.getElementById("en_alt") as HTMLInputElement | null;
      if (!field) return;
      const before = field.value;
      field.value = result.alt;
      setMessage(`Suggestion added to the English alt text below. Check it against the image, edit it, then save.${before ? ` It was: "${before}"` : ""}`);
      field.focus();
    });
  }

  return (
    <div style={{ marginTop: "16px" }}>
      <Button ghost sm disabled={pending} onClick={suggest} aria-describedby="suggest-alt-about">
        {pending ? "Looking at the image…" : "Suggest alt text"}
      </Button>
      <p id="suggest-alt-about" className="small" style={{ marginTop: "6px" }}>Sends this image to Google&apos;s Gemini model. Nothing is saved until you save.</p>
      <p className="small" role="status" style={{ marginTop: "6px" }}>{message}</p>
    </div>
  );
}
