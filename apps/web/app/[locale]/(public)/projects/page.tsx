import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { Badge, type BadgeVariant } from "@/components/ui/primitives";
import { getProjects, type Locale } from "@/lib/content";
import { formatPaise } from "@/lib/format/money";

// Ported from the Approved Design, page #p-projects. Rows come from
// projects_public; the mockup's placeholder rows show while none is published.

export const metadata: Metadata = { title: "Projects" };

const STATUS: Record<"upcoming" | "active" | "completed", { variant: BadgeVariant; label: string }> = {
  upcoming: { variant: "soon", label: "Upcoming" },
  active: { variant: "on", label: "Active" },
  completed: { variant: "shut", label: "Completed" },
};

export default async function ProjectsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const projects = await getProjects(locale as Locale);
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              Home
            </Link>
            {" "}
            / Projects
          </div>
          <h1 className="h-xl" style={{ maxWidth: "16ch" }}>
            Projects
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "58ch" }}>
            Every project is published with its budget, its objectives and its measurement definitions locked before it starts, and its results published whether or not they are good.
          </p>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          <ToggleGroup className="filters" label="Filter projects" items={["All", "Upcoming", "Active", "Completed", "Women's independence", "Learning", "Skills", "Health"]} />
          {projects.length ? (
            <div className="rowlist">
              {projects.map((p) => (
                <Link key={p.id} className="row" href={`/projects/${p.slug}`}>
                  <h3>
                    {p.title}
                    {p.location && <div className="spine">{p.location}</div>}
                  </h3>
                  <div>
                    <p>{p.summary}</p>
                    {p.status === "completed" ? (
                      p.outcomes || p.utilisation || p.shortfall_note ? (
                        [p.outcomes, p.utilisation, p.shortfall_note].filter(Boolean).map((text, i) => (
                          <p key={i} className="small">{text}</p>
                        ))
                      ) : (
                        <p className="small">
                          Completed projects publish outcomes against the objectives stated at the start, financial utilisation, and an honest note on what fell short.
                        </p>
                      )
                    ) : (
                      <>
                        <div className="bar" style={{ maxWidth: "280px" }}>
                          <i style={p.progress_percent == null ? undefined : { width: `${p.progress_percent}%` }} />
                        </div>
                        {/* content-gap: required is not on the list read */}
                        <p className="small">
                          {p.raised_paise != null ? formatPaise(p.raised_paise, locale as Locale) : <span className="ph">₹——</span>} raised of{" "}
                          <span className="ph">₹——</span> required
                        </p>
                      </>
                    )}
                  </div>
                  <div>
                    <Badge variant={STATUS[p.status].variant}>{STATUS[p.status].label}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
          <div className="rowlist">
            <Link className="row" href="/projects/featured">
              <h3 className="ph">
                Project name
                {/* cms: project.name */}
                <div className="spine ph">
                  District, state
                </div>
              </h3>
              <div>
                <p className="ph">
                  One-line impact statement. What this project is for, in a sentence a donor can repeat.
                </p>
                <div className="bar" style={{ maxWidth: "280px" }}>
                  <i />
                </div>
                <p className="small ph">
                  ₹—— raised of ₹—— required
                </p>
              </div>
              <div>
                <Badge variant="on">
                  Active
                </Badge>
              </div>
            </Link>
            {" "}
            <Link className="row" href="/projects/featured">
              <h3 className="ph">
                Project name
                <div className="spine ph">
                  District, state
                </div>
              </h3>
              <div>
                <p className="ph">
                  One-line impact statement.
                </p>
                <div className="bar" style={{ maxWidth: "280px" }}>
                  <i style={{ width: "12%" }} />
                </div>
                <p className="small ph">
                  ₹—— raised of ₹—— required
                </p>
              </div>
              <div>
                <Badge variant="soon">
                  Upcoming
                </Badge>
              </div>
            </Link>
            {" "}
            <Link className="row" href="/projects/featured">
              <h3 className="ph">
                Project name
                <div className="spine ph">
                  District, state
                </div>
              </h3>
              <div>
                <p className="ph">
                  One-line impact statement.
                </p>
                <p className="small">
                  Completed projects publish outcomes against the objectives stated at the start, financial utilisation, and an honest note on what fell short.
                </p>
              </div>
              <div>
                <Badge variant="shut">
                  Completed
                </Badge>
              </div>
            </Link>
          </div>
          )}
        </div>
      </section>
    </>
  );
}
