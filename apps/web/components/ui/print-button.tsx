"use client";

import type { ReactNode } from "react";

/** Opens the browser's print window, where "Save as PDF" is a choice. What prints is set in globals.css (@media print). */
export function PrintButton({ lang, children }: { lang?: string; children: ReactNode }) {
  return (
    <button type="button" className="tlink" lang={lang} onClick={() => window.print()}>
      {children}
    </button>
  );
}
