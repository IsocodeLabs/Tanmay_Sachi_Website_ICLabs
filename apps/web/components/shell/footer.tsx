import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCredentials, getOrganisation, type CredentialKey, type Locale } from "@/lib/content";
import { textLang } from "@/lib/i18n/content";
import { AnalyticsSettings } from "./analytics-consent";

// Footer, verbatim from the Approved Design. The legal block reads the
// organisation and credentials records and shows a dash for a number not recorded:
// values are never invented (BUILD_GUIDE §7). Policy links go to the
// legal pages (components/legal/legal-page.tsx), editable as site pages.
export async function Footer() {
  const locale = (await getLocale()) as Locale;
  const [t, org, creds] = await Promise.all([getTranslations("Shell.footer"), getOrganisation(locale), getCredentials(locale)]);
  const held = (label: string, key: CredentialKey) => {
    const c = creds[key];
    const text = c.is_granted ? c.value ?? t("granted") : c.public_note;
    return <span className={text ? undefined : "ph"}>{label} <span lang={textLang(locale, text)}>{text || "——"}</span></span>;
  };
  return (
    <footer>
      <div className="wrap">
        <div className="f-top">
          <div className="legal">
            <b>Tanmaysaachi Mahila Empower Foundation</b>{" "}
            {(!org || org.registered_address) && (
              <>
                <span className={org?.registered_address ? undefined : "ph"} lang={org?.registered_address ? textLang(locale, org.registered_address) : "en"}>{org?.registered_address || "Registered office address"}</span>
                <br />
              </>
            )}
            {held("CIN", "cin")} · {held("PAN", "pan")}
            <br />
            {held("NGO Darpan", "ngo_darpan")}
            <br />
            {held(t("section8"), "section8")}
            <br />
            {held("12AB", "12ab")} · {held("80G", "80g")} · {held("CSR-1", "csr1")}
            <br /> {creds.fcra.is_granted ? held("FCRA", "fcra") : t("fcra")}
          </div>
          <div>
            <h2>{t("ourWork")}</h2>
            <ul>
              <li>
                <Link href="/work">{t("allPillars")}</Link>
              </li>
              <li>
                <Link href="/work/womens-economic-independence">{t("womensIndependence")}</Link>
              </li>
              <li>
                <Link href="/projects">{t("projects")}</Link>
              </li>
              <li>
                <Link href="/work">{t("howWeWork")}</Link>
              </li>
              <li><Link href="/newsletter">{t("newsletter")}</Link></li>
            </ul>
          </div>
          <div>
            <h2>{t("findHelp")}</h2>
            <ul>
              <li>
                <Link href="/schemes">{t("schemes")}</Link>
              </li>
              <li>
                <Link href="/knowledge">{t("knowledge")}</Link>
              </li>
              <li>
                <Link href="/ask">{t("ask")}</Link>
              </li>
              <li>
                <Link href="/attributions">{t("attributions")}</Link>
              </li>
              <li>
                <Link href="/callback">{t("callback")}</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2>{t("accountability")}</h2>
            <ul>
              <li>
                <Link href="/accountability">{t("registrations")}</Link>
              </li>
              <li>
                <Link href="/accountability">{t("governance")}</Link>
              </li>
              <li>
                <Link href="/accountability">{t("financials")}</Link>
              </li>
              <li>
                <Link href="/accountability">{t("unproven")}</Link>
              </li>
              <li>
                <Link href="/grievance">{t("grievance")}</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="f-bot">
          <span>{t("copyright")}</span>{" "}
          <span>
            <Link href="/privacy">{t("privacy")}</Link> &nbsp; <Link href="/donation-policy">{t("donationPolicy")}</Link> &nbsp;{" "}
            <Link href="/refund-policy">{t("refund")}</Link> &nbsp; <Link href="/terms">{t("terms")}</Link> &nbsp;{" "}
            <Link href="/accessibility">{t("accessibility")}</Link> &nbsp; <AnalyticsSettings />
          </span>
        </div>
      </div>
    </footer>
  );
}
