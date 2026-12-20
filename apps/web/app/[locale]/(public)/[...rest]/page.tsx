import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: "NotFound" });
  return { title: t("crumb") };
}

// Any unknown address under a locale renders the not-found page inside the site shell.
export default function CatchAll() {
  notFound();
}
