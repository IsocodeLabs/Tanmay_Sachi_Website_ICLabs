import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { LINK_TOKEN, listOf } from "@/lib/forms/newsletter";
import { unsubscribe } from "../newsletter/actions";
import { TokenPage } from "../newsletter/token-page";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string; done?: string; list?: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: "Unsubscribe" });
  // Never the private link in the address; "no-referrer" would hide our own site too, and a press before the scripts load would be refused.
  return { title: t("metaTitle"), robots: { index: false }, referrer: "strict-origin" };
}

export default async function UnsubscribePage({ params, searchParams }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Unsubscribe");
  const { token, done, ...rest } = await searchParams;
  const list = listOf(rest.list);
  const alerts = list === "alerts";
  if (done === "yes") return <TokenPage result title={t("doneTitle")}>{t(alerts ? "alertsDoneBody" : "doneBody")}</TokenPage>;
  if (done === "no" || !token || !LINK_TOKEN.test(token)) {
    return <TokenPage result={Boolean(done)} title={t("notFoundTitle")}>{t("notFoundBody")}</TokenPage>;
  }
  return (
    <TokenPage title={t(alerts ? "alertsTitle" : "title")} form={{ action: unsubscribe, locale, token, list, label: t("button") }}>
      {t(alerts ? "alertsBody" : "body")}
    </TokenPage>
  );
}
