import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { JsonLd } from "@/components/json-ld";
import { faqLd } from "@/lib/json-ld";
import { AskJumpChips } from "@/components/ask/ask-jump-chips";
import { Button } from "@/components/ui/primitives";
import { getCuratedQuestions, type Locale } from "@/lib/content";
import { formatDate } from "@/lib/format/date";
import { textLang } from "@/lib/i18n/content";

type T = Awaited<ReturnType<typeof getTranslations<"AskPage">>>;
/** "3 schemes · 1 guide · Updated 28 August". */
const answerLine = (q: Awaited<ReturnType<typeof getCuratedQuestions>>[number], locale: Locale, t: T) =>
  [
    q.scheme_count ? t("schemes", { n: q.scheme_count }) : null,
    q.article_count ? t("guides", { n: q.article_count }) : null,
    q.updated_at ? t("updated", { date: formatDate(q.updated_at, locale, { month: "long", year: undefined }) }) : null,
  ].filter(Boolean).join(" · ");

// Ported from the Approved Design, page #p-search. "People near you are asking"
// reads curated_questions_public; the mockup questions stay as the fallback.

export const generateMetadata = staticMetadata("/ask");

export default async function AskPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "AskPage" });
  const questions = (await getCuratedQuestions(locale)).filter((q) => q.question);
  return (
    <>
      <JsonLd data={faqLd(questions.map((q) => ({ question: q.question, answer: q.answer ?? "" })))} />
      <div className="pagehead">
        <div className="wrap">
          <h1 className="h-xl" style={{ maxWidth: "14ch" }}>
            {t("title")}
          </h1>
          <p className="lede" style={{ marginTop: "14px" }}>
            {t("lede")}
          </p>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          <form className="askbox" action={`/${locale}/search`} role="search">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#5F656C" strokeWidth="1.7" strokeLinecap="round" style={{ flex: "none" }} aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.6-3.6" />
            </svg>
            {" "}
            <input id="askq2" name="q" required aria-label={t("title")} placeholder={t("placeholder")} />
            {" "}
            <Button sm type="submit">
              {t("find")}
            </Button>
          </form>
          <AskJumpChips />
          <div style={{ marginTop: "26px" }}>
            <h2 className="h-sm">
              {t("peopleAsking")}
            </h2>
            {questions.length ? (
              // The answer line counts the published schemes and articles staff linked (GAP 18).
              // content-gap: a question links to the scheme list or the library, not to its own answers page
              questions.map((q, i) => {
                const line = answerLine(q, locale, t);
                return (
                  <Link key={q.id} className="mtile" style={i === 0 ? { marginTop: "12px" } : undefined} href={q.scheme_count ? "/schemes" : "/knowledge"}>
                    <span className="ic" aria-hidden="true">?</span>
                    <div>
                      <h3 lang={textLang(locale, q.question)}>{q.question}</h3>
                      {q.answer && <p lang={textLang(locale, q.answer)}>{q.answer}</p>}
                      {line && <p>{line}</p>}
                    </div>
                  </Link>
                );
              })
            ) : (
            <>
            <Link className="mtile" style={{ marginTop: "12px" }} href="/schemes" lang="en">
              <span className="ic" aria-hidden="true">
                ?
              </span>
              <div>
                <h3>
                  Can I get a loan without any property?
                </h3>
                <p>
                  3 schemes · 1 guide
                </p>
              </div>
            </Link>
            {" "}
            <Link className="mtile" href="/knowledge" lang="en">
              <span className="ic" aria-hidden="true">
                ?
              </span>
              <div>
                <h3>
                  How do I do Udyam registration?
                </h3>
                <p>
                  Step-by-step guide · 9 min
                </p>
              </div>
            </Link>
            {" "}
            <Link className="mtile" href="/schemes" lang="en">
              <span className="ic" aria-hidden="true">
                ?
              </span>
              <div>
                <h3>
                  What has changed in Stand-Up India?
                </h3>
                <p>
                  Updated 28 August
                </p>
              </div>
            </Link>
            </>
            )}
          </div>
          <div className="escalate" style={{ marginTop: "24px" }}>
            <div style={{ flex: "1", minWidth: "200px" }}>
              <strong style={{ fontSize: "15.5px" }}>
                {t("talk")}
              </strong>
              <p className="small" style={{ marginTop: "3px" }}>
                {t("leaveNumber")}
              </p>
            </div>
            <Button sm href="/callback">
              {t("requestCallback")}
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
