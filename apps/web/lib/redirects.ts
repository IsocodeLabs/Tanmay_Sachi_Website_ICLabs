import { routing } from "../i18n/routing.ts";

/*
 * Redirects (TDD §10.6): how an address is written down, and where a visitor
 * is sent. Which redirects are allowed (no loops, chains, admin addresses or
 * unticked outside addresses) is decided in the database, migration 0031.
 */

export type Redirect = { from_path: string; to_path: string; status_code: number };

/** "/hi/work/x" → ["hi", "/work/x"]; "/work/x" → [undefined, "/work/x"]. */
function splitLocale(path: string): [string | undefined, string] {
  const locale = routing.locales.find((l) => path === `/${l}` || path.startsWith(`/${l}/`));
  return locale ? [locale, path.slice(locale.length + 1) || "/"] : [undefined, path];
}

/** This site's own full addresses become paths and other characters are encoded as browsers send them; the rest is left for the database to refuse. */
function address(raw: string, site: string): string {
  const text = raw.trim();
  if (!/^(\/(?!\/)|https?:\/\/)/i.test(text)) return text;
  try {
    const own = new URL(site).origin;
    const url = new URL(text, own);
    if (url.origin === own) return url.pathname + url.search + url.hash;
    // A path that a browser would read as another host, such as "/\evil.example", stays as typed.
    return text.startsWith("/") ? text : url.href;
  } catch {
    return text;
  }
}

/** The old and new address as they are stored. One redirect serves every language, so the old address loses its prefix. */
export function storedRedirect(from: string, to: string, site: string) {
  const old = splitLocale(address(from, site))[1];
  return { from_path: old === "/" ? old : old.replace(/\/+$/, ""), to_path: address(to, site) };
}

/** Where a request goes, or null when no redirect covers it. */
export function redirectTarget(byPath: ReadonlyMap<string, Redirect>, request: string): { url: string; status: number } | null {
  const from = new URL(request);
  const [locale, path] = splitLocale(from.pathname);
  const rule = byPath.get(from.pathname) ?? byPath.get(path);
  if (!rule) return null;
  const status = rule.status_code;
  // An outside site does not get the visitor's query string, which can hold a private link's token.
  if (rule.to_path.startsWith("https://")) return { url: rule.to_path, status };

  const to = new URL(rule.to_path, from);
  if (to.origin !== from.origin) return null;
  // Straight to the visitor's language, not through a second redirect. Files have no language.
  if (!splitLocale(to.pathname)[0] && !to.pathname.includes(".")) {
    to.pathname = `/${locale ?? routing.defaultLocale}${to.pathname === "/" ? "" : to.pathname}`;
  }
  const own = new Set(to.searchParams.keys());
  from.searchParams.forEach((value, key) => {
    if (!own.has(key)) to.searchParams.append(key, value);
  });
  return { url: to.href, status };
}
