import type { Locale } from "@/i18n/routing";

/** The Foundation approved the Hindi (messages/hi.json) on 21 December 2026. */
export const HINDI_APPROVED = true;

/**
 * Whether a locale's pages are shown in that language. Were approval
 * withdrawn (false above), the Hindi would be a draft again: shown with a notice on dev and test, never on a launched site (ROBOTS_MODE=index),
 * where /hi keeps showing the English page with the fallback notice.
 */
export function hasPublishedContent(locale: Locale): boolean {
  return locale === "en" || HINDI_APPROVED || process.env.ROBOTS_MODE !== "index";
}
