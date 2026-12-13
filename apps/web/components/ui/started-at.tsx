"use client";

import { useEffect, useState } from "react";

/**
 * When the visitor opened the form; the server refuses forms sent faster than a person types.
 * Set again in the browser because these pages are prerendered, so the first value is the build time.
 * Without JavaScript that old value stays, which lets the form through.
 */
export function StartedAt() {
  const [at, setAt] = useState(() => Date.now());
  useEffect(() => setAt(Date.now()), []);
  return <input type="hidden" name="started_at" value={at} suppressHydrationWarning />;
}
