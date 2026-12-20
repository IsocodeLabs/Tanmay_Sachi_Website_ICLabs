import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { FallbackNotice } from "@/components/shell/fallback-notice";
import { Led, Shot } from "@/components/ui/primitives";
import { getCredentials, getDocuments, getOrganisation, getTeam, getUnproven, type Locale } from "@/lib/content";
import type { Credential } from "@/lib/content/queries";
import { formatDate } from "@/lib/format/date";
import { hasPublishedContent } from "@/lib/i18n/content";
import { supabaseConfig } from "@/lib/supabase/public";

// Ported verbatim from the Approved Design, page #p-accountability.
// Published content replaces the mockup copy; the mockup copy stays wherever nothing is published.

export const generateMetadata = staticMetadata("/accountability");

const rowStyle = { padding: "11px 0", borderBottom: "1px solid var(--rule)" };
const pdfUrl = (path: string) => `${supabaseConfig()?.url}/storage/v1/object/public/documents-public/${path}`;

export default async function AccountabilityPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("AccountabilityPage");
  const [org, creds, team, documents, unproven] = await Promise.all([
    getOrganisation(locale),
    getCredentials(locale),
    getTeam(locale),
    getDocuments(locale),
    getUnproven(locale),
  ]);
  // A granted credential shows its number and date; one not held shows its note, or a dash (commitment 5).
  const held = (c: Credential) => {
    if (!c.is_granted) return c.public_note;
    const value = c.value ?? t("granted");
    return c.granted_at ? t("grantedOn", { value, date: formatDate(c.granted_at, locale) }) : value;
  };
  const cell = (text: string | null | undefined, fallback = "——") => <td className={text ? undefined : "ph"} lang={text ? undefined : "en"}>{text || fallback}</td>;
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
              {t("home")}
            </Link>
            {" "}
            / {t("crumb")}
          </div>
          <h1 className="h-xl" style={{ maxWidth: "17ch" }}>
            {t("title")}
          </h1>
          <p className="lede" style={{ marginTop: "18px", maxWidth: "58ch" }}>
            {t("lede")}
          </p>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          <Led>{t("legal")}</Led>
          <table className="ledger">
            <thead>
              <tr>
                <th>
                  {t("credential")}
                </th>
                <th>
                  {t("status")}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  {t("registeredName")}
                </td>
                {cell(org?.legal_name, "Tanmaysaachi Mahila Empower Foundation")}
              </tr>
              <tr>
                <td>
                  {t("legalForm")}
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
                  {t("registeredOffice")}
                </td>
                {cell(org?.registered_address)}
              </tr>
              <tr>
                <td>
                  {t("darpanId")}
                </td>
                {cell(held(creds.ngo_darpan))}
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
                  {held(creds.fcra) || t("fcraNone")}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="small" style={{ marginTop: "14px" }}>
            {t("credentialNote")}
          </p>
        </div>
      </section>
      <section className="alt">
        <div className="wrap">
          <Led>{t("governance")}</Led>
          <div className="two lean" style={{ alignItems: "end", marginBottom: "24px" }}>
            <h2 className="h-lg" style={{ maxWidth: "20ch" }}>
              {t("governanceTitle")}
            </h2>
            <p className="lede">
              {t("governanceLede")}
            </p>
          </div>
          <div className="four" lang={team.length ? undefined : "en"}>
            {team.length ? (
              team.map((m) => (
                <div key={m.id}>
                  {/* content-gap: photo URL needs a variant width that team_members_public does not expose */}
                  <Shot style={{ minHeight: "150px" }}>
                    <p>
                      {t("boardPortrait")}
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
                      {t("declaredInterests", { interests: m.declared_interests })}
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
              <Led>{t("financial")}</Led>
              <ul lang={financial.length ? undefined : "en"}>
                {financial.length ? (
                  financial.map((d) => (
                    <li key={d.id} className="small" style={rowStyle}>
                      <a href={pdfUrl(d.file_path)}>{d.title}</a>
                      {d.period ? ` · ${d.period}` : ""} (PDF)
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
              <Led>{t("policies")}</Led>
              <ul lang={policies.length ? undefined : "en"}>
                {policies.length ? (
                  policies.map((d) => (
                    <li key={d.id} className="small" style={rowStyle}>
                      <a href={pdfUrl(d.file_path)}>{d.title}</a> (PDF)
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
            <Led>{t("unproven")}</Led>
            <h2 className="h-lg">
              {t("unprovenTitle")}
            </h2>
            <p className="body" style={{ marginTop: "18px" }}>
              {t("unprovenBody")}
            </p>
            <ul style={{ marginTop: "20px" }} lang={unproven.length ? undefined : "en"}>
              {unproven.length ? (
                unproven.map((u) => (
                  <li key={u.id} className="small" style={{ padding: "12px 0", borderBottom: "1px solid var(--rule)" }}>
                    {[u.claim, u.why, u.expected_by && t("expectedBy", { date: formatDate(u.expected_by, locale) })].filter(Boolean).join(" · ")}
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
