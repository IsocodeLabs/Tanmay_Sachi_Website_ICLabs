import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { AlertSignup } from "@/components/alerts/alert-signup";
import { NonEndorsement } from "@/components/schemes/non-endorsement";
import { STATUS, bandText, sourceLine, syncFacts } from "@/components/schemes/scheme-meta";
import { Badge, Led, Source, TextLink } from "@/components/ui/primitives";
import { getSyncStatus, getWomenSchemes, type Locale } from "@/lib/content";
import { stateName } from "@/lib/forms/client";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

// Ported from the Approved Design, page #p-schemes. Entries read schemes_public
// (regulated: only what the reviewed record says, with its source and verified
// date); the mockup entries stay as the fallback while the table is empty.

export const generateMetadata = staticMetadata("/schemes");

const FILTERS = ["status", "category", "state"] as const;
type Filter = Partial<Record<(typeof FILTERS)[number], string>>;

export default async function SchemesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const active: Filter = Object.fromEntries(FILTERS.flatMap((k) => (typeof sp[k] === "string" && sp[k] ? [[k, sp[k]]] : [])));
  const [all, sync] = await Promise.all([getWomenSchemes(locale), getSyncStatus()]);
  const schemes = all.filter((s) => FILTERS.every((k) => !active[k] || s[k] === active[k]));
  // Chips are links, so filtering works without JavaScript; each keeps the other filters.
  const href = (f: Filter) => {
    const qs = new URLSearchParams(Object.entries(f).filter((e): e is [string, string] => Boolean(e[1]))).toString();
    return qs ? `/schemes?${qs}` : "/schemes";
  };
  const distinct = (k: "status" | "category" | "state") => [...new Set(all.flatMap((s) => (s[k] ? [s[k]] : [])))].sort();
  const chips: [string, string, Filter][] = [
    ...distinct("status").map((v): [string, string, Filter] => [`status:${v}`, STATUS[v as keyof typeof STATUS][0], { ...active, status: v }]),
    ...distinct("category").map((v): [string, string, Filter] => [`category:${v}`, v, { ...active, category: v }]),
    ...distinct("state").map((v): [string, string, Filter] => [`state:${v}`, v === "central" ? "Central" : stateName(v), { ...active, state: v }]),
  ];
  const isActive = (f: Filter) => FILTERS.every((k) => f[k] === active[k]);
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              Home
            </Link>
            {" "}
            / Schemes and updates
          </div>
          <h1 className="h-xl" style={{ maxWidth: "17ch" }}>
            Schemes for women, kept current.
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "60ch" }}>
            Central and state schemes for women&apos;s enterprise, employment, education and welfare. We mirror the official record, add a plain-language summary, and mark the date each entry was last checked by a person.
          </p>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          <div className="syncbar">
            <span>
              <span className="dot" />
              {" "}
              {all.length ? syncFacts(sync, locale).from : "Sources: myScheme (API Setu) · MSME · Startup India · NITI Aayog WEP · state portals"}
            </span>
            {" "}
            {all.length ? (
              <span>{[`${all.length} ${all.length === 1 ? "entry" : "entries"} live`, ...syncFacts(sync, locale).facts].join(" · ")}</span>
            ) : (
              <>
                <span>
                  Last sync today, 06:00 IST
                </span>
                {" "}
                <span>
                  142 entries live · 1 awaiting human review
                </span>
              </>
            )}
          </div>
          {all.length ? (
            <nav className="filters" aria-label="Filter schemes">
              <Link className="chip" href="/schemes" aria-current={isActive({}) ? "true" : undefined}>
                All
              </Link>
              {chips.map(([key, label, f]) => (
                <Link key={key} className="chip" href={href(f)} aria-current={isActive(f) ? "true" : undefined}>
                  {label}
                </Link>
              ))}
            </nav>
          ) : (
            <ToggleGroup className="filters" label="Filter schemes" items={["All", "Business and credit", "Startup and innovation", "Skills and training", "Education", "Health and welfare", "Rural and SHG", "Open now", "Closing this month", "My state"]} />
          )}
          {all.length && !schemes.length ? (
            <p className="lede" style={{ marginTop: "18px" }}>
              No schemes match these filters. <Link href="/schemes">Show all schemes</Link>.
            </p>
          ) : schemes.length ? (
            <>
              <div className="schemegrid" style={{ marginTop: "2px" }}>
                {schemes.map((s) => (
                  <article key={s.id} className="scheme" lang={s.fellBack ? "en" : undefined}>
                    <div className="top">
                      <h4>
                        <Link href={`/schemes/${s.slug}`}>{s.title}</Link>
                      </h4>
                      <Badge variant={STATUS[s.status][1]}>{STATUS[s.status][0]}</Badge>
                    </div>
                    {s.is_stale && (
                      <p className="small" style={{ background: "var(--coral-wash)", borderLeft: "2px solid var(--coral)", padding: "10px 12px" }}>
                        Not checked by a person in over 90 days. Confirm every detail on the official page before you act on it.
                      </p>
                    )}
                    {s.summary && <p className="what">{s.summary}</p>}
                    {s.tranches.length > 0 && (
                      <dl>
                        {s.tranches.map((b) => (
                          <div key={b.id}>
                            <dt>{b.label}</dt>
                            <dd>{bandText(b, locale)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {s.body && <p className="small">{s.body}</p>}
                    <div className="foot">
                      <Source dot>{sourceLine(s, locale)}</Source>
                      {s.source_url && <TextLink href={s.source_url}>Official page</TextLink>}
                    </div>
                  </article>
                ))}
              </div>
              <div className="mobonly" style={{ marginTop: "14px" }}>
                {schemes.map((s) => (
                  <a key={s.id} className="mtile" href={s.source_url ?? undefined} lang={s.fellBack ? "en" : undefined}>
                    <span className="ic">₹</span>
                    <div>
                      <h4>{s.title}</h4>
                      {s.category && <p>{s.category}</p>}
                    </div>
                    <Badge variant={STATUS[s.status][1]}>{STATUS[s.status][0]}</Badge>
                  </a>
                ))}
              </div>
            </>
          ) : (
          <>
          <div className="schemegrid" style={{ marginTop: "2px" }}>
            <article className="scheme">
              <div className="top">
                <h4>
                  Pradhan Mantri Mudra Yojana
                </h4>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                Collateral-free loans for non-farm micro enterprises in manufacturing, trading and services. The most widely used route for a first business loan.
              </p>
              <dl>
                <div>
                  <dt>
                    Shishu
                  </dt>
                  <dd>
                    up to ₹50,000
                  </dd>
                </div>
                <div>
                  <dt>
                    Kishor
                  </dt>
                  <dd>
                    ₹50,000–₹5 lakh
                  </dd>
                </div>
                <div>
                  <dt>
                    Tarun
                  </dt>
                  <dd>
                    ₹5–10 lakh
                  </dd>
                </div>
                <div>
                  <dt>
                    Tarun Plus
                  </dt>
                  <dd>
                    up to ₹20 lakh
                  </dd>
                </div>
              </dl>
              <p className="small">
                Apply at any bank or NBFC, or through the JanSamarth portal. Several public sector banks run women-specific products on top of the Mudra framework.
              </p>
              <div className="foot">
                <Source dot>
                  mudra.org.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h4>
                  Stand-Up India
                </h4>
                <Badge variant="chg">
                  Status changed
                </Badge>
              </div>
              <p className="what">
                Bank loans of ₹10 lakh to ₹1 crore for a greenfield enterprise at least 51% owned by a woman, in manufacturing, services, trading or agriculture-allied activity.
              </p>
              <p className="small" style={{ background: "var(--coral-wash)", borderLeft: "2px solid var(--coral)", padding: "10px 12px" }}>
                The original scheme period has ended. The Finance Minister announced a revamped version in March 2026, which was being drafted at the time of our last check. Ask your branch what is currently open before you spend money on a project report.
              </p>
              <div className="foot">
                <Source dot>
                  standupmitra.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h4>
                  PMEGP
                </h4>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                Prime Minister&apos;s Employment Generation Programme. A credit-linked capital subsidy for setting up a new micro-enterprise.
              </p>
              <p className="small">
                Women applicants are treated as a special category, which carries a higher subsidy rate than the general category, and a higher rate again in rural areas. Applications go through the KVIC online portal.
              </p>
              <div className="foot">
                <Source dot>
                  kviconline.gov.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h4>
                  Credit Guarantee Fund Trust (CGTMSE)
                </h4>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                Not a loan. A guarantee that lets a bank lend to a small enterprise without collateral.
              </p>
              <p className="small">
                You never apply to CGTMSE yourself. The lender does. The useful question at your branch is: &quot;will you cover this under CGTMSE?&quot;
              </p>
              <div className="foot">
                <Source dot>
                  cgtmse.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h4>
                  Startup India Seed Fund Scheme
                </h4>
                <Badge variant="soon">
                  Incubator windows close monthly
                </Badge>
              </div>
              <p className="what">
                Seed funding for DPIIT-recognised startups at proof-of-concept, prototype or early-revenue stage, routed through recognised incubators rather than applied for directly.
              </p>
              <p className="small">
                You apply to an incubator, not to the government. Choose the incubator before you write the application.
              </p>
              <div className="foot">
                <Source dot>
                  seedfund.startupindia.gov.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h4>
                  Women Entrepreneurship Platform (WEP)
                </h4>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                NITI Aayog&apos;s platform for women entrepreneurs. Mentoring, networks, incubation links and capital-matching support rather than direct grants.
              </p>
              <p className="small">
                Most useful before you need money, when you need someone who has done it to read your plan.
              </p>
              <div className="foot">
                <Source dot>
                  wep.gov.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h4>
                  PM Vishwakarma
                </h4>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                For traditional artisans and craftspeople across eighteen trades, including tailoring, basket weaving, pottery and toy-making. Skill training, a toolkit incentive and collateral-free credit.
              </p>
              <p className="small">
                Registration is through a common service centre, with verification at panchayat or urban local body level.
              </p>
              <div className="foot">
                <Source dot>
                  pmvishwakarma.gov.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h4>
                  DAY-NRLM self-help group finance
                </h4>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                Rural livelihoods mission. Self-help group formation, revolving fund, community investment support and bank linkage for rural women.
              </p>
              <p className="small">
                Access is through your block&apos;s mission staff and the local federation, not an online form.
              </p>
              <div className="foot">
                <Source dot>
                  aajeevika.gov.in · verified 28 Aug 2026
                </Source>
                <TextLink href="#">
                  Official page
                </TextLink>
              </div>
            </article>
          </div>
          <div className="mobonly" style={{ marginTop: "14px" }}>
            <a className="mtile" href="#">
              <span className="ic">
                ₹
              </span>
              <div>
                <h4>
                  Mudra Yojana
                </h4>
                <p>
                  Collateral-free, ₹50k to ₹20 lakh
                </p>
              </div>
              <Badge variant="open">
                Open
              </Badge>
            </a>
            {" "}
            <a className="mtile" href="#">
              <span className="ic">
                ↑
              </span>
              <div>
                <h4>
                  Stand-Up India
                </h4>
                <p>
                  ₹10 lakh to ₹1 crore · revamp announced
                </p>
              </div>
              <Badge variant="chg">
                Changed
              </Badge>
            </a>
            {" "}
            <a className="mtile" href="#">
              <span className="ic">
                %
              </span>
              <div>
                <h4>
                  PMEGP
                </h4>
                <p>
                  Subsidy for a new micro-enterprise
                </p>
              </div>
              <Badge variant="open">
                Open
              </Badge>
            </a>
            {" "}
            <a className="mtile" href="#">
              <span className="ic">
                ◇
              </span>
              <div>
                <h4>
                  CGTMSE
                </h4>
                <p>
                  Removes the collateral requirement
                </p>
              </div>
              <Badge variant="open">
                Open
              </Badge>
            </a>
            {" "}
            <a className="mtile" href="#">
              <span className="ic">
                ◈
              </span>
              <div>
                <h4>
                  Startup India Seed Fund
                </h4>
                <p>
                  Through recognised incubators
                </p>
              </div>
              <Badge variant="soon">
                Closing
              </Badge>
            </a>
            {" "}
            <a className="mtile" href="#">
              <span className="ic">
                ◎
              </span>
              <div>
                <h4>
                  PM Vishwakarma
                </h4>
                <p>
                  For artisans, including tailoring
                </p>
              </div>
              <Badge variant="open">
                Open
              </Badge>
            </a>
          </div>
          </>
          )}
          <div style={{ marginTop: "24px" }}>
            <NonEndorsement />
          </div>
        </div>
      </section>
      <AlertSignup locale={locale} />
      <section className="alt">
        <div className="wrap">
          <Led>How this page stays current</Led>
          <div className="two">
            <div>
              <p className="pull">
                Automatic where it&apos;s safe. Human where it matters.
              </p>
              <p className="body" style={{ marginTop: "20px" }}>
                A scheduled job pulls scheme records every night from myScheme through API Setu, with the MSME, Startup India and NITI Aayog portals as secondary sources and state portals added as we cover new states.
              </p>
              <p className="body" style={{ marginTop: "14px" }}>
                The job does not publish. It writes to a review queue and flags what changed since the last pull. A person reads the diff, checks the official page, and approves. Only then does the entry update, and the verified date resets.
              </p>
              <p className="body" style={{ marginTop: "14px" }}>
                This is slower than a straight feed by a few hours. It is the difference between an out-of-date deadline being a minor error and being the reason a woman missed her application window.
              </p>
            </div>
            <div>
              <div className="four" style={{ gridTemplateColumns: "1fr", gap: "1px" }}>
                <div>
                  <h4 className="h-sm">
                    1 · Fetch
                  </h4>
                  <p className="small" style={{ marginTop: "4px" }}>
                    Nightly pull from official APIs. Raw records stored with a checksum.
                  </p>
                </div>
                <div>
                  <h4 className="h-sm">
                    2 · Diff
                  </h4>
                  <p className="small" style={{ marginTop: "4px" }}>
                    Compare against the published version. Only changes enter the queue.
                  </p>
                </div>
                <div>
                  <h4 className="h-sm">
                    3 · Review
                  </h4>
                  <p className="small" style={{ marginTop: "4px" }}>
                    A person opens the official page, confirms, and writes the plain-language summary.
                  </p>
                </div>
                <div>
                  <h4 className="h-sm">
                    4 · Publish
                  </h4>
                  <p className="small" style={{ marginTop: "4px" }}>
                    Entry goes live with a new verified date and a link to the source.
                  </p>
                </div>
                <div>
                  <h4 className="h-sm">
                    5 · Expire
                  </h4>
                  <p className="small" style={{ marginTop: "4px" }}>
                    Anything unverified for 90 days is flagged on the page itself, not quietly left up.
                  </p>
                </div>
              </div>
              <p className="small" style={{ marginTop: "16px" }}>
                Government content is republished with attribution to the source department. We add summaries and translations; we never alter the substance.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
