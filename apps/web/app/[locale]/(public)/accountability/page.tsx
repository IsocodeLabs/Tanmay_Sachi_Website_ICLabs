import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { Led, Shot } from "@/components/ui/primitives";
import { getCredentials, getDocuments, getOrganisation, getTeam, getUnproven, type Locale } from "@/lib/content";
import type { Credential } from "@/lib/content/queries";
import { formatDate } from "@/lib/format/date";
import { hasPublishedContent } from "@/lib/i18n/content";

// Ported verbatim from the Approved Design, page #p-accountability.
// Published content replaces the mockup copy; the mockup copy stays wherever nothing is published.

export const metadata: Metadata = { title: "Accountability" };

const rowStyle = { padding: "11px 0", borderBottom: "1px solid var(--rule)" };

export default async function AccountabilityPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const [org, creds, team, documents, unproven] = await Promise.all([
    getOrganisation(locale),
    getCredentials(locale),
    getTeam(locale),
    getDocuments(locale),
    getUnproven(locale),
  ]);
  // A granted credential shows its number and date; one not held shows its note, or a dash (commitment 5).
  const held = (c: Credential) =>
    c.is_granted ? `${c.value ?? "Granted"}${c.granted_at ? ` · granted ${formatDate(c.granted_at, locale)}` : ""}` : c.public_note;
  const cell = (text: string | null | undefined, fallback = "——") => <td className={text ? undefined : "ph"}>{text || fallback}</td>;
  const financial = documents.filter((d) => d.title && d.kind !== "policy" && d.kind !== "registration");
  const policies = documents.filter((d) => d.title && d.kind === "policy");
  const fellBack =
    Boolean(org?.fellBack) ||
    Object.values(creds).some((c) => c.fellBack) ||
    [...team, ...documents, ...unproven].some((r) => r.fellBack);
  return (
    <>
      {/* The layout shows the notice while the whole locale is unpublished; this covers single records. */}
      {fellBack && hasPublishedContent(locale) && <FallbackNotice />}
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">
              Home
            </Link>
            {" "}
            / Accountability
          </div>
          <h1 className="h-xl" style={{ maxWidth: "17ch" }}>
            Trust deserves transparency.
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "58ch" }}>
            Everything a funder, a journalist or a sceptical donor would want to check, on one page, including the things we do not have.
          </p>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          <Led>Legal identity and registrations</Led>
          <table className="ledger">
            <thead>
              <tr>
                <th>
                  Credential
                </th>
                <th>
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  Registered name
                </td>
                {cell(org?.legal_name, "Tanmaysaachi Mahila Empower Foundation")}
              </tr>
              <tr>
                <td>
                  Legal form
                </td>
                {cell(org?.legal_form, "Section 8 company")}
              </tr>
              <tr>
                <td>
                  CIN
                </td>
                {cell(held(creds.cin))}
              </tr>
              <tr>
                <td>
                  PAN
                </td>
                {cell(held(creds.pan))}
              </tr>
              <tr>
                <td>
                  Registered office
                </td>
                {cell(org?.registered_address)}
              </tr>
              <tr>
                <td>
                  NGO Darpan ID
                </td>
                {/* content-gap: NGO Darpan ID is neither a credential key nor on organisation_record */}
                <td className="ph">
                  ——
                </td>
              </tr>
              <tr>
                <td>
                  12AB
                </td>
                {cell(held(creds["12ab"]))}
              </tr>
              <tr>
                <td>
                  80G
                </td>
                {cell(held(creds["80g"]))}
              </tr>
              <tr>
                <td>
                  CSR-1
                </td>
                {cell(held(creds.csr1))}
              </tr>
              <tr>
                <td>
                  FCRA
                </td>
                <td>
                  {held(creds.fcra) || "Not registered. We do not accept foreign contributions."}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="small" style={{ marginTop: "14px" }}>
            A credential appears here only when the certificate is in hand and the number is on file. Anything showing a dash is not held, or not yet granted. We do not write &quot;coming soon&quot;.
          </p>
        </div>
      </section>
      <section className="alt">
        <div className="wrap">
          <Led>Governance</Led>
          <div className="two lean" style={{ alignItems: "end", marginBottom: "24px" }}>
            <h2 className="h-lg" style={{ maxWidth: "20ch" }}>
              Named people, with declared interests.
            </h2>
            <p className="lede">
              If a person cannot be named, they are not on this site. No stock portraits, no &quot;our team of dedicated professionals&quot;.
            </p>
          </div>
          <div className="four">
            {team.length ? (
              team.map((m) => (
                <div key={m.id}>
                  {/* content-gap: photo URL needs a variant width that team_members_public does not expose */}
                  <Shot style={{ minHeight: "150px" }}>
                    <p>
                      Board portrait
                    </p>
                  </Shot>
                  <h4 className="h-sm" style={{ marginTop: "12px" }}>
                    {m.name}
                  </h4>
                  <p className="small">
                    {[m.role, m.credential_line].filter(Boolean).join(" · ")}
                  </p>
                  {m.declared_interests && (
                    <p className="small" style={{ marginTop: "6px" }}>
                      Declared interests: {m.declared_interests}
                    </p>
                  )}
                </div>
              ))
            ) : (
              [0, 1, 2, 3].map((i) => (
                <div key={i}>
                  <Shot style={{ minHeight: "150px" }}>
                    <p>
                      Board portrait
                      {/* cms: person.photo */}
                    </p>
                  </Shot>
                  <h4 className="h-sm ph" style={{ marginTop: "12px" }}>
                    Name
                  </h4>
                  <p className="small ph">
                    Designation · one-line credential
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
      <section>
        <div className="wrap">
          <div className="two">
            <div>
              <Led>Financial reports</Led>
              {/* content-gap: document file URL (no public route for document files yet); utilisation and tax filings share kind "other" */}
              <ul>
                {financial.length ? (
                  financial.map((d) => (
                    <li key={d.id} className="small" style={rowStyle}>
                      {d.title}
                      {d.period ? ` · ${d.period}` : ""}
                    </li>
                  ))
                ) : (
                  <>
                    <li className="small ph" style={rowStyle}>
                      Annual report — awaiting upload
                      {/* cms: report[annual] */}
                    </li>
                    <li className="small ph" style={rowStyle}>
                      Audited financial statements — awaiting upload
                    </li>
                    <li className="small ph" style={rowStyle}>
                      Project utilisation statements — awaiting upload
                    </li>
                    <li className="small ph" style={rowStyle}>
                      Income tax filings — awaiting upload
                    </li>
                  </>
                )}
              </ul>
            </div>
            <div>
              <Led>Policies</Led>
              <ul>
                {policies.length ? (
                  policies.map((d) => (
                    <li key={d.id} className="small" style={rowStyle}>
                      {d.title}
                    </li>
                  ))
                ) : (
                  <>
                    <li className="small ph" style={rowStyle}>
                      Child safeguarding policy
                    </li>
                    <li className="small ph" style={rowStyle}>
                      POSH policy
                    </li>
                    <li className="small ph" style={rowStyle}>
                      Finance and procurement policy
                    </li>
                    <li className="small ph" style={rowStyle}>
                      Conflict of interest policy
                    </li>
                    <li className="small ph" style={rowStyle}>
                      Whistleblower policy
                    </li>
                    <li className="small ph" style={rowStyle}>
                      Privacy notice and grievance redressal
                    </li>
                  </>
                )}
              </ul>
            </div>
          </div>
        </div>
      </section>
      <section className="alt">
        <div className="wrap">
          <div style={{ maxWidth: "66ch" }}>
            <Led>What we haven&apos;t proven</Led>
            <h2 className="h-lg">
              The page nobody else publishes.
            </h2>
            <p className="body" style={{ marginTop: "18px" }}>
              Claims we cannot yet support with evidence, and what would settle each one. This page is reviewed every quarter and items move off it only when the evidence exists, never because they became inconvenient.
            </p>
            <ul style={{ marginTop: "20px" }}>
              {unproven.length ? (
                // content-gap: "when we expect to have it" has no column in unproven_claims_public
                unproven.map((u) => (
                  <li key={u.id} className="small" style={{ padding: "12px 0", borderBottom: "1px solid var(--rule)" }}>
                    {[u.claim, u.why].filter(Boolean).join(" · ")}
                  </li>
                ))
              ) : (
                [0, 1, 2].map((i) => (
                  <li key={i} className="small ph" style={{ padding: "12px 0", borderBottom: "1px solid var(--rule)" }}>
                    Claim · what evidence would settle it · when we expect to have it
                    {/* cms: unproven[] */}
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
