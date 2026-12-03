/*
 * Money is stored as whole paise (TDD §7.1). Convert at the edges only, using
 * string arithmetic so no amount ever passes through a floating-point number.
 */

/** "1,30,000" or "₹2,500.50" → paise; null for anything that is not a non-negative rupee amount. */
export function rupeesToPaise(input: string): number | null {
  const s = input.replace(/[₹,\s]/g, "");
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? paise : null;
}

/** 13000000 → "₹1,30,000" (Indian grouping in both locales); shows paise only when there are some. */
export function formatPaise(paise: number, locale: "en" | "hi" = "en"): string {
  return new Intl.NumberFormat(`${locale}-IN`, {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}
