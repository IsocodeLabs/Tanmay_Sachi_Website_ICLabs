import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { ContactForm } from "@/components/contact/contact-form";
import { getOrganisation, type Locale } from "@/lib/content";

// Ported verbatim from the Approved Design, page #p-contact.
// The enquiry form writes to the leads table (TDD §10.2). Direct contacts come from the
// organisation record; the mockup's placeholders stay until it is filled.

export const generateMetadata = staticMetadata("/contact");

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const org = await getOrganisation((await params).locale as Locale);
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              Home
            </Link>
            {" "}
            / Contact
          </div>
          <h1 className="h-xl" style={{ maxWidth: "16ch" }}>
            Tell us what you need.
          </h1>
          <p className="lede" style={{ marginTop: "16px", maxWidth: "52ch" }}>
            Different enquiries go to different people. Choosing correctly gets you a faster and better answer.
          </p>
        </div>
      </div>
      <section>
        <div className="wrap">
          <div className="two lean">
            <div style={{ maxWidth: "560px" }}>
              <ContactForm />
              <p className="small" style={{ marginTop: "10px" }}>
                We reply to every enquiry within five working days.
              </p>
            </div>
            <aside>
              <div style={{ border: "1px solid var(--rule)", padding: "22px" }}>
                <h4 className="h-sm">
                  Direct contacts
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
                      <dt style={{ color: "var(--ink50)" }}>
                        Partnerships
                      </dt>
                      <dd className="ph">
                        Named person · designation · direct line
                      </dd>
                      <dt style={{ color: "var(--ink50)", marginTop: "12px" }}>
                        Programmes
                      </dt>
                      <dd className="ph">
                        Named person · designation
                      </dd>
                      <dt style={{ color: "var(--ink50)", marginTop: "12px" }}>
                        Grievance redressal
                      </dt>
                      <dd className="ph">
                        Named person · email · 90-day response
                      </dd>
                    </>
                  )}
                  <dt style={{ color: "var(--ink50)", marginTop: "12px" }}>
                    Registered office
                  </dt>
                  <dd className={org?.registered_address ? undefined : "ph"}>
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
