import type { Metadata } from "next";
import { LINK_TOKEN } from "@/lib/forms/newsletter";
import { unsubscribe } from "../newsletter/actions";
import { TokenPage } from "../newsletter/token-page";

export const metadata: Metadata = { title: "Email preferences", robots: { index: false } };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string }> };

// shortcut: the newsletter is the only optional mail, so its one switch is the whole page; add choices here when more lists exist.
export default async function PreferencesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { token } = await searchParams;
  return (
    <TokenPage title="Email preferences" form={token && LINK_TOKEN.test(token) ? { action: unsubscribe, locale, token, label: "Stop the newsletter" } : undefined}>
      <p>The newsletter is the only email we send you by choice, about once a month.</p>
      <p style={{ marginTop: "12px" }}>Receipts and Form 10BE certificates for your gifts are records you need for tax, so they are always sent.</p>
    </TokenPage>
  );
}
