import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { Button } from "@/components/ui/primitives";
import { SEARCH_MAX, searchSite, type Locale } from "@/lib/content";
import { hasPublishedContent, textLang } from "@/lib/i18n/content";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

// Site search over published schemes, articles and projects (search_public, 0026).
// A plain GET form, so it works without JavaScript. Design approval pending: house
// classes only (.pagehead, .askbox, .artlist/.art from the knowledge base).

// Results pages are thin and endless; keep them out of the index, follow the links.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: "SearchPage" });
  return { title: t("title"), robots: { index: false, follow: true } };
}

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "SearchPage" });
  const raw = (await searchParams).q;
  const q = ((Array.isArray(raw) ? raw[0] : raw) ?? "").slice(0, SEARCH_MAX).trim();
  const hits = q ? await searchSite(locale, q) : [];
  return (
    <>
      {hits.some((h) => h.fellBack) && hasPublishedContent(locale) && <FallbackNotice />}
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">{t("home")}</Link> / {t("title")}
          </div>
          <h1 className="h-xl">{t("title")}</h1>
          <form method="get" role="search" className="askbox" style={{ marginTop: "22px", maxWidth: "64ch", borderRadius: "0" }}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#5F656C" strokeWidth="1.7" strokeLinecap="round" style={{ flex: "none" }} aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.6-3.6" />
            </svg>{" "}
            <input type="search" name="q" defaultValue={q} maxLength={SEARCH_MAX} aria-label={t("field")} placeholder={t("field")} />{" "}
            <Button sm type="submit">
              {t("title")}
            </Button>
          </form>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          {!q ? (
            <p className="body">{t("prompt")}</p>
          ) : hits.length ? (
            <>
              <p className="small" aria-live="polite">
                {t("results", { n: hits.length, q })}
              </p>
              <div className="artlist" style={{ marginTop: "12px" }}>
                {hits.map((h) => (
                  <Link key={`${h.kind}:${h.id}`} className="art" href={h.href}>
                    <div>
                      <div className="kind">{t(`kind.${h.kind}`)}</div>
                    </div>
                    <div>
                      <h2 lang={textLang(locale, h.title)}>{h.title}</h2>
                      {h.summary && <p lang={textLang(locale, h.summary)}>{h.summary}</p>}
                    </div>
                    <div className="side" />
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <p className="body" aria-live="polite">
              {t.rich("nothing", {
                q,
                link: (c) => (
                  <Link className="tlink" href="/ask">
                    {c}
                  </Link>
                ),
              })}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
