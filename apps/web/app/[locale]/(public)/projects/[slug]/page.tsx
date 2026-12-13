import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Button, Sheet, type BadgeVariant } from "@/components/ui/primitives";
import { getProjectBySlug, getProjects, type Locale } from "@/lib/content";
import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/page-metadata";
import { siteUrl } from "@/lib/seo";

// Ported from the Approved Design, page #p-project. The project, its objectives,
// cost lines and giving tiers come from the *_public views; the mockup's
// placeholders show for the seeded slug while nothing is published.

type Props = { params: Promise<{ locale: string; slug: string }> };

// Shown from the mockup when the database has no row for it yet.
const SEEDED = "featured";
const STATUS: Record<"upcoming" | "active" | "completed", { variant: BadgeVariant; label: string }> = {
  upcoming: { variant: "soon", label: "Upcoming" },
  active: { variant: "on", label: "Active" },
  completed: { variant: "shut", label: "Completed" },
};

// Published slugs prerender; any other slug renders on request and 404s unless found (or seeded).
export const dynamicParams = true;
export async function generateStaticParams() {
  return (await getProjects("en")).map((p) => ({ slug: p.slug }));
}

async function load({ params }: Props) {
  const { locale, slug } = await params;
  const project = await getProjectBySlug(slug, locale as Locale);
  if (!project && slug !== SEEDED) notFound();
  return { locale: locale as Locale, project };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, project } = await load(props);
  return pageMetadata(`/projects/${project?.slug ?? SEEDED}`, locale, { title: project?.title ?? "Project", description: project?.summary }, { ownImage: true });
}

