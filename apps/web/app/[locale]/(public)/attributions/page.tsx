import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { NonEndorsement } from "@/components/schemes/non-endorsement";
import { Sheet, TextLink } from "@/components/ui/primitives";
import { getAttributions, getSchemes, type Locale } from "@/lib/content";
import { formatDate } from "@/lib/format/date";

// TDD §8.10: one attributions page, generated from the provenance records of every
// published scheme: its own source fields plus any attribution rows. Values show
// exactly what the record holds; an empty field says so instead of being filled in.

export const generateMetadata = staticMetadata("/attributions");

export default async function AttributionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const [schemes, attributions] = await Promise.all([getSchemes(locale), getAttributions()]);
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
              Home
            </Link>
            {" "}
            /
            {" "}
            <Link href="/schemes">
              Schemes and updates
            </Link>
            {" "}
            / Sources and attributions
          </div>
          <h1 className="h-xl" style={{ maxWidth: "20ch" }}>
            Sources and attributions
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "60ch" }}>
            Where each published scheme entry comes from: the provider, the source page, the licence the record holds and when it was fetched.
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <Sheet>
            <NonEndorsement withLink={false} />
            {rows.length ? (
              <table className="ledger" style={{ marginTop: "24px" }}>
                <thead>
                  <tr>
                    <th>Scheme</th>
                    <th>Provider / source</th>
                    <th>Licence</th>
                    <th>Fetched</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td lang={r.s.fellBack ? "en" : undefined}>
                        <Link href={`/schemes/${r.s.slug}`}>{r.s.title}</Link>
                      </td>
                      <td>
                        {r.source_url ? <TextLink href={r.source_url}>{r.source_name ?? r.source_url}</TextLink> : (r.source_name ?? "Not recorded")}
                      </td>
                      <td>{r.licence ?? "Not recorded"}</td>
                      <td>{r.fetched_at ? formatDate(r.fetched_at, locale) : "Not recorded"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="body" style={{ marginTop: "24px" }}>
                No scheme entries are published yet, so there are no sources to list.
              </p>
            )}
          </Sheet>
        </div>
      </section>
    </>
  );
}
