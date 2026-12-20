import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { type GivingTier } from "@/components/give/amount-picker";
import { GiveForm } from "@/components/give/give-form";
import { TextLink } from "@/components/ui/primitives";
import { getCredentials, getGivingTiers, getProjectBySlug, type Locale } from "@/lib/content";
import type { Credential } from "@/lib/content/queries";
import { formatPaise } from "@/lib/format/money";

// Ported verbatim from the Approved Design, page #p-give.
// Pass 1 (BUILD_GUIDE §0): static copy from the mockup; data comes in pass 2.
// The amount tiers come from giving_tiers_public; the picker's mockup tiers show while none is published.
// With ?project=<slug> ("Fund this project") the gift is for that project, and only its own tiers show.

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

export const generateMetadata = staticMetadata("/give");

export default async function GivePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ project?: string | string[] }> }) {
  const [{ locale }, { project: slug }] = await Promise.all([params, searchParams]);
  const [allTiers, creds, project] = await Promise.all([
    getGivingTiers(locale as Locale),
    getCredentials(locale as Locale),
    // The same cached record the project's page shows. One that is not published (any more) leaves the general form.
    typeof slug === "string" ? getProjectBySlug(slug, locale as Locale) : null,
  ]);
  const rows = project?.giving_tiers ?? allTiers;
  // Only a granted credential shows its number (commitment 5); otherwise its public note, such as "In process".
  const held = (c: Credential) => (c.is_granted ? c.value ?? "Granted" : c.public_note);
  const tiers: GivingTier[] = [];
  for (const g of rows) {
    const label = formatPaise(g.amount_paise, locale as Locale);
    // The picker keys buttons by amount, so the first tier at an amount wins.
    if (g.label && !tiers.some((t) => t.label === label)) {
      tiers.push({ label, funds: `${g.units} × ${g.label}${g.is_adjusted ? " (adjusted)" : ""}` });
    }
  }
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              Home
            </Link>
            {" "}
            / Give
          </div>
          <h1 className="h-xl" style={{ maxWidth: "15ch" }}>
            Give with purpose.
          </h1>
          <p className="lede" style={{ marginTop: "16px", maxWidth: "54ch" }}>
            Every amount below traces to a line in a real project budget. Choose one and we will tell you exactly what it buys.
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <div className="two lean give">
            <GiveForm key={project?.slug} tiers={tiers} project={project ? { slug: project.slug, title: project.title } : undefined} />
            <aside className="rail">
              <h2 className="h-sm">
                Who you are giving to
              </h2>
              <dl>
                <dt>
                  Registered name
                </dt>
                <dd>
                  Tanmaysaachi Mahila Empower Foundation
                </dd>
                <dt>
                  Legal form
                </dt>
                <dd>
                  Section 8 non-profit
                </dd>
                <dt>
                  CIN
                </dt>
                <dd className={held(creds.cin) ? undefined : "ph"}>
                  {held(creds.cin) || "——"}
                </dd>
                <dt>
                  PAN
                </dt>
                <dd className={held(creds.pan) ? undefined : "ph"}>
                  {held(creds.pan) || "——"}
                </dd>
              </dl>
              <p className="railnote">
                <strong>
                  80G status.
                </strong>
                {" "}
                {held(creds["80g"]) || "Not held"}.{!creds["80g"].is_granted && " We cannot issue a tax certificate for your donation."}
              </p>
              <p className="railnote">
                <strong>
                  FCRA.
                </strong>
                {" "}
                Not registered. We cannot accept donations from foreign sources.
              </p>
              {creds["80g"].is_granted && (
                <p className="railnote">
                  <strong>
                    Tax deduction.
                  </strong>
                  {" "}
                  The deduction for donations is available only under the old tax regime. If you are on the new regime, your donation still funds the work but will not reduce your tax.
                </p>
              )}
              <p className="railnote">
                <TextLink href="/refund-policy">
                  Refund and cancellation policy
                </TextLink>
                {" "}
                ·
                {" "}
                <TextLink href="/privacy">
                  Privacy notice
                </TextLink>
              </p>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
