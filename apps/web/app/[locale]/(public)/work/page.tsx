import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { Badge, Led, type BadgeVariant } from "@/components/ui/primitives";
import { SlotShot } from "@/components/ui/slot-shot";
import { getPillars, getSlotImages, type Locale } from "@/lib/content";

// Ported from the Approved Design, page #p-work. Pillars come from pillars_public;
// the mockup's copy below shows only while none is published.

export const generateMetadata = staticMetadata("/work");

type Status = "active" | "design" | "planned";
const STATUS: Record<Status, { variant: BadgeVariant; label: string }> = {
  active: { variant: "on", label: "Active" },
  design: { variant: "des", label: "In design" },
  planned: { variant: "pl", label: "Planned" },
};

// The mockup links every row to the one seeded pillar page.
const FALLBACK: { slug: string; title: string; spine: string | null; summary: string | null; measured: string | null; status: Status }[] = [
  {
    slug: "womens-economic-independence",
    title: "Women's economic independence",
    spine: "Skill → Income → Ownership → Independence",
    summary:
      "Skills, micro-enterprise support, financial literacy, self-help group enablement, and the credit and market links that turn a trade into an income. Our founding focus and the pillar the organisation is named for.",
    measured: "Measured by: women earning independent income, and by how much that income changed.",
    status: "active",
  },
  {
    slug: "womens-economic-independence",
    title: "Learning & digital access",
    spine: "Access → Learn → Capability → Opportunity",
    summary:
      "Digital and AI literacy, learning support, career guidance, and the classroom infrastructure that makes any of it possible. A course nobody can reach is not access.",
    measured: "Measured by: learners completing, and what completion opened up.",
    status: "active",
  },
  {
    slug: "womens-economic-independence",
    title: "Skills to livelihood",
    spine: "Train → Certify → Place → Progress",
    summary:
      "Vocational and technology skilling, employability, entrepreneurship support and direct linkage to employers who are actually hiring. We start from what local employers say they need, not from what is easy to teach.",
    measured: "Measured by: people placed or self-employed, and income change at six and twelve months.",
    status: "design",
  },
  {
    slug: "womens-economic-independence",
    title: "Health access",
    spine: "Awareness → Screening → Intervention → Referral → Follow-up",
    summary:
      "Preventive and women's health, screening, nutrition and the follow-up that most camps never do. A camp is an output. A completed referral is an outcome.",
    measured: "Measured by: referral pathways completed, not camps held.",
    status: "planned",
  },
];

export default async function WorkPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const [pillars, slots] = await Promise.all([getPillars(locale as Locale), getSlotImages(locale as Locale)]);
  const rows = pillars.length
    ? pillars.map((p) => ({
        slug: p.slug,
        title: p.title,
        spine: p.spine,
        summary: p.summary,
        measured: p.measures.length ? `Measured by: ${p.measures.join("; ")}.` : null,
        status: p.status,
      }))
    : FALLBACK;
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              Home
            </Link>
            {" "}
            / Our work
          </div>
          <h1 className="h-xl" style={{ maxWidth: "16ch" }}>
            Access, capability, independence.
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "60ch" }}>
            Four pillars and one route through all of them. Technology is not a fifth pillar; it is the layer underneath the other four, which is what lets us tell you what happened rather than what we intended.
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <div className="rowlist">
            {rows.map((p) => (
              <Link key={p.title} className="row" href={`/work/${p.slug}`}>
                <h3>
                  {p.title}
                  {p.spine && <div className="spine">{p.spine}</div>}
                </h3>
                <div>
                  <p>{p.summary}</p>
                  {p.measured && (
                    <p className="small" style={{ marginTop: "8px" }}>
                      {p.measured}
                    </p>
                  )}
                </div>
                <div>
                  <Badge variant={STATUS[p.status].variant}>{STATUS[p.status].label}</Badge>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="alt">
        <div className="wrap">
          <Led>The layer underneath</Led>
          <div className="two">
            <div>
              <p className="pull">
                We don&apos;t run programmes and then measure them. The measurement is how the programme runs.
              </p>
              <p className="body" style={{ marginTop: "20px" }}>
                Registration, attendance, assessment, referral and follow-up all happen in one system. A partner&apos;s quarterly report is not assembled from memory at the end of a quarter. It is the same data the field team used that morning.
              </p>
              <p className="body" style={{ marginTop: "14px" }}>
                This is also what makes honesty affordable. When measurement is a separate exercise done at the end, there is always a reason to round up. When it is the operating system, the number is whatever it is.
              </p>
            </div>
            <SlotShot image={slots["work.tech_image"]} className="wide">
              <p>
                Detail photograph — a register or tablet in use in the field. Hands, not faces.
                {/* cms: work.tech_image */}
              </p>
            </SlotShot>
          </div>
        </div>
      </section>
      <section>
        <div className="wrap">
          <Led>How we work</Led>
          <ol className="method">
            <li className="step">
              <div className="n">
                1
              </div>
              <h4>
                Listen
              </h4>
              <p>
                Time in the community before any design. What people say they need is rarely what a proposal assumes.
              </p>
            </li>
            <li className="step">
              <div className="n">
                2
              </div>
              <h4>
                Design
              </h4>
              <p>
                A costed intervention with objectives written down and locked before the first rupee is spent.
              </p>
            </li>
            <li className="step">
              <div className="n">
                3
              </div>
              <h4>
                Deliver
              </h4>
              <p>
                Implementation with named local partners who stay after we leave.
              </p>
            </li>
            <li className="step">
              <div className="n">
                4
              </div>
              <h4>
                Measure
              </h4>
              <p>
                Participation and outcomes tracked as the work happens.
              </p>
            </li>
            <li className="step">
              <div className="n">
                5
              </div>
              <h4>
                Improve
              </h4>
              <p>
                Evidence changes the next cohort. What doesn&apos;t work gets published too.
              </p>
            </li>
          </ol>
        </div>
      </section>
    </>
  );
}
