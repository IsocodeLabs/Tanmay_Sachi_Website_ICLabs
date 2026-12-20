import type { Metadata } from "next";
import { LINK_TOKEN, listOf } from "@/lib/forms/newsletter";
import { confirmSubscription } from "../actions";
import { TokenPage } from "../token-page";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Confirm your subscription", robots: { index: false }, referrer: "no-referrer" };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string; done?: string; list?: string }> };

export default async function ConfirmPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { token, done, ...rest } = await searchParams;
  const list = listOf(rest.list);
  if (done === "yes" && list === "alerts") return <TokenPage title="Your scheme alerts are on">Thank you. We will write when a scheme you chose opens, changes, is about to close or closes.</TokenPage>;
  if (done === "yes") return <TokenPage title="You are subscribed">Thank you. Our newsletter will reach you about once a month.</TokenPage>;
  if (done === "no" || !token || !LINK_TOKEN.test(token)) {
    return <TokenPage title="This link has expired">The link may be older than 7 days or already used. Sign up again to get a new one.</TokenPage>;
  }
  if (list === "alerts") {
    return (
      <TokenPage title="Confirm your scheme alerts" form={{ action: confirmSubscription, locale, token, list, label: "Confirm my alerts" }}>
        Press the button to start receiving the scheme alerts you chose.
      </TokenPage>
    );
  }
  return (
    <TokenPage title="Confirm your subscription" form={{ action: confirmSubscription, locale, token, list, label: "Confirm my subscription" }}>
      Press the button to start receiving our newsletter.
    </TokenPage>
  );
}
