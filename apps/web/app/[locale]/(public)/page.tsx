import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { AskPanel } from "@/components/ask/ask-panel";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { Badge, Button, Led, Plane, Progress, Sheet, Source, TextLink, type BadgeVariant } from "@/components/ui/primitives";
import { getArticles, getCredentials, getGivingTiers, getMetrics, getOrganisation, METRICS, getPillars, getProjects, getSlotImages, getSyncStatus, getWomenSchemes, type Locale } from "@/lib/content";
import type { Credential } from "@/lib/content/queries";
import { SlotShot } from "@/components/ui/slot-shot";
import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";
import { hasPublishedContent, textLang } from "@/lib/i18n/content";
import { JsonLd } from "@/components/json-ld";
import { organisationLd } from "@/lib/json-ld";
import { staticMetadata } from "@/lib/page-metadata";
import { siteUrl } from "@/lib/seo";
import { STATUS as SCHEME_STATUS, bandText, syncFacts } from "@/components/schemes/scheme-meta";

// Ported verbatim from the Approved Design, page #p-home.
// Trust strip, schemes, pillars, impact figures, featured project and articles read
// published content; each keeps the mockup copy as the fallback while its read is empty.

export const generateMetadata = staticMetadata("/");

const PILLAR_STATUS: Record<"active" | "design" | "planned", BadgeVariant> = {
  active: "on",
  design: "des",
  planned: "pl",
};


