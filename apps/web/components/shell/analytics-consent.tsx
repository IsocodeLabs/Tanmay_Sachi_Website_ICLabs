"use client";

import Script from "next/script";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

/*
 * Analytics consent (WP9). Nothing is measured unless the visitor accepts:
 * Google Analytics 4 loads only after "Accept", and only when
 * NEXT_PUBLIC_GA4_MEASUREMENT_ID is set; without it there is no banner at all.
 * The choice is kept in localStorage; "Analytics settings" in the footer reopens it.
 * shortcut: consent wording is ours and awaits the Foundation's text (messages Shell.consent).
 */

const GA_ID = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID;
const KEY = "ts-analytics-consent";
const OPEN = "ts:analytics-consent-open";
// Links from our mail carry a personal token; Google must not receive that address.
const hasToken = () => /[?&]token=|\/receipt\//.test(window.location.href);
type Choice = "granted" | "denied" | null;

function stored(): Choice {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null; // storage blocked: ask again, measure nothing
  }
}

export function AnalyticsConsent() {
  const t = useTranslations("Shell.consent");
  const [choice, setChoice] = useState<Choice>(null);
  const [open, setOpen] = useState(false);
  const region = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!GA_ID) return;
    const c = stored();
    setChoice(c);
    setOpen(c === null);
    const reopen = () => {
      opener.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener(OPEN, reopen);
    return () => window.removeEventListener(OPEN, reopen);
  }, []);

  // Reopened from the footer: move focus into the banner so keyboard users land on it.
  useEffect(() => {
    if (open && opener.current) region.current?.focus();
  }, [open]);

  // While the banner covers the bottom of the page, the focused control scrolls to above it; the last ones need room for that.
  useEffect(() => {
    const room = open ? `${region.current!.offsetHeight + 24}px` : "";
    document.documentElement.style.scrollPaddingBottom = room;
    document.body.style.paddingBottom = room;
  }, [open]);

  function decide(next: "granted" | "denied") {
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // not remembered; the banner returns on the next page load
    }
    setOpen(false);
    (opener.current ?? document.getElementById("main"))?.focus({ preventScroll: true });
    opener.current = null;
    if (choice === "granted" && next === "denied") {
      // Withdrawn: drop GA's cookies and reload so the loaded script is gone.
      for (const c of document.cookie.split(";")) {
        const name = c.split("=")[0]?.trim();
        if (!name || name.indexOf("_ga") !== 0) continue;
        // GA sets them on the parent domain; clear both forms.
        document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname}`;
        document.cookie = `${name}=; Max-Age=0; path=/`;
      }
      window.location.reload();
      return;
    }
    setChoice(next);
  }

  if (!GA_ID) return null;
  return (
    <>
      {choice === "granted" && !hasToken() && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(GA_ID)});`}
          </Script>
        </>
      )}
      {open && (
        <section ref={region} className="consent" aria-labelledby="consent-title" tabIndex={-1}>
          <h2 id="consent-title" className="h-sm">{t("title")}</h2>
          <p className="small">{t("body")}</p>
          <div className="consent-actions">
            <button type="button" className="btn sm" onClick={() => decide("granted")}>{t("accept")}</button>
            <button type="button" className="btn ghost sm" onClick={() => decide("denied")}>{t("decline")}</button>
          </div>
        </section>
      )}
    </>
  );
}

/** Footer link that reopens the banner; hidden when analytics is not configured. */
export function AnalyticsSettings() {
  const t = useTranslations("Shell.consent");
  if (!GA_ID) return null;
  return (
    <button type="button" className="linkbtn" onClick={() => window.dispatchEvent(new Event(OPEN))}>
      {t("settings")}
    </button>
  );
}
