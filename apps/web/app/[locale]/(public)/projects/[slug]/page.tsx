import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { Badge, Button, Progress, Sheet, type BadgeVariant } from "@/components/ui/primitives";
import { getProjectBySlug, getProjects } from "@/lib/content";
import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/page-metadata";
import { siteUrl } from "@/lib/seo";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { hasPublishedContent, textLang } from "@/lib/i18n/content";

// Ported from the Approved Design, page #p-project. The project, its objectives,
// cost lines and giving tiers come from the *_public views; the mockup's
// placeholders show for the seeded slug while nothing is published. A published
// project shows only what staff filled in; an empty part is left out.

type Props = { params: Promise<{ locale: string; slug: string }> };

// Shown from the mockup when the database has no row for it yet.
const SEEDED = "featured";
const STATUS: Record<"upcoming" | "active" | "completed", BadgeVariant> = { upcoming: "soon", active: "on", completed: "shut" };

// Published slugs prerender; any other slug renders on request and 404s unless found (or seeded).
export const dynamicParams = true;
export async function generateStaticParams() {
  return (await getProjects("en").catch(() => [])).map((p) => ({ slug: p.slug }));
}

async function load({ params }: Props) {
  const { locale, slug } = await params;
  // An address with a dot in it skips the middleware, so anything can stand in for the language.
  if (!hasLocale(routing.locales, locale)) notFound();
  const project = await getProjectBySlug(slug, locale);
  if (!project && slug !== SEEDED) notFound();
  return { locale, project };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, project } = await load(props);
  const t = await getTranslations({ locale, namespace: "ProjectPage" });
  return pageMetadata(`/projects/${project?.slug ?? SEEDED}`, locale, { title: project?.title ?? t("project"), description: project?.summary }, { ownImage: true });
}