export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  // An address with a dot in it (/ads.txt) skips the middleware and lands here as a "language".
  if (!hasLocale(routing.locales, locale)) notFound();
  const lang = (text: string | null | undefined) => textLang(locale, text);
  const t = await getTranslations({ locale, namespace: "Home" });
  const ts = await getTranslations({ locale, namespace: "SchemesPage" });
  const [org, creds, metrics, allSchemes, pillars, projects, allArticles, slots, sync] = await Promise.all([
    getOrganisation(locale),
    getCredentials(locale),
    getMetrics(locale, METRICS.map(([key]) => key)),
    getWomenSchemes(locale),
    getPillars(locale),
    getProjects(locale),
    getArticles(locale),
    getSlotImages(locale),
    getSyncStatus(),
  ]);
  // Women-only first, then most recently verified; ISO dates compare as strings, unverified last.
  const schemes = [...allSchemes]
    .sort((a, b) => (a.women_relevance ?? "").localeCompare(b.women_relevance ?? "") || (b.verified_at ?? "").localeCompare(a.verified_at ?? ""))
    .slice(0, 4);
  const articles = allArticles.slice(0, 3);
  // getProjects lists is_featured first, then newest.
  const featured = projects[0];
  const tiers = featured ? await getGivingTiers(locale, featured.id) : [];
  // The mockup's dashes show only while no project is published; a real project leaves out what it has not filled in.
  const facts = ([
    [t("district"), featured?.district || featured?.location],
    [t("participants"), featured?.participants == null ? null : new Intl.NumberFormat(`${locale}-IN`).format(featured.participants)],
    [t("started"), featured?.start_date && formatDate(featured.start_date, locale, { day: undefined })],
  ] as [string, string | null | undefined][]).filter(([, text]) => !featured || text);
  // Only a granted credential shows its number (commitment 5); otherwise its public note, such as "In process".
  const held = (c: Credential) => (c.is_granted ? c.value ?? t("granted") : c.public_note);
  const ab = held(creds["12ab"]);
  const g80 = held(creds["80g"]);
  const fellBack =
    Boolean(org?.fellBack) ||
    [...metrics, ...schemes, ...pillars, ...articles, ...tiers].some((r) => r.fellBack) ||
    Boolean(featured?.fellBack);
  return (
    <>
      <JsonLd data={organisationLd(siteUrl(), org)} />
      {/* The layout shows the notice while the whole locale is unpublished; this covers single records. */}
      {fellBack && hasPublishedContent(locale) && <FallbackNotice />}
      <section style={{ padding: "44px 0 0" }}>
        <div className="wrap">
          <Plane>
            <div className="hero-grid">
              <div>
                <h1 className="h-xl" style={{ maxWidth: "15ch" }}>
                  {t("heroTitle")}
                </h1>
                <p className="lede" style={{ marginTop: "22px", maxWidth: "52ch" }}>
                  {t("heroLede")}
                </p>
                <div className="cta">
                  <Button href="/work">
                    {t("exploreWork")}
                  </Button>
                  {" "}
                  <Button ghost href="/partner">
                    {t("partnerWithUs")}
                  </Button>
                  {" "}
                  <TextLink href="/projects">
                    {t("supportProject")}
                  </TextLink>
                </div>
              </div>
              <SlotShot image={slots["home.hero_image"]} style={{ minHeight: "330px" }}>
                <p lang="en">
                  Hero photograph — one participant at her work, eye level, natural light, environment visible.
                  {/* cms: home.hero_image */}
                </p>
              </SlotShot>
            </div>
          </Plane>
        </div>
      </section>
      {/* ===== AI SEARCH ===== */}
      <section className="tight">
        <div className="wrap">
          <AskPanel>
              <span className="ansnote">
                {t("illustrative")}
              </span>
              <div className="hit" lang="en">
                <h3>
                  Pradhan Mantri Mudra Yojana — Kishor
                </h3>
                <p>
                  A collateral-free loan between ₹50,000 and ₹5 lakh for a non-farm micro enterprise. A tailoring unit qualifies. You apply at any bank branch or through the JanSamarth portal, with a simple project report and Udyam registration.
                </p>
                <div className="hitmeta">
                  <Badge variant="open">
                    Open
                  </Badge>
                  {" "}
                  <Source dot>
                    Source
                    {" "}
                    <b>
                      mudra.org.in
                    </b>
                    {" "}
                    via myScheme
                  </Source>
                  {" "}
                  <Source>
                    Verified 28 Aug 2026
                  </Source>
                  {" "}
                  <TextLink href="/schemes">
                    Open scheme
                  </TextLink>
                </div>
              </div>
              <div className="hit" lang="en">
                <h3>
                  Credit Guarantee Fund Trust (CGTMSE)
                </h3>
                <p>
                  This is the mechanism that removes the collateral requirement on small business loans. You do not apply to it directly. Your bank applies on your behalf, so the thing to ask your branch is whether they are covering your loan under CGTMSE.
                </p>
                <div className="hitmeta">
                  <Badge variant="open">
                    Open
                  </Badge>
                  {" "}
                  <Source dot>
                    Source
                    {" "}
                    <b>
                      cgtmse.in
                    </b>
                  </Source>
                  {" "}
                  <Source>
                    Verified 28 Aug 2026
                  </Source>
                  {" "}
                  <TextLink href="/schemes">
                    Open scheme
                  </TextLink>
                </div>
              </div>
              <div className="hit" lang="en">
                <h3>
                  Guide — Writing a project report a bank will accept
                </h3>
                <p>
                  Most first applications are not rejected because the applicant is ineligible. They are rejected because the project report is thin. This guide walks through the seven things a branch manager looks for.
                </p>
                <div className="hitmeta">
                  <Badge variant="chg">
                    Knowledge base
                  </Badge>
                  {" "}
                  <Source>
                    12 min read · Hindi and English
                  </Source>
                  {" "}
                  <TextLink href="/knowledge/writing-a-project-report-a-bank-will-accept">
                    Read the guide
                  </TextLink>
                </div>
              </div>
              <div className="hit" lang="en">
                <h3>
                  Our programme — Skills to livelihood
                </h3>
                <p className="ph">
                  Nearest cohort, dates and how to enrol. Filled from the projects collection once locations are published.
                  {/* cms: match: project.pillar = skills, filter by district */}
                </p>
                <div className="hitmeta">
                  <Badge variant="des">
                    Tanmaysaachi programme
                  </Badge>
                  <TextLink href="/work/womens-economic-independence">
                    See the programme
                  </TextLink>
                </div>
              </div>
              <div className="escalate" lang="en">
                <div style={{ flex: "1", minWidth: "230px" }}>
                  <strong style={{ fontSize: "15.5px" }}>
                    Not sure this fits your situation?
                  </strong>
                  <p className="small" style={{ marginTop: "3px" }}>
                    We never tell you that you are eligible. Only the department can. But someone here will read your case and tell you what to ask for.
                  </p>
                </div>
                <Button sm href="/contact">
                  Talk to someone
                </Button>
              </div>
          </AskPanel>
          <p className="small" style={{ marginTop: "12px" }}>
            {t("askNote")}
          </p>
        </div>
      </section>
      {/* ===== TRUST REGISTER ===== */}
      <section className="tight deskonly">
        <div className="wrap">
          <dl className="four" style={{ borderTop: "1px solid var(--ink)" }}>
            <div>
              <dt className="small">
                {t("legalForm")}
              </dt>
              <dd className="h-sm" lang={lang(org?.legal_form)} style={{ marginTop: "4px" }}>
                {org?.legal_form || t("legalFormDefault")}
              </dd>
            </div>
            <div>
              <dt className="small">
                CIN
              </dt>
              <dd className={held(creds.cin) ? "h-sm" : "h-sm ph"} lang={lang(held(creds.cin))} style={{ marginTop: "4px" }}>
                {held(creds.cin) ?? "U—————"}
              </dd>
            </div>
            <div>
              <dt className="small">
                12AB · 80G
              </dt>
              <dd className={ab || g80 ? "h-sm" : "h-sm ph"} style={{ marginTop: "4px" }}>
                <span lang={lang(ab)}>{ab ?? "——"}</span> · <span lang={lang(g80)}>{g80 ?? "——"}</span>
              </dd>
            </div>
            <div>
              <dt className="small">
                CSR-1
              </dt>
              <dd className={held(creds.csr1) ? "h-sm" : "h-sm ph"} lang={lang(held(creds.csr1))} style={{ marginTop: "4px" }}>
                {held(creds.csr1) ?? "——"}
              </dd>
            </div>
          </dl>
        </div>
      </section>
      {/* ===== UPDATES: SCHEMES ===== */}
      <section className="alt">
        <div className="wrap">
          <Led>{t("updates")}</Led>
          <div className="two lean" style={{ alignItems: "end", marginBottom: "22px" }}>
            <h2 className="h-lg" style={{ maxWidth: "20ch" }}>
              {t("updatesTitle")}
            </h2>
            <p className="lede">
              {t("updatesLede")}
            </p>
          </div>
          <div className="syncbar" lang={allSchemes.length ? undefined : "en"}>
            <span>
              <span className="dot" />
              {" "}
              {allSchemes.length ? syncFacts(sync, locale, ts).from : "Synced from myScheme, MSME, Startup India and NITI Aayog WEP"}
            </span>
            {" "}
            {allSchemes.length ? syncFacts(sync, locale, ts).facts.map((f) => <span key={f}>{f}</span>) : (
              // The mockup's figures show only while no scheme is published.
              <>
                <span>
                  Last sync: today, 06:00 IST
                </span>
                {" "}
                <span>
                  4 changes reviewed and published · 1 awaiting review
                </span>
              </>
            )}
          </div>
          {schemes.length ? (
            <>
              <div className="schemegrid deskonly" style={{ marginTop: "2px" }}>
                {schemes.map((s) => (
                  <article key={s.id} className="scheme">
                    <div className="top">
                      <h3 lang={lang(s.title)}>{s.title}</h3>
                      <Badge variant={SCHEME_STATUS[s.status][1]}>{ts(`status.${s.status}`)}</Badge>
                    </div>
                    {s.summary && <p className="what" lang={lang(s.summary)}>{s.summary}</p>}
                    {s.is_stale && (
                      <p className="small" style={{ background: "var(--coral-wash)", borderLeft: "2px solid var(--coral)", padding: "10px 12px" }}>
                        {ts("stale")}
                      </p>
                    )}
                    {s.tranches.length > 0 && (
                      <dl>
                        {s.tranches.map((b) => (
                          <div key={b.id}>
                            <dt lang={lang(b.label)}>{b.label}</dt>
                            <dd lang={lang(bandText(b, locale, ts))}>{bandText(b, locale, ts)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    <div className="foot">
                      <Source dot>
                        {[s.source_name, s.verified_at ? ts("verifiedOn", { date: formatDate(s.verified_at, locale) }) : ts("notVerified")].filter(Boolean).join(" · ")}
                      </Source>
                      <TextLink href={`/schemes/${s.slug}`}>
                        {t("details")}<span className="sr-only" lang={lang(s.title)}> {s.title}</span>
                      </TextLink>
                    </div>
                  </article>
                ))}
              </div>
              <div className="carousel" tabIndex={0} role="region" aria-label={t("schemeUpdates")}>
                {schemes.map((s) => (
                  <article key={s.id} className="card wide">
                    <Badge variant={SCHEME_STATUS[s.status][1]} style={{ alignSelf: "flex-start" }}>
                      {ts(`status.${s.status}`)}
                    </Badge>
                    <h3 lang={lang(s.title)}>{s.title}</h3>
                    {s.summary && <p lang={lang(s.summary)}>{s.summary}</p>}
                    <Source dot>
                      {s.verified_at ? ts("verifiedOn", { date: formatDate(s.verified_at, locale) }) : ts("notVerified")}
                    </Source>
                  </article>
                ))}
              </div>
            </>
          ) : (
          <>
          <div className="schemegrid deskonly" lang="en" style={{ marginTop: "2px" }}>
            <article className="scheme">
              <div className="top">
                <h3>
                  Pradhan Mantri Mudra Yojana
                </h3>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                Collateral-free loans for micro enterprises, including first-time women-led units.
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
                Tarun Plus is for borrowers who have already repaid a Mudra loan.
              </p>
              <div className="foot">
                <Source dot>
                  mudra.org.in · verified 28 Aug 2026
                </Source>
                <TextLink href="/schemes">
                  Details
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h3>
                  Stand-Up India
                </h3>
                <Badge variant="chg">
                  Status changed
                </Badge>
              </div>
              <p className="what">
                Loans of ₹10 lakh to ₹1 crore for a new enterprise at least 51% owned by a woman.
              </p>
              <p className="small" style={{ background: "var(--coral-wash)", borderLeft: "2px solid var(--coral)", padding: "10px 12px" }}>
                The original scheme period has ended. A revamped version was announced by the Finance Minister in March 2026 and is being drafted. Confirm current status with your bank before preparing an application.
              </p>
              <div className="foot">
                <Source dot>
                  standupmitra.in · verified 28 Aug 2026
                </Source>
                <TextLink href="/schemes">
                  Details
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h3>
                  PMEGP
                </h3>
                <Badge variant="open">
                  Open
                </Badge>
              </div>
              <p className="what">
                Credit-linked subsidy for setting up a new micro-enterprise. Women applicants fall in the special category, which carries a higher subsidy rate than the general category.
              </p>
              <div className="foot">
                <Source dot>
                  kviconline.gov.in · verified 28 Aug 2026
                </Source>
                <TextLink href="/schemes">
                  Details
                </TextLink>
              </div>
            </article>
            <article className="scheme">
              <div className="top">
                <h3>
                  Startup India Seed Fund Scheme
                </h3>
                <Badge variant="soon">
                  Incubator windows close monthly
                </Badge>
              </div>
              <p className="what">
                Seed funding routed through recognised incubators, for DPIIT-recognised startups at proof-of-concept and early revenue stage.
              </p>
              <div className="foot">
                <Source dot>
                  seedfund.startupindia.gov.in · verified 28 Aug 2026
                </Source>
                <TextLink href="/schemes">
                  Details
                </TextLink>
              </div>
            </article>
          </div>
          <div className="carousel" tabIndex={0} lang="en" role="region" aria-label="Scheme updates">
            <article className="card wide">
              <Badge variant="open" style={{ alignSelf: "flex-start" }}>
                Open
              </Badge>
              <h3>
                Pradhan Mantri Mudra Yojana
              </h3>
              <p>
                Collateral-free loans from ₹50,000 to ₹20 lakh for micro enterprises.
              </p>
              <Source dot>
                verified 28 Aug
              </Source>
            </article>
            <article className="card wide">
              <Badge variant="chg" style={{ alignSelf: "flex-start" }}>
                Status changed
              </Badge>
              <h3>
                Stand-Up India
              </h3>
              <p>
                Original period ended. Revamp announced March 2026. Check before applying.
              </p>
              <Source dot>
                verified 28 Aug
              </Source>
            </article>
            <article className="card wide">
              <Badge variant="open" style={{ alignSelf: "flex-start" }}>
                Open
              </Badge>
              <h3>
                PMEGP
              </h3>
              <p>
                Subsidy for a new micro-enterprise. Higher rate for women applicants.
              </p>
              <Source dot>
                verified 28 Aug
              </Source>
            </article>
            <article className="card wide">
              <Badge variant="soon" style={{ alignSelf: "flex-start" }}>
                Closing soon
              </Badge>
              <h3>
                Startup India Seed Fund
              </h3>
              <p>
                Seed funding through recognised incubators.
              </p>
              <Source dot>
                verified 28 Aug
              </Source>
            </article>
          </div>
          </>
          )}
          <div style={{ marginTop: "22px", display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
            <Button href="/schemes">
              {t("allSchemes")}
            </Button>
            {" "}
            <span className="small">
              {t("confirmOfficial")}
            </span>
          </div>
        </div>
      </section>
      {/* ===== WHY WE EXIST ===== */}
      <section>
        <div className="wrap">
          <Led>{t("why")}</Led>
          <div className="two lean">
            <div>
              <h2 className="h-lg">
                {t("whyTitle")}
              </h2>
              <p className="lede" style={{ marginTop: "20px" }}>
                {t("whyStories")}
              </p>
              <p className="lede" style={{ marginTop: "16px" }}>
                {t("whyAccess")}
              </p>
            </div>
            <SlotShot image={slots["home.why_image"]}>
              <p lang="en">
                Place photograph — the community where we work. Establishes geography.
                {/* cms: home.why_image */}
              </p>
            </SlotShot>
          </div>
        </div>
      </section>
      {/* ===== PILLARS ===== */}
      <section className="alt">
        <div className="wrap">
          <Led>{t("whatWeDo")}</Led>
          <h2 className="h-lg" style={{ maxWidth: "22ch", marginBottom: "34px" }}>
            {t("pillarsTitle")}
          </h2>
          {pillars.length ? (
            <>
              <div className="rowlist deskonly">
                {pillars.map((p) => (
                  <Link key={p.id} className="row" href={`/work/${p.slug}`}>
                    <h3 lang={lang(p.title)}>
                      {p.title}
                      {p.spine && <div className="spine" lang={lang(p.spine)}>{p.spine}</div>}
                    </h3>
                    <div>
                      <p lang={lang(p.summary)}>{p.summary}</p>
                    </div>
                    <div>
                      <Badge variant={PILLAR_STATUS[p.status]}>{t(`pillarStatus.${p.status}`)}</Badge>
                    </div>
                  </Link>
                ))}
              </div>
              <div className="mobonly" style={{ marginTop: "16px" }}>
                {pillars.map((p, i) => (
                  <Link key={p.id} className="mtile" href={`/work/${p.slug}`}>
                    <span className="ic">{i + 1}</span>
                    <div>
                      <h3 lang={lang(p.title)}>{p.title}</h3>
                      {p.spine && <p lang={lang(p.spine)}>{p.spine}</p>}
                    </div>
                    <Badge variant={PILLAR_STATUS[p.status]}>{t(`pillarStatus.${p.status}`)}</Badge>
                  </Link>
                ))}
              </div>
            </>
          ) : (
          <>
          <div className="rowlist deskonly" lang="en">
            <Link className="row" href="/work/womens-economic-independence">
              <h3>
                Women&apos;s economic independence
                <div className="spine">
                  Skill → Income → Ownership → Independence
                </div>
              </h3>
              <div>
                <p>
                  Skills, micro-enterprise, financial literacy, self-help group enablement, and the credit and market links that turn a trade into an income.
                </p>
              </div>
              <div>
                <Badge variant="on">
                  Active
                </Badge>
              </div>
            </Link>
            {" "}
            <Link className="row" href="/work/womens-economic-independence">
              <h3>
                Learning &amp; digital access
                <div className="spine">
                  Access → Learn → Capability → Opportunity
                </div>
              </h3>
              <div>
                <p>
                  Digital and AI literacy, learning support, career guidance, and the classroom infrastructure that makes any of it possible.
                </p>
              </div>
              <div>
                <Badge variant="on">
                  Active
                </Badge>
              </div>
            </Link>
            {" "}
            <Link className="row" href="/work/womens-economic-independence">
              <h3>
                Skills to livelihood
                <div className="spine">
                  Train → Certify → Place → Progress
                </div>
              </h3>
              <div>
                <p>
                  Vocational and technology skilling, employability, entrepreneurship support, and direct linkage to employers who are actually hiring.
                </p>
              </div>
              <div>
                <Badge variant="des">
                  In design
                </Badge>
              </div>
            </Link>
            {" "}
            <Link className="row" href="/work/womens-economic-independence">
              <h3>
                Health access
                <div className="spine">
                  Awareness → Screening → Intervention → Referral → Follow-up
                </div>
              </h3>
              <div>
                <p>
                  Preventive and women&apos;s health, screening, and the follow-up most camps never do. A camp is an output. A completed referral is an outcome.
                </p>
              </div>
              <div>
                <Badge variant="pl">
                  Planned
                </Badge>
              </div>
            </Link>
          </div>
          <div className="mobonly" style={{ marginTop: "16px" }} lang="en">
            <Link className="mtile" href="/work/womens-economic-independence">
              <span className="ic">
                1
              </span>
              <div>
                <h3>
                  Women&apos;s economic independence
                </h3>
                <p>
                  Skill → Income → Ownership
                </p>
              </div>
              <Badge variant="on">
                Active
              </Badge>
            </Link>
            {" "}
            <Link className="mtile" href="/work/womens-economic-independence">
              <span className="ic">
                2
              </span>
              <div>
                <h3>
                  Learning &amp; digital access
                </h3>
                <p>
                  Access → Learn → Capability
                </p>
              </div>
              <Badge variant="on">
                Active
              </Badge>
            </Link>
            {" "}
            <Link className="mtile" href="/work/womens-economic-independence">
              <span className="ic">
                3
              </span>
              <div>
                <h3>
                  Skills to livelihood
                </h3>
                <p>
                  Train → Certify → Place
                </p>
              </div>
              <Badge variant="des">
                In design
              </Badge>
            </Link>
            {" "}
            <Link className="mtile" href="/work/womens-economic-independence">
              <span className="ic">
                4
              </span>
              <div>
                <h3>
                  Health access
                </h3>
                <p>
                  Screening → Referral → Follow-up
                </p>
              </div>
              <Badge variant="pl">
                Planned
              </Badge>
            </Link>
          </div>
          </>
          )}
        </div>
      </section>
      {/* ===== NUMBERS ===== */}
      <section>
        <div className="wrap">
          <Led>{t("impact")}</Led>
          <div className="two lean" style={{ alignItems: "end", marginBottom: "30px" }}>
            <h2 className="h-lg" style={{ maxWidth: "20ch" }}>
              {t("impactTitle")}
            </h2>
            <p className="lede">
              {t("impactLede")}
            </p>
          </div>
          <div className="nums">
            {METRICS.map(([key], i) => {
              // "—" until a verified, published figure exists (commitment 1).
              const m = metrics[i];
              const value = m?.value;
              const verified = m?.verified_at;
              const shown = value != null && verified;
              return (
                <div key={key}>
                  <div className="fig">
                    {shown ? `${new Intl.NumberFormat(`${locale}-IN`).format(value)}${m?.unit ? ` ${m.unit}` : ""}` : "—"}
                  </div>
                  <div className="lab">
                    <span lang={lang(m?.label)}>{m?.label || t(`metric.${key}`)}</span>
                    <div className="small">
                      {shown ? <>{m?.source_name && <><span lang={lang(m.source_name)}>{m.source_name}</span> · </>}{formatDate(verified, locale)}</> : t("awaitingFigure")}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      {/* ===== METHOD ===== */}
      <section className="alt">
        <div className="wrap">
          <Led>{t("how")}</Led>
          <div className="two lean" style={{ alignItems: "end", marginBottom: "36px" }}>
            <h2 className="h-lg" style={{ maxWidth: "19ch" }}>
              {t("howTitle")}
            </h2>
            <p className="lede">
              {t("howLede")}
            </p>
          </div>
          <ol className="method">
            <li className="step">
              <div className="n">
                1
              </div>
              <h3>
                {t("listen")}
              </h3>
              <p>
                {t("listenText")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                2
              </div>
              <h3>
                {t("design")}
              </h3>
              <p>
                {t("designText")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                3
              </div>
              <h3>
                {t("deliver")}
              </h3>
              <p>
                {t("deliverText")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                4
              </div>
              <h3>
                {t("measure")}
              </h3>
              <p>
                {t("measureText")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                5
              </div>
              <h3>
                {t("improve")}
              </h3>
              <p>
                {t("improveText")}
              </p>
            </li>
          </ol>
        </div>
      </section>
      {/* ===== FEATURED PROJECT ===== */}
      <section>
        <div className="wrap">
          <Led>{t("featured")}</Led>
          <Sheet>
            <h3 className={featured ? "h-md" : "h-md ph"} lang={featured ? lang(featured.title) : "en"}>
              {featured?.title ?? "Project name"}
            </h3>
            <dl className="meta">
              <div>
                <dt>
                  {t("status")}
                </dt>
                <dd lang={featured ? undefined : "en"}>
                  {featured ? t(`projectStatus.${featured.status}`) : "Active"}
                </dd>
              </div>
              {facts.map(([label, text]) => (
                <div key={label}>
                  <dt>
                    {label}
                  </dt>
                  <dd className={text ? undefined : "ph"} lang={lang(text)}>
                    {text || "——"}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="two" style={{ marginTop: "26px" }}>
              {(!featured || featured.progress_percent != null || featured.raised_paise != null) && (
                <div>
                  <h4 className="h-sm">
                    {t("funding")}
                  </h4>
                  {featured ? <Progress percent={featured.progress_percent} label={t("funding")} /> : <div className="bar"><i /></div>}
                  {/* The list read has no target, so only the raised figure is shown. */}
                  {featured?.raised_paise != null && <p className="small">{t("raised", { amount: formatPaise(featured.raised_paise, locale) })}</p>}
                </div>
              )}
              <div>
                {(!featured || tiers.length > 0) && (
                  <>
                    <h4 className="h-sm">
                      {t("contributionFunds")}
                    </h4>
                    <ul className="tiers" style={{ marginTop: "10px" }}>
                      {featured ? (
                        tiers.map((g) => (
                          <li key={g.id}>
                            <b>{formatPaise(g.amount_paise, locale)}</b>
                            <span>
                              {g.units} × <span lang={lang(g.label)}>{g.label}</span>
                              {g.is_adjusted && <> · {t("adjusted")}{g.adjustment_reason && <>: <span lang={lang(g.adjustment_reason)}>{g.adjustment_reason}</span></>}</>}
                            </span>
                          </li>
                        ))
                      ) : (
                      <>
                      <li lang="en">
                        <b>
                          ₹500
                        </b>
                        <span className="ph">
                          derived from a cost line
                        </span>
                      </li>
                      <li lang="en">
                        <b>
                          ₹2,500
                        </b>
                        <span className="ph">
                          derived from a cost line
                        </span>
                      </li>
                      <li lang="en">
                        <b>
                          ₹10,000
                        </b>
                        <span className="ph">
                          derived from a cost line
                        </span>
                      </li>
                      </>
                      )}
                    </ul>
                  </>
                )}
                <Button style={{ marginTop: "18px" }} href={featured ? `/projects/${featured.slug}` : "/projects/featured"}>
                  {t("openProject")}
                </Button>
              </div>
            </div>
          </Sheet>
        </div>
      </section>
      {/* ===== KNOWLEDGE TEASER ===== */}
      <section className="alt">
        <div className="wrap">
          <Led>{t("knowledge")}</Led>
          <div className="two lean" style={{ alignItems: "end", marginBottom: "26px" }}>
            <h2 className="h-lg" style={{ maxWidth: "21ch" }}>
              {t("knowledgeTitle")}
            </h2>
            <p className="lede">
              {t("knowledgeLede")}
            </p>
          </div>
          {articles.length ? (
            <>
              <div className="three deskonly">
                {articles.map((a) => (
                  <Link key={a.id} href={`/knowledge/${a.slug}`} lang={lang(a.title)}>
                    <div className="small" lang={lang(t(`kind.${a.kind}`))} style={{ color: "var(--coral-ink)", fontWeight: "500" }}>
                      {t(`kind.${a.kind}`)}
                    </div>
                    <h3 className="h-md" style={{ marginTop: "8px" }}>
                      {a.title}
                    </h3>
                    <p className="small" lang={lang(t("minutes", { n: 1 }))} style={{ marginTop: "8px" }}>
                      {[a.read_minutes !== null ? t("minutes", { n: a.read_minutes }) : null, locale === "hi" && !a.fellBack ? t("bothLanguages") : null].filter(Boolean).join(" · ")}
                    </p>
                  </Link>
                ))}
              </div>
              <div className="carousel">
                {articles.map((a) => (
                  <Link key={a.id} className="card" href={`/knowledge/${a.slug}`}>
                    <span className="small" style={{ color: "var(--coral-ink)" }}>
                      {t(`kind.${a.kind}`)}
                    </span>
                    <h3 lang={lang(a.title)}>{a.title}</h3>
                    {a.read_minutes !== null && <p>{t("minutes", { n: a.read_minutes })}</p>}
                  </Link>
                ))}
              </div>
            </>
          ) : (
          <>
          <div className="three deskonly" lang="en">
            <Link href="/knowledge/writing-a-project-report-a-bank-will-accept">
              <div className="small" style={{ color: "var(--coral-ink)", fontWeight: "500" }}>
                Guide
              </div>
              <h3 className="h-md" style={{ marginTop: "8px" }}>
                Writing a project report a bank will accept
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                12 min · Hindi and English · practical, with a template
              </p>
            </Link>
            {" "}
            <Link href="/knowledge">
              <div className="small" style={{ color: "var(--coral-ink)", fontWeight: "500" }}>
                Research
              </div>
              <h3 className="h-md" style={{ marginTop: "8px" }}>
                Why collateral-free credit still doesn&apos;t reach rural women
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                18 min · with sources and data
              </p>
            </Link>
            {" "}
            <Link href="/knowledge">
              <div className="small" style={{ color: "var(--coral-ink)", fontWeight: "500" }}>
                Field note
              </div>
              <h3 className="h-md" style={{ marginTop: "8px" }}>
                What we got wrong in our first training cohort
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                7 min · from the field
              </p>
            </Link>
          </div>
          <div className="carousel" lang="en">
            <Link className="card" href="/knowledge/writing-a-project-report-a-bank-will-accept">
              <span className="small" style={{ color: "var(--coral-ink)" }}>
                Guide
              </span>
              <h3>
                Writing a project report a bank will accept
              </h3>
              <p>
                12 min · with a template
              </p>
            </Link>
            {" "}
            <Link className="card" href="/knowledge">
              <span className="small" style={{ color: "var(--coral-ink)" }}>
                Research
              </span>
              <h3>
                Why collateral-free credit still doesn&apos;t reach rural women
              </h3>
              <p>
                18 min · with sources
              </p>
            </Link>
            {" "}
            <Link className="card" href="/knowledge">
              <span className="small" style={{ color: "var(--coral-ink)" }}>
                Field note
              </span>
              <h3>
                What we got wrong in our first cohort
              </h3>
              <p>
                7 min
              </p>
            </Link>
          </div>
          </>
          )}
          <div style={{ marginTop: "22px" }}>
            <Button ghost href="/knowledge">
              {t("openKnowledge")}
            </Button>
          </div>
        </div>
      </section>
      {/* ===== PARTNER ===== */}
      <section>
        <div className="wrap">
          <Led>{t("partnerWithUs")}</Led>
          <h2 className="h-lg" style={{ maxWidth: "24ch", marginBottom: "32px" }}>
            {t("partnerTitle")}
          </h2>
          <div className="three deskonly">
            <div>
              <h3 className="h-md">
                {t("corporate")}
              </h3>
              <p className="body" style={{ marginTop: "9px", fontSize: "16px" }}>
                {t("corporateText")}
              </p>
              <Button style={{ marginTop: "18px" }} href="/partner">
                {t("corporateCta")}
              </Button>
            </div>
            <div>
              <h3 className="h-md">
                {t("government")}
              </h3>
              <p className="body" style={{ marginTop: "9px", fontSize: "16px" }}>
                {t("governmentText")}
              </p>
              <Button ghost style={{ marginTop: "18px" }} href="/partner">
                {t("governmentCta")}
              </Button>
            </div>
            <div>
              <h3 className="h-md">
                {t("contribute")}
              </h3>
              <p className="body" style={{ marginTop: "9px", fontSize: "16px" }}>
                {t("contributeText")}
              </p>
              <Button ghost style={{ marginTop: "18px" }} href="/partner">
                {t("contributeCta")}
              </Button>
            </div>
          </div>
          <div className="mobonly">
            <Link className="mtile" href="/partner">
              <span className="ic">
                C
              </span>
              <div>
                <h3>
                  {t("corporate")}
                </h3>
                <p>
                  {t("corporateShort")}
                </p>
              </div>
            </Link>
            {" "}
            <Link className="mtile" href="/partner">
              <span className="ic">
                G
              </span>
              <div>
                <h3>
                  {t("government")}
                </h3>
                <p>
                  {t("governmentShort")}
                </p>
              </div>
            </Link>
            {" "}
            <Link className="mtile" href="/partner">
              <span className="ic">
                V
              </span>
              <div>
                <h3>
                  {t("volunteer")}
                </h3>
                <p>
                  {t("volunteerShort")}
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>
      {/* ===== ACCOUNTABILITY ===== */}
      <section className="alt">
        <div className="wrap">
          <Led>{t("accountability")}</Led>
          <div className="two lean" style={{ alignItems: "end" }}>
            <h2 className="h-lg" style={{ maxWidth: "20ch" }}>
              {t("accountabilityTitle")}
            </h2>
            <p className="lede">
              {t("accountabilityLede")}
            </p>
          </div>
          <div className="four" style={{ marginTop: "26px" }}>
            <Link href="/accountability">
              <h3 className="h-sm">
                {t("registrations")}
              </h3>
              <p className="small" style={{ marginTop: "5px" }}>
                {t("registrationsText")}
              </p>
            </Link>
            {" "}
            <Link href="/accountability">
              <h3 className="h-sm">
                {t("governance")}
              </h3>
              <p className="small" style={{ marginTop: "5px" }}>
                {t("governanceText")}
              </p>
            </Link>
            {" "}
            <Link href="/accountability">
              <h3 className="h-sm">
                {t("financials")}
              </h3>
              <p className="small" style={{ marginTop: "5px" }}>
                {t("financialsText")}
              </p>
            </Link>
            {" "}
            <Link href="/accountability">
              <h3 className="h-sm">
                {t("notProven")}
              </h3>
              <p className="small" style={{ marginTop: "5px" }}>
                {t("notProvenText")}
              </p>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
