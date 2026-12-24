import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { AlertChoices } from "@/components/alerts/alert-choices";
import { SegmentSelect } from "@/components/newsletter/segment-select";
import { Button } from "@/components/ui/primitives";
import { Result } from "@/components/ui/result";
import { getAlertCategories } from "@/lib/content";
import { parsePreferences } from "@/lib/forms/alerts";
import { hashToken, LINK_TOKEN, type List } from "@/lib/forms/newsletter";
import { publicDb } from "@/lib/supabase/public";
import { savePreferences, unsubscribe } from "../newsletter/actions";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

/*
 * What one address receives, reached by the unguessable link in our mail (no
 * login). The address itself is never shown, and a wrong link reads the same as
 * an address that receives nothing. Changes happen on a button press only.
 */

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string; saved?: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: "Preferences" });
  // Never the private link in the address; "no-referrer" would hide our own site too, and a press before the scripts load would be refused.
  return { title: t("metaTitle"), robots: { index: false }, referrer: "strict-origin" };
}

const box = { borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "28px" } as const;

export default async function PreferencesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { token, saved } = await searchParams;
  const t = await getTranslations("Preferences");
  const channel = await getTranslations("Alerts.channels");
  const db = publicDb();
  const valid = token && LINK_TOKEN.test(token) ? token : null;
  const [{ data, error }, categories] = db && valid
    ? await Promise.all([db.rpc("subscription_preferences", { p_token_hash: hashToken(valid) }), getAlertCategories().catch(() => [])])
    : [{ data: null, error: null }, []];
  if (error) console.error("preferences read failed", error.code);
  const prefs = parsePreferences(data);

  const who = (list: List) => (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="token" value={valid ?? ""} />
      <input type="hidden" name="list" value={list} />
    </>
  );
  const stop = (list: List, label: string) => (
    <form action={unsubscribe} style={{ marginTop: "12px" }}>
      {who(list)}
      <Button type="submit" ghost>{label}</Button>
    </form>
  );

  return (
    <section>
      <div className="wrap" style={{ maxWidth: "640px" }}>
        <h1 className="h-xl">{t("title")}</h1>
        <p className="lede" style={{ marginTop: "16px" }}>{t("intro")}</p>
        <p style={{ marginTop: "12px" }}>{t("records")}</p>
        {saved && <Result role={saved === "yes" ? "status" : "alert"} style={{ marginTop: "16px" }}>{t(saved === "yes" ? "saved" : "notSaved")}</Result>}
        {!prefs && <p style={{ marginTop: "16px" }}>{t(!valid ? "noToken" : error || !db ? "unavailable" : "none")}</p>}
        {prefs?.newsletter && (
          <div style={box}>
            <h2 className="h-sm" style={{ marginBottom: "12px" }}>{t("newsletter")}</h2>
            <form action={savePreferences}>
              {who("newsletter")}
              <SegmentSelect id="p-segment" label={t("segment")} value={prefs.newsletter.segment} />
              <Button type="submit">{t("save")}</Button>
            </form>
            {stop("newsletter", t("stopNewsletter"))}
          </div>
        )}
        {prefs?.alerts.map((a) => (
          <div key={a.channel} style={box}>
            <h2 className="h-sm">{t("alerts", { channel: channel(a.channel) })}</h2>
            <p className="small" style={{ margin: "4px 0 12px" }}>{t("alertsHint")}</p>
            <form action={savePreferences}>
              {who("alerts")}
              <input type="hidden" name="channel" value={a.channel} />
              {/* A category chosen earlier stays on the list even when no scheme has it now. */}
              <AlertChoices categories={[...new Set([...categories, ...a.categories])].sort()} chosen={a} />
              <Button type="submit">{t("save")}</Button>
            </form>
          </div>
        ))}
        {prefs && prefs.alerts.length > 0 && stop("alerts", t("stopAlerts"))}
      </div>
    </section>
  );
}
