import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { Led, Shot } from "@/components/ui/primitives";
import { SlotShot } from "@/components/ui/slot-shot";
import { getPage, getSlotImages, getTeam, getValues, type Locale } from "@/lib/content";
import { TextBlock } from "@/components/ui/text-block";
import { articleBlocks } from "@/lib/content/article";
import { hasPublishedContent, textLang } from "@/lib/i18n/content";

// Ported verbatim from the Approved Design, page #p-about.
// Published content replaces the mockup copy; the mockup copy stays wherever nothing is published.

export const generateMetadata = staticMetadata("/about");

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("AboutPage");
  const [page, values, team, slots] = await Promise.all([getPage("about", locale), getValues(locale), getTeam(locale), getSlotImages(locale)]);
  const lang = (text: string | null | undefined) => textLang(locale, text);
  const fellBack = Boolean(page?.fellBack) || values.some((v) => v.fellBack) || team.some((m) => m.fellBack);
  return (
    <>
      {/* The layout shows the notice while the whole locale is unpublished; this covers single records. */}
      {fellBack && hasPublishedContent(locale) && <FallbackNotice />}
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              {t("home")}
            </Link>
            {" "}
            / {t("crumb")}
          </div>
          <h1 className="h-xl" style={{ maxWidth: "18ch" }} lang={page?.title ? lang(page.title) : "en"}>
            {page?.title ?? "Most organisations are named after what they do."}
          </h1>
          {/* The Foundation has not confirmed the origin of the name, so its own story never carries this line. */}
          {!page?.body && (
            <p lang="en" className="lede" style={{ marginTop: "18px", maxWidth: "56ch" }}>
              This one is named after a person.
            </p>
          )}
        </div>
      </div>
      <section>
        <div className="wrap">
          <div className="two lean">
            <div className="artbody" style={{ maxWidth: "62ch" }} lang={page?.body ? lang(page.body) : "en"}>
              {page?.body ? (
                articleBlocks(page.body).map((b, i) =>
                  b.heading ? (
                    <h2 key={i} className="h-md" style={{ margin: "38px 0 12px" }}>
                      {b.text}
                    </h2>
                  ) : (
                    <TextBlock key={i} block={b} className="body" />
                  ),
                )
              ) : (
                <>
                <p className="ph">
                  Our story, roughly 300 words. Written once the origin of the name is confirmed. It should say what happened, who decided, and why, rather than describing values.
                  {/* cms: about.story */}
                </p>
              <p className="body">
                The theme is not complicated: opportunity received creates an obligation. When education, technology, healthcare or a professional break changes one person&apos;s life, that opportunity can be passed forward. That is the whole of it, and it does not need three paragraphs of framing.
              </p>
                </>
              )}
            </div>
            <SlotShot image={slots["about.image"]} className="tall" style={{ minHeight: "320px" }}>
              <p lang="en">
                Founding photograph — the team in the field, not in a boardroom.
                {/* cms: about.image */}
              </p>
            </SlotShot>
          </div>
        </div>
      </section>
      <section className="alt">
        <div className="wrap">
          <Led heading>{t("beliefs")}</Led>
          {/* Mockup: style="grid-template-columns:repeat(5,1fr)". Moved to `.four.five` so the
              mobile single-column rule applies (the inline style overflowed at 390px). */}
          <div className="four five" lang={values.length ? undefined : "en"}>
            {values.length ? (
              values.map((v) => (
                <div key={v.id}>
                  <h3 className="h-md" lang={lang(v.title)}>
                    {v.title}
                  </h3>
                  <p className="small" lang={lang(v.description)} style={{ marginTop: "8px" }}>
                    {v.description}
                  </p>
                </div>
              ))
            ) : (
            <>
            <div>
              <h3 className="h-md">
                Faith in people
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                Potential is distributed evenly. Opportunity is not.
              </p>
            </div>
            <div>
              <h3 className="h-md">
                Dignity before charity
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                We work with capable people who lack access, not with people who need saving.
              </p>
            </div>
            <div>
              <h3 className="h-md">
                Trust through accountability
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                We publish what we do, what it costs, and what it didn&apos;t achieve.
              </p>
            </div>
            <div>
              <h3 className="h-md">
                Gratitude into action
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                Opportunity received creates an obligation to pass it on.
              </p>
            </div>
            <div>
              <h3 className="h-md">
                Progress through partnership
              </h3>
              <p className="small" style={{ marginTop: "8px" }}>
                Nothing durable is built by one organisation alone.
              </p>
            </div>
            </>
            )}
          </div>
        </div>
      </section>
      <section>
        <div className="wrap">
          <Led heading>{t("team")}</Led>
          <div className="four" lang={team.length ? undefined : "en"}>
            {team.length ? (
              team.map((m) => (
                <div key={m.id}>
                  <SlotShot image={m.photo} style={{ minHeight: "150px" }}>
                    <p>
                      {t("portrait")}
                    </p>
                  </SlotShot>
                  <h3 className="h-sm" style={{ marginTop: "12px" }}>
                    {m.name}
                  </h3>
                  <p className="small" lang={lang(m.role)}>
                    {m.role}
                  </p>
                </div>
              ))
            ) : (
            <>
            <div>
              <Shot style={{ minHeight: "150px" }}>
                <p>
                  Portrait
                </p>
              </Shot>
              <h3 className="h-sm ph" style={{ marginTop: "12px" }}>
                Name
              </h3>
              <p className="small ph">
                Role
              </p>
            </div>
            <div>
              <Shot style={{ minHeight: "150px" }}>
                <p>
                  Portrait
                </p>
              </Shot>
              <h3 className="h-sm ph" style={{ marginTop: "12px" }}>
                Name
              </h3>
              <p className="small ph">
                Role
              </p>
            </div>
            <div>
              <Shot style={{ minHeight: "150px" }}>
                <p>
                  Portrait
                </p>
              </Shot>
              <h3 className="h-sm ph" style={{ marginTop: "12px" }}>
                Name
              </h3>
              <p className="small ph">
                Role
              </p>
            </div>
            <div>
              <Shot style={{ minHeight: "150px" }}>
                <p>
                  Portrait
                </p>
              </Shot>
              <h3 className="h-sm ph" style={{ marginTop: "12px" }}>
                Name
              </h3>
              <p className="small ph">
                Role
              </p>
            </div>
            </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
