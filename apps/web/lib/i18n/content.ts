import type { Locale } from "@/i18n/routing";

/** Set to true only once the Foundation's named person has approved the Hindi (messages/hi.json). */
export const HINDI_APPROVED = false;

/**
 * Whether a locale's pages are shown in that language. Until the Hindi is approved it is an
 * AI draft: shown with a notice on dev and test, never on a launched site (ROBOTS_MODE=index),
 * where /hi keeps showing the English page with the fallback notice.
 */
export function hasPublishedContent(locale: Locale): boolean {
  return locale === "en" || HINDI_APPROVED || process.env.ROBOTS_MODE !== "index";
}