export default async function ProjectPage(props: Props) {
  const { locale, project: p } = await load(props);
  const [t, tf] = await Promise.all([getTranslations({ locale, namespace: "ProjectPage" }), getTranslations({ locale, namespace: "Filters" })]);
  const status = p?.status ?? "active";
  const lines = p?.cost_lines ?? [];
  const required = lines.reduce((sum, c) => sum + c.unit_cost_paise * c.quantity, 0);
  const raised = p?.raised_paise ?? null;
  const lang = (text: string | null | undefined) => textLang(locale, text);
  const facts = ([
    ...(p?.location && !p.state && !p.district ? [[t("location"), p.location]] : [[t("state"), p?.state], [t("district"), p?.district]]),
    [t("community"), p?.community],
    [t("participants"), p?.participants == null ? null : new Intl.NumberFormat(`${locale}-IN`).format(p.participants)],
    [t("started"), p?.start_date && formatDate(p.start_date, locale, { month: "long" })],
    [t("deliveryPartner"), p?.delivery_partner],
  ] as [string, string | null | undefined][]).filter(([, text]) => !p || text);
  // No cost lines means no target; the raised figure shows only where staff switched it on.
  const funding = [
    raised != null && t("raised", { amount: formatPaise(raised, locale) }),
    lines.length > 0 && t("required", { amount: formatPaise(required, locale) }),
    raised != null && lines.length > 0 && t("gap", { amount: formatPaise(Math.max(required - raised, 0), locale) }),
  ].filter(Boolean).join(" · ");
  return (
    <>
      {p?.fellBack && hasPublishedContent(locale) && <FallbackNotice />}
      {p && <JsonLd data={breadcrumbLd(siteUrl(), locale, [[t("projects"), "/projects"], [p.title, `/projects/${p.slug}`]])} />}
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              {t("home")}
            </Link>
            {" "}
            /
            {" "}
            <Link href="/projects">
              {t("projects")}
            </Link>
            {" "}
            / <span lang={lang(p?.title)}>{p?.title ?? t("project")}</span>
          </div>
          <Badge variant={STATUS[status]}>{tf(`status.${status}`)}</Badge>
          {p ? (
            <>
              <h1 className="h-xl" lang={lang(p.title)} style={{ maxWidth: "20ch", marginTop: "12px" }}>
                {p.title}
              </h1>
              {p.summary && (
                <p className="lede" lang={lang(p.summary)} style={{ marginTop: "14px" }}>
                  {p.summary}
                </p>
              )}
            </>
          ) : (
            <>
              <h1 className="h-xl ph" lang="en" style={{ maxWidth: "20ch", marginTop: "12px" }}>
                Project name
              </h1>
              <p className="lede ph" lang="en" style={{ marginTop: "14px" }}>
                One-line impact statement.
              </p>
            </>
          )}
        </div>
      </div>
      <section>
        <div className="wrap">
          <Sheet>
            {facts.length > 0 && (
              <dl className="meta" style={{ borderTop: "0", paddingTop: "0", marginTop: "0" }}>
                {facts.map(([label, text]) => (
                  <div key={label}>
                    <dt>
                      {label}
                    </dt>
                    <dd className={text ? undefined : "ph"} lang={lang(text)}>{text || "——"}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="two" style={{ marginTop: facts.length > 0 ? "32px" : "0" }}>
              <div>
                {(!p || p.body) && (
                  <>
                    <h2 className="h-sm">
                      {t("problem")}
                    </h2>
                    {p ? (
                      <p className="body" lang={lang(p.body)} style={{ marginTop: "7px", whiteSpace: "pre-line" }}>
                        {p.body}
                      </p>
                    ) : (
                      <p className="body ph" lang="en" style={{ marginTop: "7px" }}>
                        80 to 120 words, specific to this place, with a source for any statistic quoted.
                      </p>
                    )}
                  </>
                )}
                {(!p || p.plan) && (
                  <>
                    <h2 className="h-sm" style={{ marginTop: "24px" }}>
                      {t("whatWeWillDo")}
                    </h2>
                    {p ? (
                      <p className="body" lang={lang(p.plan)} style={{ marginTop: "7px", whiteSpace: "pre-line" }}>
                        {p.plan}
                      </p>
                    ) : (
                      <p className="body ph" lang="en" style={{ marginTop: "7px" }}>
                        The intervention, stepwise, in plain language.
                      </p>
                    )}
                  </>
                )}
                {(!p || p.objectives.length > 0 || p.additions.length > 0) && (
                  <>
                    <h2 className="h-sm" style={{ marginTop: "24px" }}>
                      {t("objectives")}
                    </h2>
                    <p className="small" style={{ marginTop: "7px" }}>
                      {t("objectivesNote")}
                    </p>
                    {p && (
                      <ul className="small" style={{ marginTop: "7px", listStyle: "disc", paddingLeft: "18px" }}>
                        {p.objectives.map((o) => (
                          <li key={o.id} lang={lang(o.body)}>{o.body}</li>
                        ))}
                        {p.additions.map((a) => (
                          <li key={a.id}>
                            <span lang={lang(a.body)}>{a.body}</span> ({t("added", { date: formatDate(a.added_at, locale) })})
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
                {(!p || p.measures.length > 0) && (
                  <>
                    <h2 className="h-sm" style={{ marginTop: "24px" }}>
                      {t("measure")}
                    </h2>
                    {p ? (
                      <ul className="small" style={{ marginTop: "7px", listStyle: "disc", paddingLeft: "18px" }}>
                        {p.measures.map((m, i) => (
                          <li key={i} lang={lang(m)}>{m}</li>
                        ))}
                      </ul>
                    ) : (
                      <ul lang="en" className="small" style={{ marginTop: "7px", listStyle: "disc", paddingLeft: "18px" }}>
                        <li>
                          Enrolment, attendance, completion
                        </li>
                        <li>
                          Certification
                        </li>
                        <li>
                          Placement or self-employment
                        </li>
                        <li>
                          Income change at six and twelve months
                        </li>
                      </ul>
                    )}
                  </>
                )}
              </div>
              <div>
                {(!p || p.progress_percent != null || funding) && (
                  <>
                    <h2 className="h-sm">
                      {t("funding")}
                    </h2>
                    {p ? <Progress percent={p.progress_percent} label={t("funding")} /> : <div className="bar"><i /></div>}
                    {funding && (
                      <p className="small">
                        {funding}
                      </p>
                    )}
                  </>
                )}
                {(!p || lines.length > 0) && (
                  <table className="ledger" style={{ marginTop: "22px" }}>
                    <thead>
                      <tr>
                        <th>
                          {t("costLine")}
                        </th>
                        <th>
                          {t("amount")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {p ? (
                        <>
                          {lines.map((c) => (
                            <tr key={c.id}>
                              <td lang={lang(c.label)}>{c.label}</td>
                              <td>{formatPaise(c.unit_cost_paise * c.quantity, locale)}</td>
                            </tr>
                          ))}
                          <tr>
                            <td>
                              {t("total")}
                            </td>
                            <td>{formatPaise(required, locale)}</td>
                          </tr>
                        </>
                      ) : (
                        <>
                          <tr>
                            <td className="ph" lang="en">
                              Trainer fees
                            </td>
                            <td className="ph">
                              ₹——
                            </td>
                          </tr>
                          <tr>
                            <td className="ph" lang="en">
                              Devices and connectivity
                            </td>
                            <td className="ph">
                              ₹——
                            </td>
                          </tr>
                          <tr>
                            <td className="ph" lang="en">
                              Materials, per participant
                            </td>
                            <td className="ph">
                              ₹——
                            </td>
                          </tr>
                          <tr>
                            <td className="ph" lang="en">
                              Venue and logistics
                            </td>
                            <td className="ph">
                              ₹——
                            </td>
                          </tr>
                          <tr>
                            <td className="ph" lang="en">
                              Monitoring and follow-up
                            </td>
                            <td className="ph">
                              ₹——
                            </td>
                          </tr>
                          <tr>
                            <td>
                              {t("total")}
                            </td>
                            <td className="ph">
                              ₹——
                            </td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                )}
                {(!p || p.giving_tiers.length > 0) && (
                  <>
                    <h2 className="h-sm" style={{ marginTop: "26px" }}>
                      {t("funds")}
                    </h2>
                    <ul className="tiers" style={{ marginTop: "9px" }}>
                      {p ? (
                        p.giving_tiers.map((g) => (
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
                          <li>
                            <b>
                              ₹500
                            </b>
                            <span className="ph" lang="en">
                              from cost line 3
                            </span>
                          </li>
                          <li>
                            <b>
                              ₹2,500
                            </b>
                            <span className="ph" lang="en">
                              from cost line 2
                            </span>
                          </li>
                          <li>
                            <b>
                              ₹10,000
                            </b>
                            <span className="ph" lang="en">
                              from cost line 1
                            </span>
                          </li>
                        </>
                      )}
                    </ul>
                    <p className="small" style={{ marginTop: "10px" }}>
                      {t("tiersNote")}
                    </p>
                  </>
                )}
                <div className="cta">
                  {status !== "completed" && (
                    <Button href={p ? `/give?project=${p.slug}` : "/give"}>
                      {t("fund")}
                    </Button>
                  )}
                  <Button ghost href="/partner">
                    {t("csr")}
                  </Button>
                </div>
              </div>
            </div>
            {(!p || p.unknowns) && (
              <div className="unknown">
                <h2 className="h-sm">
                  {t("unknowns")}
                </h2>
                {p ? (
                  <p className="body" lang={lang(p.unknowns)} style={{ marginTop: "6px", whiteSpace: "pre-line" }}>
                    {p.unknowns}
                  </p>
                ) : (
                  <p className="body ph" lang="en" style={{ marginTop: "6px" }}>
                    One honest paragraph: what this intervention has not yet demonstrated, and what evidence would settle it.
                  </p>
                )}
              </div>
            )}
          </Sheet>
        </div>
      </section>
    </>
  );
}
