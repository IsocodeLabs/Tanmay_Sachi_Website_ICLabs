import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AlertSignup } from "@/components/alerts/alert-signup";
import { NonEndorsement } from "@/components/schemes/non-endorsement";
import { STATUS, bandText, sourceLine } from "@/components/schemes/scheme-meta";
import { Badge, Sheet, Source, TextLink } from "@/components/ui/primitives";
import { getSchemeBySlug, getSchemes } from "@/lib/content";
import { formatDate } from "@/lib/format/date";
import { stateName } from "@/lib/forms/client";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbLd, schemeLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/page-metadata";
import { siteUrl } from "@/lib/seo";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { hasPublishedContent, textLang } from "@/lib/i18n/content";

// Scheme detail (content-map GAP 8). Not in the Approved Design, so it is composed
// from the schemes index card and existing classes. Regulated content: only what
// the reviewed record holds is shown, with its source, licence and verified date.

type Props = { params: Promise<{ locale: string; slug: string }> };

// Published slugs prerender; any other slug renders on request and 404s unless found.
export const dynamicParams = true;
export async function generateStaticParams() {
  return (await getSchemes("en").catch(() => [])).map((s) => ({ slug: s.slug }));
}

async function load({ params }: Props) {
  const { locale, slug } = await params;
  // An address with a dot in it skips the middleware, so anything can stand in for the language.
  if (!hasLocale(routing.locales, locale)) notFound();
  const scheme = await getSchemeBySlug(slug, locale);
  if (!scheme) notFound();
  return { locale, scheme };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, scheme } = await load(props);
  return pageMetadata(`/schemes/${scheme.slug}`, locale, { title: scheme.title, description: scheme.summary }, { ownImage: true });
}

/** The record's reviewed extra details that are plain text; keys become labels ("how_to_apply" → "How to apply"). */
function details(fields: Record<string, unknown>): [string, string][] {
  return Object.entries(fields).flatMap(([k, v]) => {
    if (typeof v !== "string" && typeof v !== "number") return [];
    const label = k.replace(/_/g, " ").trim();
    return label && String(v).trim() ? [[label.charAt(0).toUpperCase() + label.slice(1), String(v)]] : [];
  });
}

export default async function SchemePage(props: Props) {
  const { locale, scheme: s } = await load(props);
  const [t, tList, tState] = await Promise.all([
    getTranslations({ locale, namespace: "SchemePage" }),
    getTranslations({ locale, namespace: "SchemesPage" }),
    getTranslations({ locale, namespace: "States" }),
  ]);
  const extra = details(s.fields);
  const lang = (text: string | null | undefined) => textLang(locale, text);
  return (
    <>
      {s.fellBack && hasPublishedContent(locale) && <FallbackNotice />}
      <JsonLd data={schemeLd(`${siteUrl()}/${locale}/schemes/${s.slug}`, s)} />
      <JsonLd data={breadcrumbLd(siteUrl(), locale, [[tList("crumb"), "/schemes"], [s.title, `/schemes/${s.slug}`]])} />
      <div className="pagehead">
        <div className="wrap" lang={lang(s.title)}>
          <div className="crumb" lang={lang(tList("home"))}>
            <Link href="/">
              {tList("home")}
            </Link>
            {" "}
            /
            {" "}
            <Link href="/schemes">
              {tList("crumb")}
            </Link>
            {" "}
            / <span lang={lang(s.title)}>{s.title}</span>
          </div>
          <Badge variant={STATUS[s.status][1]} lang={lang(tList(`status.${s.status}`))}>{tList(`status.${s.status}`)}</Badge>
          <h1 className="h-xl" style={{ maxWidth: "20ch", marginTop: "12px" }}>
            {s.title}
          </h1>
          {s.summary && (
            <p className="lede" lang={lang(s.summary)} style={{ marginTop: "14px", maxWidth: "60ch" }}>
              {s.summary}
            </p>
          )}
        </div>
      </div>
      <section>
        <div className="wrap">
          <Sheet>
            {s.is_stale && (
              <p className="small" style={{ background: "var(--coral-wash)", borderLeft: "2px solid var(--coral)", padding: "10px 12px", marginBottom: "24px" }}>
                {tList("stale")}
              </p>
            )}
            <dl className="meta" style={{ borderTop: "0", paddingTop: "0", marginTop: "0" }}>
              {s.category && (
                <div>
                  <dt>{t("category")}</dt>
                  <dd lang={lang(s.category)}>{s.category}</dd>
                </div>
              )}
              <div>
                <dt>{t("coverage")}</dt>
                <dd>{s.state === "central" ? t("centralScheme") : tState.has(s.state) ? tState(s.state) : stateName(s.state)}</dd>
              </div>
              {s.women_relevance && (
                <div>
                  <dt>{t("relevance")}</dt>
                  <dd>{t(s.women_relevance)}</dd>
                </div>
              )}
              {s.closes_on && (
                <div>
                  <dt>{t("closing")}</dt>
                  <dd>{formatDate(s.closes_on, locale)}</dd>
                </div>
              )}
              <div>
                <dt>{t("lastVerified")}</dt>
                <dd>{s.verified_at ? formatDate(s.verified_at, locale) : t("notVerified")}</dd>
              </div>
            </dl>
            {s.tranches.length > 0 && (
              <>
                <h2 className="h-sm" style={{ marginTop: "32px" }}>
                  {t("amounts")}
                </h2>
                <table className="ledger" style={{ marginTop: "12px" }}>
                  <thead>
                    <tr>
                      <th>{t("band")}</th>
                      <th>{t("amount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.tranches.map((b) => (
                      <tr key={b.id}>
                        <td lang={lang(b.label)}>{b.label}</td>
                        <td lang={lang(bandText(b, locale, tList))}>{bandText(b, locale, tList)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            {s.body && (
              <p className="body" lang={lang(s.body)} style={{ marginTop: "28px", whiteSpace: "pre-line" }}>
                {s.body}
              </p>
            )}
            {extra.length > 0 && (
              // `fields` is reviewed but stored in English only.
              <dl className="meta" lang="en" style={{ marginTop: "28px" }}>
                {extra.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd style={{ whiteSpace: "pre-line" }}>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div style={{ marginTop: "32px", display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "center" }}>
              <Source dot>{sourceLine(s, locale, tList)}</Source>
              {s.source_url && <TextLink href={s.source_url}>{tList("officialPage")}</TextLink>}
            </div>
            {s.attributions.length > 0 && (
              <ul className="small" style={{ marginTop: "12px", listStyle: "disc", paddingLeft: "18px" }}>
                {s.attributions.map((a) => (
                  <li key={a.source_url}>
                    {t.rich("via", {
                      name: a.source_name,
                      licence: a.licence,
                      date: formatDate(a.fetched_at, locale),
                      link: (c) => <TextLink href={a.source_url}>{c}</TextLink>,
                    })}
                  </li>
                ))}
              </ul>
            )}
            <p className="small" style={{ marginTop: "24px" }}>
              {t("disclaimer")}
            </p>
            <div style={{ marginTop: "12px" }}>
              <NonEndorsement />
            </div>
          </Sheet>
        </div>
      </section>
      <AlertSignup locale={locale} />
    </>
  );
}
