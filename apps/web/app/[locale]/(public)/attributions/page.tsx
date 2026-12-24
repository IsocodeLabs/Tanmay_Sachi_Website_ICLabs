import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { NonEndorsement } from "@/components/schemes/non-endorsement";
import { Sheet, TextLink } from "@/components/ui/primitives";
import { getAttributions, getSchemes, type Locale } from "@/lib/content";
import { formatDate } from "@/lib/format/date";
import { textLang } from "@/lib/i18n/content";

// TDD §8.10: one attributions page, generated from the provenance records of every
// published scheme: its own source fields plus any attribution rows. Values show
// exactly what the record holds; an empty field says so instead of being filled in.

export const generateMetadata = staticMetadata("/attributions", "AttributionsPage");

export default async function AttributionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const [schemes, attributions, t] = await Promise.all([getSchemes(locale), getAttributions(), getTranslations({ locale, namespace: "AttributionsPage" })]);
  const rows = schemes.flatMap((s) => [
    { key: s.id, s, source_name: s.source_name, source_url: s.source_url, licence: s.licence, fetched_at: s.fetched_at },
    ...attributions.filter((a) => a.scheme_id === s.id).map((a, i) => ({ key: `${s.id}:${i}`, s, ...a })),
  ]);
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              {t("home")}
            </Link>
            {" "}
            /
            {" "}
            <Link href="/schemes">
              {t("schemes")}
            </Link>
            {" "}
            / {t("title")}
          </div>
          <h1 className="h-xl" style={{ maxWidth: "20ch" }}>
            {t("title")}
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "60ch" }}>
            {t("lede")}
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <Sheet>
            <NonEndorsement withLink={false} />
            {rows.length ? (
              <div style={{ marginTop: "24px", overflowX: "auto" }}>
                <table className="ledger">
                  <thead>
                    <tr>
                      <th>{t("scheme")}</th>
                      <th>{t("source")}</th>
                      <th>{t("licence")}</th>
                      <th>{t("fetched")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.key}>
                        <td lang={textLang(locale, r.s.title)}>
                          <Link href={`/schemes/${r.s.slug}`}>{r.s.title}</Link>
                        </td>
                        <td lang={textLang(locale, r.source_name)}>
                          {r.source_url ? <TextLink href={r.source_url}>{r.source_name ?? r.source_url}</TextLink> : (r.source_name ?? t("notRecorded"))}
                        </td>
                        <td lang={textLang(locale, r.licence)}>{r.licence ?? t("notRecorded")}</td>
                        <td>{r.fetched_at ? formatDate(r.fetched_at, locale) : t("notRecorded")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="body" style={{ marginTop: "24px" }}>
                {t("empty")}
              </p>
            )}
          </Sheet>
        </div>
      </section>
    </>
  );
}
