/** "2026-08-28" → "28 Aug 2026" / "28 अग॰ 2026", on the India calendar day whatever the server's time zone. */
export function formatDate(iso: string, locale: "en" | "hi" = "en", options: Intl.DateTimeFormatOptions = { month: "short" }): string {
  return new Intl.DateTimeFormat(`${locale}-IN`, { timeZone: "Asia/Kolkata", day: "numeric", year: "numeric", ...options }).format(new Date(iso));
}
