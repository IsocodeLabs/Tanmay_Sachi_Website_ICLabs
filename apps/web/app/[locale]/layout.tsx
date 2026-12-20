import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { hasPublishedContent } from "@/lib/i18n/content";
import { isIndexable } from "@/lib/seo";
import { routing, type Locale } from "@/i18n/routing";
import { preload } from "react-dom";
import "../fonts.css";
import "../globals.css";

// Typefaces from the Approved Design, self-hosted from public/fonts with the
// same @font-face rules Google Fonts serves the mockup (app/fonts.css). No
// build-time download, and glyphs the families lack (e.g. "→") fall back
// exactly as in the mockup. Preload the Latin files used above the fold.
const PRELOAD_FONTS = [
  "/fonts/inter-tight-normal-latin.woff2",
  "/fonts/instrument-serif-normal-latin.woff2",
];

// Non-production environments are never indexed (TDD §10.7, ROBOTS_MODE).
const indexable = isIndexable(process.env.ROBOTS_MODE);

// The text browser components read. Everything else stays on the server, or each page would carry all of it.
const BROWSER_TEXT = ["Alerts", "AskPage", "Callback", "Contact", "Designations", "EnquiryTypes", "Feedback", "Frequencies", "Give", "Language", "Newsletter", "ServerError", "Shell", "States"];

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

// No page is built ahead: the build has no database, so every server that wakes up would show its first
// visitors the placeholders. Each page is made on its first request and then cached (lib/content, 5 minutes).
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  // A locale whose content is only the English fallback is not offered to
  // search engines (TDD §5.2: alternates only for versions that truly exist).
  const index = indexable && hasLocale(routing.locales, locale) && hasPublishedContent(locale);
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: t("siteName"), template: "%s · Tanmaysaachi" },
    description: t("description"),
    robots: { index, follow: indexable },
    // "./" resolves to the page's own path, so every page is its own canonical.
    // hreflang alternates are declared in the sitemap (app/sitemap.ts), which
    // knows each page's published locales; a layout cannot see the page path.
    alternates: { canonical: "./" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale as Locale);
  for (const href of PRELOAD_FONTS) preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  const messages = Object.fromEntries(Object.entries(await getMessages()).filter(([namespace]) => BROWSER_TEXT.includes(namespace)));
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