export default async function ProjectPage(props: Props) {
  const { locale, project: p } = await load(props);
  const status = STATUS[p?.status ?? "active"];
  const lines = p?.cost_lines ?? [];
  const required = lines.reduce((sum, c) => sum + c.unit_cost_paise * c.quantity, 0);
  const raised = p?.raised_paise ?? null;
  const fact = (text: string | null | undefined) => <dd className={text ? undefined : "ph"}>{text || "——"}</dd>;
  return (
    <>
      {p && <JsonLd data={breadcrumbLd(siteUrl(), locale, [["Projects", "/projects"], [p.title, `/projects/${p.slug}`]])} />}
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              Home
            </Link>
            {" "}
            /
            {" "}
            <Link href="/projects">
              Projects
            </Link>
            {" "}
            / {p?.title ?? "Project"}
          </div>
          <Badge variant={status.variant}>{status.label}</Badge>
          {p ? (
            <>
              <h1 className="h-xl" style={{ maxWidth: "20ch", marginTop: "12px" }}>
                {p.title}
              </h1>
              {p.summary && (
                <p className="lede" style={{ marginTop: "14px" }}>
                  {p.summary}
                </p>
              )}
            </>
          ) : (
            <>
              <h1 className="h-xl ph" style={{ maxWidth: "20ch", marginTop: "12px" }}>
                Project name
              </h1>
              <p className="lede ph" style={{ marginTop: "14px" }}>
                One-line impact statement.
              </p>
            </>
          )}
        </div>
      </div>
      <section>
        <div className="wrap">
          <Sheet>
            <dl className="meta" style={{ borderTop: "0", paddingTop: "0", marginTop: "0" }}>
              {p?.location && !p.state && !p.district ? (
                <div>
                  <dt>
                    Location
                  </dt>
                  <dd>
                    {p.location}
                  </dd>
                </div>
              ) : (
                <>
                  <div>
                    <dt>
                      State
                    </dt>
                    {fact(p?.state)}
                  </div>
                  <div>
                    <dt>
                      District
                    </dt>
                    {fact(p?.district)}
                  </div>
                </>
              )}
              <div>
                <dt>
                  Community
                </dt>
                {fact(p?.community)}
              </div>
              <div>
                <dt>
                  Participants
                </dt>
                {fact(p?.participants == null ? null : new Intl.NumberFormat(`${locale}-IN`).format(p.participants))}
              </div>
              <div>
                <dt>
                  Started
                </dt>
                {fact(p?.start_date && formatDate(p.start_date, locale, { month: "long" }))}
              </div>
              <div>
                <dt>
                  Delivery partner
                </dt>
                {fact(p?.delivery_partner)}
              </div>
            </dl>
            <div className="two" style={{ marginTop: "32px" }}>
              <div>
                <h4 className="h-sm">
                  The problem
                </h4>
                {p?.body ? (
                  <p className="body" style={{ marginTop: "7px", whiteSpace: "pre-line" }}>
                    {p.body}
                  </p>
                ) : (
                  <p className="body ph" style={{ marginTop: "7px" }}>
                    80 to 120 words, specific to this place, with a source for any statistic quoted.
                  </p>
                )}
                {/* content-gap: problem and intervention share one body field, so "What we will do" stays a placeholder */}
                <h4 className="h-sm" style={{ marginTop: "24px" }}>
                  What we will do
                </h4>
                <p className="body ph" style={{ marginTop: "7px" }}>
                  The intervention, stepwise, in plain language.
                </p>
                <h4 className="h-sm" style={{ marginTop: "24px" }}>
                  Objectives
                </h4>
                <p className="small" style={{ marginTop: "7px" }}>
                  Locked at publication. Additions are dated and versioned; nothing is silently edited.
                </p>
                {p && (p.objectives.length > 0 || p.additions.length > 0) && (
                  <ul className="small" style={{ marginTop: "7px", listStyle: "disc", paddingLeft: "18px" }}>
                    {p.objectives.map((o) => (
                      <li key={o.id}>{o.body}</li>
                    ))}
                    {p.additions.map((a) => (
                      <li key={a.id}>
                        {a.body} (added {formatDate(a.added_at, locale)})
                      </li>
                    ))}
                  </ul>
                )}
                <h4 className="h-sm" style={{ marginTop: "24px" }}>
                  What we will measure
                </h4>
                {p?.measures.length ? (
                  <ul className="small" style={{ marginTop: "7px", listStyle: "disc", paddingLeft: "18px" }}>
                    {p.measures.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                ) : (
                  <ul className="small" style={{ marginTop: "7px", listStyle: "disc", paddingLeft: "18px" }}>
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
              </div>
              <div>
                <h4 className="h-sm">
                  Funding
                </h4>
                <div className="bar">
                  <i style={p?.progress_percent == null ? undefined : { width: `${p.progress_percent}%` }} />
                </div>
                <p className="small">
                  {raised != null ? formatPaise(raised, locale) : <span className="ph">₹——</span>}
                  {" "}
                  raised
                  {/* No cost lines means no target: show only what was raised. */}
                  {lines.length > 0 && (
                    <>
                      {" "}
                      ·
                      {" "}
                      {formatPaise(required, locale)}
                      {" "}
                      required · gap
                      {" "}
                      {raised != null ? formatPaise(Math.max(required - raised, 0), locale) : <span className="ph">₹——</span>}
                    </>
                  )}
                </p>
                <table className="ledger" style={{ marginTop: "22px" }}>
                  <thead>
                    <tr>
                      <th>
                        Cost line
                      </th>
                      <th>
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.length ? (
                      <>
                        {lines.map((c) => (
                          <tr key={c.id}>
                            <td>{c.label}</td>
                            <td>{formatPaise(c.unit_cost_paise * c.quantity, locale)}</td>
                          </tr>
                        ))}
                        <tr>
                          <td>
                            Total
                          </td>
                          <td>{formatPaise(required, locale)}</td>
                        </tr>
                      </>
                    ) : (
                      <>
                        <tr>
                          <td className="ph">
                            Trainer fees
                          </td>
                          <td className="ph">
                            ₹——
                          </td>
                        </tr>
                        <tr>
                          <td className="ph">
                            Devices and connectivity
                          </td>
                          <td className="ph">
                            ₹——
                          </td>
                        </tr>
                        <tr>
                          <td className="ph">
                            Materials, per participant
                          </td>
                          <td className="ph">
                            ₹——
                          </td>
                        </tr>
                        <tr>
                          <td className="ph">
                            Venue and logistics
                          </td>
                          <td className="ph">
                            ₹——
                          </td>
                        </tr>
                        <tr>
                          <td className="ph">
                            Monitoring and follow-up
                          </td>
                          <td className="ph">
                            ₹——
                          </td>
                        </tr>
                        <tr>
                          <td>
                            Total
                          </td>
                          <td className="ph">
                            ₹——
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
                <h4 className="h-sm" style={{ marginTop: "26px" }}>
                  What your contribution funds
                </h4>
                <ul className="tiers" style={{ marginTop: "9px" }}>
                  {p?.giving_tiers.length ? (
                    p.giving_tiers.map((g) => (
                      <li key={g.id}>
                        <b>{formatPaise(g.amount_paise, locale)}</b>
                        <span>
                          {g.units} × {g.label}
                          {g.is_adjusted && ` · adjusted${g.adjustment_reason ? `: ${g.adjustment_reason}` : ""}`}
                        </span>
                      </li>
                    ))
                  ) : (
                    <>
                      <li>
                        <b>
                          ₹500
                        </b>
                        <span className="ph">
                          from cost line 3
                        </span>
                      </li>
                      <li>
                        <b>
                          ₹2,500
                        </b>
                        <span className="ph">
                          from cost line 2
                        </span>
                      </li>
                      <li>
                        <b>
                          ₹10,000
                        </b>
                        <span className="ph">
                          from cost line 1
                        </span>
                      </li>
                    </>
                  )}
                </ul>
                <p className="small" style={{ marginTop: "10px" }}>
                  Tiers are generated from the budget above. They cannot be typed by hand, which is how we know they are true.
                </p>
                <div className="cta">
                  <Button href="/give">
                    Fund this project
                  </Button>
                  <Button ghost href="/partner">
                    CSR partnership
                  </Button>
                </div>
              </div>
            </div>
            <div className="unknown">
              <h4 className="h-sm">
                What we don&apos;t know yet
              </h4>
              {p?.unknowns ? (
                <p className="body" style={{ marginTop: "6px", whiteSpace: "pre-line" }}>
                  {p.unknowns}
                </p>
              ) : (
                <p className="body ph" style={{ marginTop: "6px" }}>
                  One honest paragraph: what this intervention has not yet demonstrated, and what evidence would settle it.
                </p>
              )}
            </div>
          </Sheet>
        </div>
      </section>
    </>
  );
}
