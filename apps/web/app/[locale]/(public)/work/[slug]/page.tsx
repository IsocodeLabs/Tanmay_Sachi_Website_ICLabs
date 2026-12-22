import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Badge, Button, Chip, type BadgeVariant } from "@/components/ui/primitives";
import { SlotShot } from "@/components/ui/slot-shot";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/page-metadata";
import { siteUrl } from "@/lib/seo";
import { getPillarBySlug, getPillars, getProjects, getRelatedSchemes, getSlotImages } from "@/lib/content";
import { textLang } from "@/lib/i18n/content";

// Ported from the Approved Design, page #p-pillar. The pillar comes from
// pillars_public; the mockup's copy below is the seeded slug's fallback while
// nothing is published. A published pillar shows only what staff filled in.

type Props = { params: Promise<{ locale: string; slug: string }> };

// Shown from the mockup when the database has no row for it yet.
const SEEDED = "womens-economic-independence";
const STATUS: Record<"active" | "design" | "planned", BadgeVariant> = {
  active: "on",
  design: "des",
  planned: "pl",
};

// Published slugs prerender; any other slug renders on request and 404s unless found (or seeded).
export const dynamicParams = true;
export async function generateStaticParams() {
  return (await getPillars("en").catch(() => [])).map((p) => ({ slug: p.slug }));
}

async function load({ params }: Props) {
  const { locale, slug } = await params;
  // An address with a dot in it skips the middleware, so anything can stand in for the language.
  if (!hasLocale(routing.locales, locale)) notFound();
  const pillar = await getPillarBySlug(slug, locale);
  if (!pillar && slug !== SEEDED) notFound();
  return { locale, slug, pillar };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, slug, pillar } = await load(props);
  return pageMetadata(`/work/${slug}`, locale, { title: pillar?.title ?? "Women's economic independence", description: pillar?.summary });
}

