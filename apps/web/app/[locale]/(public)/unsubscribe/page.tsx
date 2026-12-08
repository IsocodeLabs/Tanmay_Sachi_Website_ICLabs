import type { Metadata } from "next";
import { LINK_TOKEN } from "@/lib/forms/newsletter";
import { unsubscribe } from "../newsletter/actions";
import { TokenPage } from "../newsletter/token-page";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string; done?: string }> };

export default async function UnsubscribePage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { token, done } = await searchParams;
  if (done === "yes") return <TokenPage title="You are unsubscribed">We will not send you the newsletter again.</TokenPage>;
  if (done === "no" || !token || !LINK_TOKEN.test(token)) {
    return <TokenPage title="We could not find that subscription">The link may be incomplete. Write to us from the Contact page and we will remove you by hand.</TokenPage>;
  }
  return (
    <TokenPage title="Unsubscribe from our newsletter" form={{ action: unsubscribe, locale, token, label: "Unsubscribe" }}>
      One press and you will not receive the newsletter again. No login needed.
    </TokenPage>
  );
}
