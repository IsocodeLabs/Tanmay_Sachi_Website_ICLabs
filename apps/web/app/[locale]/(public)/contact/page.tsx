import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { ContactForm } from "@/components/contact/contact-form";
import { getOrganisation, type Locale } from "@/lib/content";

// Ported verbatim from the Approved Design, page #p-contact.
// The enquiry form writes to the leads table (TDD §10.2). Direct contacts come from the
// organisation record; the mockup's placeholders stay until it is filled.

export const generateMetadata = staticMetadata("/contact");

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const [org, t] = await Promise.all([getOrganisation(locale), getTranslations({ locale, namespace: "Contact" })]);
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
            {t("title")}
          </h1>
          <p className="lede" style={{ marginTop: "16px", maxWidth: "52ch" }}>
            {t("lede")}
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <div className="two lean">
            <div style={{ maxWidth: "560px" }}>
              <ContactForm />
              <p className="small" style={{ marginTop: "10px" }}>
                {t("replyTime")}
              </p>
            </div>
            <aside>
              <div style={{ border: "1px solid var(--rule)", padding: "22px" }}>
                <h4 className="h-sm">
                  {t("directContacts")}
                </h4>
                <dl className="small" style={{ marginTop: "12px" }}>
                  {org?.contacts.length ? (
                    org.contacts.map((c, i) => (
                      <div key={i} style={{ marginBottom: "12px" }}>
                        <dt style={{ color: "var(--ink50)" }}>{c.role}</dt>
                        {(c.name || c.designation) && <dd>{[c.name, c.designation].filter(Boolean).join(" · ")}</dd>}
                        {c.email && <dd><a href={`mailto:${c.email}`}>{c.email}</a></dd>}
                        {c.phone && <dd><a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}>{c.phone}</a></dd>}
                      </div>
                    ))
                  ) : (
                    <>
                      <dt lang="en" style={{ color: "var(--ink50)" }}>
                        Partnerships
                      </dt>
                      <dd className="ph" lang="en">
                        Named person · designation · direct line
                      </dd>
                      <dt lang="en" style={{ color: "var(--ink50)", marginTop: "12px" }}>
                        Programmes
                      </dt>
                      <dd className="ph" lang="en">
                        Named person · designation
                      </dd>
                      <dt lang="en" style={{ color: "var(--ink50)", marginTop: "12px" }}>
                        Grievance redressal
                      </dt>
                      <dd className="ph" lang="en">
                        Named person · email · 90-day response
                      </dd>
                    </>
                  )}
                  <dt style={{ color: "var(--ink50)", marginTop: "12px" }}>
                    {t("registeredOffice")}
                  </dt>
                  <dd className={org?.registered_address ? undefined : "ph"} lang={org?.registered_address ? undefined : "en"}>
                    {org?.registered_address || "Address"}
                  </dd>
                </dl>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