export default async function PillarPage(props: Props) {
  const { locale, slug, pillar } = await load(props);
  const [projects, slots, related, t] = await Promise.all([
    getProjects(locale, slug),
    getSlotImages(locale),
    pillar ? getRelatedSchemes(locale, "pillar", pillar.id) : [],
    getTranslations({ locale, namespace: "PillarPage" }),
  ]);
  const title = pillar?.title ?? "Women's economic independence";
  const status = pillar?.status ?? "active";
  // The pillar's own hero image (0036), else the one chosen for every pillar page.
  const image = slots[`pillar.image:${slug}`] ?? slots["pillar.image"];
  const sample = pillar ? undefined : "en";
  const lang = (text: string | null | undefined) => textLang(locale, text);
  return (
    <>
      {pillar && <JsonLd data={breadcrumbLd(siteUrl(), locale, [[t("work"), "/work"], [pillar.title, `/work/${slug}`]])} />}
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              {t("home")}
            </Link>
            {" "}
            /
            {" "}
            <Link href="/work">
              {t("work")}
            </Link>
            {" "}
            / <span lang={lang(title)}>{title}</span>
          </div>
          <Badge variant={STATUS[status]}>{t(`status.${status}`)}</Badge>
          <h1 className="h-xl" lang={lang(title)} style={{ maxWidth: "16ch", marginTop: "12px" }}>
            {title}
          </h1>
          {(!pillar || pillar.spine) && (
            <p className="lede" lang={pillar ? lang(pillar.spine) : sample} style={{ marginTop: "16px", maxWidth: "58ch" }}>
              {pillar ? pillar.spine : "Skill → Income → Ownership → Independence. Four stages, and most programmes stop after the first."}
            </p>
          )}
        </div>
      </div>
      <section>
        <div className="wrap">
          <div className="two lean">
            {pillar ? (
              <div className="artbody" style={{ maxWidth: "64ch" }}>
                {(pillar.body ?? pillar.summary) && <p lang={lang(pillar.body ?? pillar.summary)} style={{ whiteSpace: "pre-line" }}>{pillar.body ?? pillar.summary}</p>}
                {pillar.measures.length > 0 && (
                  <>
                    <h2>{t("measure")}</h2>
                    <ul>
                      {pillar.measures.map((m) => (
                        <li key={m} lang={lang(m)}>{m}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            ) : (
            <div className="artbody" lang="en" style={{ maxWidth: "64ch" }}>
              <p>
                Training is the cheap part. A three-week tailoring course costs a few thousand rupees a head and produces a certificate. What it does not produce is income, because the distance between knowing a trade and earning from it is made of things a course does not touch: a machine, working capital, a first buyer, a bank account in her own name, and the confidence to walk into a branch.
              </p>
              <p>
                So we treat the whole chain as the programme, and we only count the end of it.
              </p>
              <h2>
                What we actually do
              </h2>
              <ul>
                <li>
                  Skills training in trades local employers and local markets are asking for
                </li>
                <li>
                  Enterprise setup support: costing, sourcing, pricing, registration
                </li>
                <li>
                  Financial literacy that ends in an account and a credit application, not a workshop
                </li>
                <li>
                  Self-help group formation and federation linkage where the block structure supports it
                </li>
                <li>
                  Market and buyer linkage, including institutional buyers
                </li>
                <li>
                  Digital access, because a woman who cannot use a phone cannot use a scheme portal
                </li>
              </ul>
              <h2>
                What we measure
              </h2>
              <ul>
                <li>
                  Enrolment, attendance and completion
                </li>
                <li>
                  Whether she is earning independently at six months and at twelve
                </li>
                <li>
                  How much that income changed, against a baseline taken at enrolment
                </li>
                <li>
                  Whether the bank account and any credit are in her name
                </li>
                <li>
                  Drop-out, and the reason, recorded honestly
                </li>
              </ul>
              <h2>
                What we don&apos;t claim
              </h2>
              <p>
                We do not claim to have changed household decision-making, or confidence, or status. Those things may well change. We have no instrument that measures them credibly at our scale, so we do not put them in a report.
              </p>
            </div>
            )}
            {(!pillar || image || related.length > 0 || projects.length > 0) && (
              <aside>
                {(!pillar || image) && (
                  <SlotShot image={image} className="tall" style={{ minHeight: "300px" }}>
                    <p lang="en">
                      Photograph — hands at work. A skill being performed. Faces optional.
                      {/* cms: pillar.image */}
                    </p>
                  </SlotShot>
                )}
                {(!pillar || related.length > 0) && (
                  <div style={{ marginTop: !pillar || image ? "22px" : "0", border: "1px solid var(--rule)", padding: "20px" }}>
                    <h2 className="h-sm">
                      {t("related")}
                    </h2>
                    <p className="small" style={{ marginTop: "6px" }}>
                      {t("relatedText")}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "7px", marginTop: "12px" }}>
                      {pillar ? related.map((s) => (
                        <Chip key={s.id} href={`/schemes/${s.slug}`} lang={lang(s.title)}>{s.title}</Chip>
                      )) : (<>
                      <Chip href="/schemes" lang="en">
                        Mudra Yojana
                      </Chip>
                      <Chip href="/schemes" lang="en">
                        PMEGP
                      </Chip>
                      {" "}
                      <Chip href="/schemes" lang="en">
                        CGTMSE
                      </Chip>
                      <Chip href="/schemes" lang="en">
                        PM Vishwakarma
                      </Chip>
                      </>)}
                    </div>
                  </div>
                )}
                {(!pillar || projects.length > 0) && (
                  <div style={{ marginTop: "16px", border: "1px solid var(--rule)", padding: "20px" }}>
                    <h2 className="h-sm">
                      {t("projects")}
                    </h2>
                    {projects.length ? (
                      <ul className="small" style={{ marginTop: "6px" }}>
                        {projects.map((p) => (
                          <li key={p.id}>
                            <Link href={`/projects/${p.slug}`} lang={lang(p.title)}>{p.title}</Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="small ph" lang="en" style={{ marginTop: "6px" }}>
                        Filled from the projects collection.
                      </p>
                    )}
                    <Button ghost sm style={{ marginTop: "12px" }} href="/projects">
                      {t("seeProjects")}
                    </Button>
                  </div>
                )}
              </aside>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
