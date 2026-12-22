"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "@/i18n/navigation";

/** A link inside the site changes the page without a reload, which leaves the keyboard on the old link: start it at the new page. */
export function RouteFocus() {
  const pathname = usePathname();
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}
