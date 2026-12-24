import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { Badge, Led, type BadgeVariant } from "@/components/ui/primitives";
import { SlotShot } from "@/components/ui/slot-shot";
import { getPillars, getSlotImages, type Locale } from "@/lib/content";
import { textLang } from "@/lib/i18n/content";

// Ported from the Approved Design, page #p-work. Pillars come from pillars_public;
// the mockup's copy below shows only while none is published.

export const generateMetadata = staticMetadata("/work", "WorkPage");

type Status = "active" | "design" | "planned";
const STATUS: Record<Status, BadgeVariant> = {
  active: "on",
  design: "des",
  planned: "pl",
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
  const locale = (await params).locale as Locale;
  const [pillars, slots, t] = await Promise.all([getPillars(locale), getSlotImages(locale), getTranslations({ locale, namespace: "WorkPage" })]);
  const rows = pillars.length
    ? pillars.map((p) => ({
        slug: p.slug,
        title: p.title,
        spine: p.spine,
        summary: p.summary,
        measured: p.measures.length ? t("measuredBy", { list: p.measures.join("; ") }) : null,
        status: p.status,
      }))
    : FALLBACK;
  const lang = (text: string | null | undefined) => textLang(locale, text);
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              {t("home")}
            </Link>
            {" "}
            / {t("crumb")}
          </div>
          <h1 className="h-xl" style={{ maxWidth: "16ch" }}>
            {t("heading")}
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "60ch" }}>
            {t("lede")}
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <div className="rowlist">
            {rows.map((p) => (
              <Link key={p.title} className="row" href={`/work/${p.slug}`}>
                <h2 lang={lang(p.title)}>
                  {p.title}
                  {p.spine && <div className="spine" lang={lang(p.spine)}>{p.spine}</div>}
                </h2>
                <div>
                  <p lang={lang(p.summary)}>{p.summary}</p>
                  {p.measured && (
                    <p className="small" lang={lang(p.measured)} style={{ marginTop: "8px" }}>
                      {p.measured}
                    </p>
                  )}
                </div>
                <div>
                  <Badge variant={STATUS[p.status]}>{t(`status.${p.status}`)}</Badge>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="alt">
        <div className="wrap">
          <Led heading>{t("layerTitle")}</Led>
          <div className="two">
            <div>
              <p className="pull">
                {t("layerPull")}
              </p>
              <p className="body" style={{ marginTop: "20px" }}>
                {t("layer1")}
              </p>
              <p className="body" style={{ marginTop: "14px" }}>
                {t("layer2")}
              </p>
            </div>
            <SlotShot image={slots["work.tech_image"]} className="wide">
              <p lang="en">
                Detail photograph — a register or tablet in use in the field. Hands, not faces.
                {/* cms: work.tech_image */}
              </p>
            </SlotShot>
          </div>
        </div>
      </section>
      <section>
        <div className="wrap">
          <Led heading>{t("howTitle")}</Led>
          <ol className="method">
            <li className="step">
              <div className="n">
                1
              </div>
              <h3>
                {t("step1")}
              </h3>
              <p>
                {t("step1Text")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                2
              </div>
              <h3>
                {t("step2")}
              </h3>
              <p>
                {t("step2Text")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                3
              </div>
              <h3>
                {t("step3")}
              </h3>
              <p>
                {t("step3Text")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                4
              </div>
              <h3>
                {t("step4")}
              </h3>
              <p>
                {t("step4Text")}
              </p>
            </li>
            <li className="step">
              <div className="n">
                5
              </div>
              <h3>
                {t("step5")}
              </h3>
              <p>
                {t("step5Text")}
              </p>
            </li>
          </ol>
        </div>
      </section>
    </>
  );
}
