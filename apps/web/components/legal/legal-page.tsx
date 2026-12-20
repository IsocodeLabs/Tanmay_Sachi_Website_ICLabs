import type { Metadata } from "next";
import { ACCESSIBILITY_TEXT, ReportProblem } from "@/components/legal/accessibility";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { TextBlock } from "@/components/ui/text-block";
import { getPage, type Locale } from "@/lib/content";
import { articleBlocks } from "@/lib/content/article";
import { hasPublishedContent } from "@/lib/i18n/content";
import { pageMetadata } from "@/lib/page-metadata";
import { PAGE_DEFAULTS } from "@/lib/seo";
import { Link } from "@/i18n/navigation";

// One template for the legal pages (TDD Appendix A): the text is the published
// site page with the same key (admin "Site pages"); until then a plain notice says so.

export const LEGAL_PAGES = {
  privacy: PAGE_DEFAULTS["/privacy"].title,
  terms: PAGE_DEFAULTS["/terms"].title,
  "donation-policy": PAGE_DEFAULTS["/donation-policy"].title,
  "refund-policy": PAGE_DEFAULTS["/refund-policy"].title,
  grievance: PAGE_DEFAULTS["/grievance"].title,
  accessibility: PAGE_DEFAULTS["/accessibility"].title,
} as const;
export type LegalKey = keyof typeof LEGAL_PAGES;

/** Shown, in English, until staff publish the page. */
export const DEFAULT_BODY: Partial<Record<LegalKey, string>> = { accessibility: ACCESSIBILITY_TEXT };

type Props = { params: Promise<{ locale: string }> };

export const legalMetadata = (key: LegalKey) => async ({ params }: Props): Promise<Metadata> => {
  const locale = (await params).locale as Locale;
  const page = await getPage(key, locale);
  return pageMetadata(`/${key}`, locale, { title: page?.title ?? LEGAL_PAGES[key] });
};

export const legalPage = (key: LegalKey) =>
  async function LegalPage({ params }: Props) {
    const locale = (await params).locale as Locale;
    const page = await getPage(key, locale);
    const body = page ? page.body : DEFAULT_BODY[key];
    const fellBack = page ? page.fellBack : Boolean(body) && locale !== "en";
    return (
      <>
        {fellBack && hasPublishedContent(locale) && <FallbackNotice />}
        <div className="pagehead" lang={fellBack ? "en" : undefined}>
          <div className="wrap">
            <div className="crumb">
              <Link href="/">Home</Link> / {page?.title ?? LEGAL_PAGES[key]}
            </div>
            <h1 className="h-xl" style={{ maxWidth: "20ch" }}>
              {page?.title ?? LEGAL_PAGES[key]}
            </h1>
          </div>
        </div>
        <section lang={fellBack ? "en" : undefined}>
          <div className="wrap">
            <div className="artbody" style={{ maxWidth: "68ch" }}>
              {body ? (
                articleBlocks(body).map((b, i) => (b.heading ? <h2 key={i} className="h-md" style={{ margin: "38px 0 12px" }}>{b.text}</h2> : <TextBlock key={i} block={b} />))
              ) : (
                <p className="ph">This page is awaiting the Foundation&apos;s text.</p>
              )}
              {key === "accessibility" && <ReportProblem locale={fellBack ? "en" : locale} />}
            </div>
          </div>
        </section>
      </>
    );
  };
