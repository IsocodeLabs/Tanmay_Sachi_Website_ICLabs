import type { Metadata } from "next";
import { LINK_TOKEN } from "@/lib/forms/newsletter";
import { confirmSubscription } from "../actions";
import { TokenPage } from "../token-page";

export const metadata: Metadata = { title: "Confirm your subscription", robots: { index: false } };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string; done?: string }> };

export default async function ConfirmPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { token, done } = await searchParams;
  if (done === "yes") return <TokenPage title="You are subscribed">Thank you. Our newsletter will reach you about once a month.</TokenPage>;
  if (done === "no" || !token || !LINK_TOKEN.test(token)) {
    return <TokenPage title="This link has expired">The link may be older than 7 days or already used. Tick the newsletter box again to get a new one.</TokenPage>;
  }
  return (
    <TokenPage title="Confirm your subscription" form={{ action: confirmSubscription, locale, token, label: "Confirm my subscription" }}>
      Press the button to start receiving our newsletter.
    </TokenPage>
  );
}
