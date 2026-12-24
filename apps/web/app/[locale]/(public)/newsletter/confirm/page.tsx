import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { LINK_TOKEN, listOf } from "@/lib/forms/newsletter";
import { confirmSubscription } from "../actions";
import { TokenPage } from "../token-page";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string; done?: string; list?: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: "Newsletter" });
  // Never the private link in the address; "no-referrer" would hide our own site too, and a press before the scripts load would be refused.
  return { title: t("confirm.title"), robots: { index: false }, referrer: "strict-origin" };
}

export default async function ConfirmPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Newsletter.confirm");
  const { token, done, ...rest } = await searchParams;
  const list = listOf(rest.list);
  if (done === "yes" && list === "alerts") return <TokenPage result title={t("alertsDoneTitle")}>{t("alertsDoneBody")}</TokenPage>;
  if (done === "yes") return <TokenPage result title={t("doneTitle")}>{t("doneBody")}</TokenPage>;
  if (done === "no" || !token || !LINK_TOKEN.test(token)) {
    return <TokenPage result={Boolean(done)} title={t("expiredTitle")}>{t("expiredBody")}</TokenPage>;
  }
  if (list === "alerts") {
    return (
      <TokenPage title={t("alertsTitle")} form={{ action: confirmSubscription, locale, token, list, label: t("alertsButton") }}>
        {t("alertsBody")}
      </TokenPage>
    );
  }
  return (
    <TokenPage title={t("title")} form={{ action: confirmSubscription, locale, token, list, label: t("button") }}>
      {t("body")}
    </TokenPage>
  );
}
