import type { Metadata } from "next";
import { LINK_TOKEN, listOf } from "@/lib/forms/newsletter";
import { unsubscribe } from "../newsletter/actions";
import { TokenPage } from "../newsletter/token-page";

// Reads the address bar, so it is never cached. Must be said: no page is built ahead (app/[locale]/layout.tsx), so Next cannot find out.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false }, referrer: "no-referrer" };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string; done?: string; list?: string }> };

export default async function UnsubscribePage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { token, done, ...rest } = await searchParams;
  const list = listOf(rest.list);
  const alerts = list === "alerts";
  if (done === "yes") return <TokenPage title="You are unsubscribed">We will not send you {alerts ? "scheme alerts" : "the newsletter"} again.</TokenPage>;
  if (done === "no" || !token || !LINK_TOKEN.test(token)) {
    return <TokenPage title="We could not find that subscription">The link may be incomplete. Write to us from the Contact page and we will remove you by hand.</TokenPage>;
  }
  return (
    <TokenPage title={alerts ? "Stop scheme alerts" : "Unsubscribe from our newsletter"} form={{ action: unsubscribe, locale, token, list, label: "Unsubscribe" }}>
      One press and you will not receive {alerts ? "scheme alerts" : "the newsletter"} again. No login needed.
    </TokenPage>
  );
}
