import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { Button } from "@/components/ui/primitives";
import { SEARCH_MAX, searchSite, type Locale } from "@/lib/content";
import { hasPublishedContent } from "@/lib/i18n/content";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

// Site search over published schemes, articles and projects (search_public, 0026).
// A plain GET form, so it works without JavaScript. Design approval pending: house
// classes only (.pagehead, .askbox, .artlist/.art from the knowledge base).

// Results pages are thin and endless; keep them out of the index, follow the links.
export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

const KIND = { scheme: "Scheme", article: "Knowledge base", project: "Project" } as const;

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const locale = (await params).locale as Locale;
  const raw = (await searchParams).q;
  const q = ((Array.isArray(raw) ? raw[0] : raw) ?? "").slice(0, SEARCH_MAX).trim();
  const hits = q ? await searchSite(locale, q) : [];
  return (
    <>
      {hits.some((h) => h.fellBack) && hasPublishedContent(locale) && <FallbackNotice />}
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">Home</Link> / Search
          </div>
          <h1 className="h-xl">Search</h1>
          <form method="get" role="search" className="askbox" style={{ marginTop: "22px", maxWidth: "64ch", borderRadius: "0" }}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#5F656C" strokeWidth="1.7" strokeLinecap="round" style={{ flex: "none" }} aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.6-3.6" />
            </svg>{" "}
            <input type="search" name="q" defaultValue={q} maxLength={SEARCH_MAX} aria-label="Search schemes, guides and projects" placeholder="Search schemes, guides and projects" />{" "}
            <Button sm type="submit">
              Search
            </Button>
          </form>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          {!q ? (
            <p className="body">Type a word or two, such as &quot;loan&quot; or &quot;training&quot;, to search published schemes, guides and projects.</p>
          ) : hits.length ? (
            <>
              <p className="small" aria-live="polite">
                {hits.length} {hits.length === 1 ? "result" : "results"} for &quot;{q}&quot;
              </p>
              <div className="artlist" style={{ marginTop: "12px" }}>
                {hits.map((h) => (
                  <Link key={`${h.kind}:${h.id}`} className="art" href={h.href} lang={h.fellBack ? "en" : undefined}>
                    <div>
                      <div className="kind">{KIND[h.kind]}</div>
                    </div>
                    <div>
                      <h3>{h.title}</h3>
                      {h.summary && <p>{h.summary}</p>}
                    </div>
                    <div className="side" />
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <p className="body" aria-live="polite">
              Nothing published matches &quot;{q}&quot;. Try fewer or different words, or{" "}
              <Link className="tlink" href="/ask">
                ask us directly
              </Link>
              .
            </p>
          )}
        </div>
      </section>
    </>
  );
}
