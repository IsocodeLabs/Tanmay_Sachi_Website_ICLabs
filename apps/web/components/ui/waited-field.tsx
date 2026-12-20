"use client";

import { useEffect, useState } from "react";
import { MIN_FILL_MS } from "@/lib/forms/client";

/**
 * Tells the server whether the form was open long enough for a person to fill it.
 * Timed in the browser, never by comparing clocks: a visitor's clock can be wrong.
 * Without JavaScript the value stays "1", which lets the form through.
 */
export function WaitedField() {
  const [waited, setWaited] = useState("1");
  useEffect(() => {
    setWaited("");
    const timer = setTimeout(() => setWaited("1"), MIN_FILL_MS);
    return () => clearTimeout(timer);
  }, []);
  return <input type="hidden" name="waited" value={waited} />;
}
