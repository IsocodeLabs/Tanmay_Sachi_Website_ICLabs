"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { Button, Chip } from "@/components/ui/primitives";
import { Brand } from "@/components/ui/logo";
import { LangSwitch } from "./lang-switch";

// `.mhead` (mobile top bar, search, chip strip) and `.drawer` (menu), below 1000px.
// Behaviour from the mockup script: burger opens; Close, scrim tap and link
// tap close. The search form opens the results; empty, it goes to the Ask page.
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("Shell");

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    // aria-modal: the focus goes in, Tab stays in, and it returns to the burger. Not <dialog>: iOS 14 lacks it.
    const stops = drawer.current!.querySelectorAll<HTMLElement>("a, button");
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;
    const opener = burger.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab" && document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    // Safari's Tab skips links unless the visitor turned that on, so it can leave without passing `last`.
    const onFocus = (e: FocusEvent) => {
      if (!drawer.current!.contains(e.target as Node)) first.focus();
    };
    first.focus();
    document.addEventListener("focusin", onFocus);
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
      document.documentElement.style.overflow = "";
      opener?.focus();
    };
  }, [open]);

  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    router.push(q ? { pathname: "/search", query: { q } } : "/ask");
  }

  function onDrawerClick(e: MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target === e.currentTarget || target.closest("a")) setOpen(false);
  }

  return (
    <>
      <header className="mhead">
        <div className="mtop">
          <Link className="brand" href="/">
            <Brand size={28} />
          </Link>{" "}
          <LangSwitch short />{" "}
          <button
            ref={burger}
            className="mburger"
            id="burger"
            aria-label={t("mobile.openMenu")}
            aria-expanded={open}
            aria-controls="drawer"
            onClick={() => setOpen(true)}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
        </div>
        <div className="msearch">
          <form onSubmit={search} role="search">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#5F656C" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.6-3.6" />
            </svg>{" "}
            <input id="mq" name="q" placeholder={t("mobile.searchPlaceholder")} aria-label={t("mobile.searchLabel")} />
          </form>
        </div>
        <div className="mstrip">
          <Chip href="/schemes">{t("mobile.chipSchemesForWomen")}</Chip>{" "}
          <Chip href="/schemes">{t("mobile.chipLoans")}</Chip>{" "}
          <Chip href="/knowledge">{t("mobile.chipHowToApply")}</Chip>{" "}
          <Chip href="/projects">{t("mobile.chipTrainingNearMe")}</Chip>
        </div>
      </header>

      <div className={open ? "drawer open" : "drawer"} id="drawer" ref={drawer} onClick={onDrawerClick}>
        <div className="drawer-in" role="dialog" aria-modal="true" aria-label={t("mobile.menu")}>
          <Button ghost sm id="drawerClose" style={{ float: "right" }} onClick={() => setOpen(false)}>
            {t("mobile.close")}
          </Button>
          <h2>{t("drawer.ourWork")}</h2>
          <Link href="/work">{t("drawer.allPillars")}</Link>{" "}
          <Link href="/work/womens-economic-independence">{t("drawer.womensIndependence")}</Link>{" "}
          <Link href="/projects">{t("drawer.projects")}</Link>
          <h2>{t("drawer.findHelp")}</h2>
          <Link href="/schemes">{t("drawer.schemes")}</Link>{" "}
          <Link href="/knowledge">{t("drawer.knowledge")}</Link>{" "}
          <Link href="/ask">{t("drawer.ask")}</Link>{" "}
          <Link href="/search">{t("drawer.search")}</Link>
          <h2>{t("drawer.workWithUs")}</h2>
          <Link href="/partner">{t("drawer.csr")}</Link>{" "}
          <Link href="/partner">{t("drawer.government")}</Link>{" "}
          <Link href="/partner">{t("drawer.volunteer")}</Link>
          <h2>{t("drawer.about")}</h2>
          <Link href="/about">{t("drawer.story")}</Link>{" "}
          <Link href="/accountability">{t("drawer.accountability")}</Link>{" "}
          <Link href="/contact">{t("drawer.contact")}</Link>
          <div style={{ marginTop: "22px" }}>
            <Button full href="/give">
              {t("donate")}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
