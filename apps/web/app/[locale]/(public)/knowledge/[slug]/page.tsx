import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ArticleFeedback } from "@/components/knowledge/article-feedback";
import { PrintButton } from "@/components/ui/print-button";
import { getArticleBySlug, getArticles, getRelatedSchemes, type Locale } from "@/lib/content";
import { TextBlock } from "@/components/ui/text-block";
import { articleBlocks } from "@/lib/content/article";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { hasPublishedContent, textLang } from "@/lib/i18n/content";
import { formatDate } from "@/lib/format/date";
import { JsonLd } from "@/components/json-ld";
import { articleLd, breadcrumbLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/page-metadata";
import { siteUrl } from "@/lib/seo";

// Ported from the Approved Design, page #p-article. Reads articles_public; the
// mockup article below stays as the fallback for its own slug while the table is empty.

const FALLBACK_SLUG = "writing-a-project-report-a-bank-will-accept";

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateStaticParams({ params }: { params: { locale: string } }) {
  return (await getArticles(params.locale as Locale).catch(() => [])).map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  // An address with a dot in it skips the middleware, so anything can stand in for the language.
  if (!hasLocale(routing.locales, locale)) notFound();
  const article = await getArticleBySlug(slug, locale);
  if (!article && slug !== FALLBACK_SLUG) notFound();
  const defaults = { title: article?.title ?? "Writing a project report a bank will accept", description: article?.summary };
  return pageMetadata(`/knowledge/${slug}`, locale, defaults, { type: "article", ownImage: true });
}

export default async function ArticlePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const a = await getArticleBySlug(slug, locale);
  if (!a && slug !== FALLBACK_SLUG) notFound();
  const [t, tf] = await Promise.all([getTranslations({ locale, namespace: "ArticlePage" }), getTranslations({ locale, namespace: "Filters" })]);
  // The page's own labels stay in the page's language inside an article shown in English.
  const ui = (!a || a.fellBack) && hasPublishedContent(locale) ? locale : undefined;
  const lang = (text: string | null | undefined) => textLang(locale, text);
  const related = a ? await getRelatedSchemes(locale, "article", a.id) : [];
  const blocks = articleBlocks(a?.body ?? "");
  const contents = blocks.filter((b) => b.heading);
  // content-gap: "Download as PDF" has no approved Hindi yet, so it is English on both sites; drop lang once hi.json has it.
  const pdf = <PrintButton lang="en">{t("downloadPdf")}</PrintButton>;
  return (
    <>
      {a?.fellBack && hasPublishedContent(locale) && <FallbackNotice />}
      {a && <JsonLd data={articleLd(siteUrl(), `${siteUrl()}/${locale}/knowledge/${slug}`, a)} />}
      {a && <JsonLd data={breadcrumbLd(siteUrl(), locale, [[t("knowledge"), "/knowledge"], [a.title, `/knowledge/${slug}`]])} />}
      <div className="pagehead" lang={a?.fellBack ? "en" : undefined}>
        <div className="wrap">
          <p className="small print-only" lang="en">
            Tanmaysaachi Mahila Empower Foundation
            <br />
            {`${siteUrl()}/${locale}/knowledge/${slug}`}
          </p>
          <div className="crumb" lang={ui}>
            <Link href="/">
              {t("home")}
            </Link>
            {" "}
            /
            {" "}
            <Link href="/knowledge">
              {t("knowledge")}
            </Link>
            {" "}
            / {tf(`kind.${a?.kind ?? "guide"}`)}
          </div>
          {a ? (
            <div className="arthead">
              <div className="kind" lang={ui} style={{ fontSize: "13px", fontWeight: "500", color: "var(--coral-ink)" }}>
                {tf(`kind.${a.kind}`)}{a.topic && <> · <span lang={lang(a.topic)}>{a.topic}</span></>}
              </div>
              <h1 className="h-xl" style={{ marginTop: "10px" }}>
                {a.title}
              </h1>
              {a.summary && (
                <p className="lede" style={{ marginTop: "16px" }}>
                  {a.summary}
                </p>
              )}
              <div className="hitmeta" lang={ui} style={{ marginTop: "18px" }}>
                {a.read_minutes !== null && <span className="small">{t("minRead", { n: a.read_minutes })}</span>}
                {a.published_at && <span className="small">{t("published", { date: formatDate(a.published_at, locale, { month: "long" }) })}</span>}{" "}
                {a.updated_at && a.published_at && a.updated_at.slice(0, 10) > a.published_at.slice(0, 10) && (
                  <span className="small">{t("updated", { date: formatDate(a.updated_at, locale, { month: "long" }) })}</span>
                )}{" "}
                {locale === "hi" && !a.fellBack && <span className="small">{t("inHindi")}</span>}
                {pdf}
              </div>
            </div>
          ) : (
            <div className="arthead" lang="en">
              <div className="kind" style={{ fontSize: "13px", fontWeight: "500", color: "var(--coral-ink)" }}>
                Guide · Credit and finance
              </div>
              <h1 className="h-xl" style={{ marginTop: "10px" }}>
                Writing a project report a bank will accept
              </h1>
              <p className="lede" style={{ marginTop: "16px" }}>
                Most first applications are not rejected because the applicant is ineligible. They are rejected because the project report is thin.
              </p>
              <div className="hitmeta" style={{ marginTop: "18px" }}>
                <span className="small">
                  12 min read
                </span>
                <span className="small">
                  Updated 14 August 2026
                </span>
                {" "}
                <span className="small">
                  Available in <span lang="hi">हिंदी</span>
                </span>
                {pdf}
              </div>
            </div>
          )}
        </div>
      </div>
      <section lang={a?.fellBack ? "en" : undefined}>
        <div className="wrap">
          <div className="two lean" style={{ gap: "clamp(26px,5vw,80px)" }}>
            <div className="artbody" lang={a ? undefined : "en"}>
              {a ? (
                // body is plain text ({text}); blank lines separate paragraphs, "## " starts a heading.
                blocks.map((b, i) => (b.heading ? <h2 key={i} id={b.id}>{b.text}</h2> : <TextBlock key={i} block={b} />))
              ) : (
              <>
              <p>
                A branch manager reading a loan application under Mudra or PMEGP is not asking whether you deserve the money. They are asking a narrower question: if this business does not work, will the file show that I did my job properly? Everything in a good project report answers that question.
              </p>
              <p>
                This guide assumes a first-time applicant, a business under ₹10 lakh, and no accountant. It takes about a day to do properly.
              </p>
              <h2 id="s1">
                1. Say what the business is in one sentence
              </h2>
              <p>
                Not &quot;tailoring and related activities.&quot; Write &quot;a tailoring unit stitching school uniforms and blouses, operating from a rented room in the village market, run by me with one helper.&quot; A reader who cannot picture the business in ten seconds will not read the next page carefully.
              </p>
              <h2 id="s2">
                2. Show that you already know the trade
              </h2>
              <p>
                This is the single most persuasive page in the file, and the one most applicants skip. Include whichever of these you have:
              </p>
              <ul>
                <li>
                  Training certificates, even short ones
                </li>
                <li>
                  How long you have done this work, including unpaid or home-based work
                </li>
                <li>
                  Photographs of what you have made
                </li>
                <li>
                  Names of people who already buy from you, and roughly how much
                </li>
              </ul>
              <p>
                Existing informal income is not a weakness in the file. It is evidence. Say it plainly.
              </p>
              <h2 id="s3">
                3. Cost the machine, not the dream
              </h2>
              <p>
                List every item you will buy with actual quoted prices, on the supplier&apos;s letterhead if you can get it. Two quotes for anything above ₹25,000. A cost sheet with round numbers reads as guesswork; a cost sheet with ₹8,340 in it reads as someone who has been to the shop.
              </p>
              <blockquote>
                A cost sheet with round numbers reads as guesswork. A cost sheet with ₹8,340 in it reads as someone who has been to the shop.
              </blockquote>
              <h2 id="s4">
                4. Be honest about the working capital
              </h2>
              <p>
                Most first businesses fail on working capital, not on equipment, and experienced lenders know this. Show three months of cloth, thread, electricity, rent and your own basic drawings. Asking for slightly more and justifying it is stronger than asking for too little and going back in month four.
              </p>
              <h2 id="s5">
                5. Make the income projection boring
              </h2>
              <p>
                Pieces per day, days per month, price per piece, minus material cost. One table. Use a conservative number and say why it is conservative. Projections that show a business tripling in year two are read as fiction and they weaken the whole file.
              </p>
              <h2 id="s6">
                6. Name your buyers
              </h2>
              <p>
                &quot;Local market&quot; is not a market. Two schools, one boutique and the weekly haat is a market. If you have spoken to them, say so and give the name of the person you spoke to.
              </p>
              <h2 id="s7">
                7. Attach the documents in the order the form lists them
              </h2>
              <p>
                Aadhaar, PAN, address proof, Udyam registration, caste certificate if you are claiming a special category, quotations, photographs, bank statements. Number the pages. An organised file is read differently from a loose bundle, and that difference is not rational, but it is real.
              </p>
              <h2 id="s8">
                Before you go to the branch
              </h2>
              <ul>
                <li>
                  Complete Udyam registration first. It is free and it takes twenty minutes.
                </li>
                <li>
                  Ask whether the branch will cover the loan under CGTMSE. This is the mechanism that removes the collateral requirement, and it is the lender&apos;s decision, not yours.
                </li>
                <li>
                  Take two copies. Leave one, keep one with the date and the name of the officer you gave it to.
                </li>
                <li>
                  If it is refused, ask for the reason in writing. Most refusals are fixable, and a written reason tells you what to fix.
                </li>
              </ul>
              </>
              )}
              <div className="sources">
                {a && a.sources.length > 0 && (
                <>
                <h2 className="h-sm" lang={ui}>
                  {t("sources")}
                </h2>
                <ul>
                  {a.sources.map((src) => (
                    <li key={src.url + src.title}>
                      <a href={src.url} rel="noopener noreferrer" target="_blank" lang={lang(src.title)}>{src.title}</a>
                      {src.date && <> · {formatDate(src.date, locale, { month: "long" })}</>}
                    </li>
                  ))}
                </ul>
                </>
                )}
                {!a && (
                <>
                <h2 className="h-sm">
                  Sources and further reading
                </h2>
                <ul>
                  <li>
                    Pradhan Mantri Mudra Yojana — official scheme documentation, mudra.org.in
                  </li>
                  <li>
                    PMEGP application guidelines — KVIC online portal, kviconline.gov.in
                  </li>
                  <li>
                    Credit Guarantee Fund Trust for Micro and Small Enterprises — cgtmse.in
                  </li>
                  <li>
                    Udyam registration portal — udyamregistration.gov.in
                  </li>
                </ul>
                </>
                )}
                <p className="small" lang={ui} style={{ marginTop: a ? undefined : "16px" }}>
                  {t("disclaimer")}
                </p>
              </div>
              <ArticleFeedback slug={slug} lang={ui} />
            </div>
            <aside>
              {a && (contents.length > 0 || related.length > 0) && (
                <div className="toc">
                  {contents.length > 0 && (
                    <nav aria-labelledby="toc-title">
                      <h2 id="toc-title" lang={ui}>{t("onThisPage")}</h2>
                      {contents.map((h) => (
                        <a key={h.id} href={`#${h.id}`}>{h.text}</a>
                      ))}
                    </nav>
                  )}
                  {related.length > 0 && (
                    <div style={contents.length > 0 ? { marginTop: "22px", paddingTop: "18px", borderTop: "1px solid var(--rule)" } : undefined}>
                      <h2 lang={ui}>{t("relatedSchemes")}</h2>
                      {related.map((s) => (
                        <Link key={s.id} href={`/schemes/${s.slug}`} lang={lang(s.title)}>{s.title}</Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {!a && (
              <div className="toc" lang="en">
                <h2>
                  On this page
                </h2>
                <a href="#s1">
                  Say what the business is
                </a>
                {" "}
                <a href="#s2">
                  Show you know the trade
                </a>
                {" "}
                <a href="#s3">
                  Cost the machine
                </a>
                {" "}
                <a href="#s4">
                  Working capital
                </a>
                {" "}
                <a href="#s5">
                  Income projection
                </a>
                {" "}
                <a href="#s6">
                  Name your buyers
                </a>
                {" "}
                <a href="#s7">
                  Document order
                </a>
                {" "}
                <a href="#s8">
                  Before the branch
                </a>
                <div style={{ marginTop: "22px", paddingTop: "18px", borderTop: "1px solid var(--rule)" }}>
                  <h2>
                    Related schemes
                  </h2>
                  <Link href="/schemes">
                    Mudra Yojana
                  </Link>
                  {" "}
                  <Link href="/schemes">
                    PMEGP
                  </Link>
                  {" "}
                  <Link href="/schemes">
                    CGTMSE
                  </Link>
                </div>
              </div>
              )}
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
