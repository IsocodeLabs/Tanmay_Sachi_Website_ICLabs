import type { SupabaseClient } from "@supabase/supabase-js";
import { guardedFetch } from "./guarded-fetch.ts";
import { politeRequest, readText, RobotsError } from "./http.ts";

type Result = { data: unknown; error: { message: string } | null };
function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', lt: "<", gt: ">", "#39": "'", "#x27": "'", "#x2F": "/" };
const decode = (s: string) => s.replace(/&(#?\w+);/g, (all, e: string) => ENTITIES[e] ?? all).trim();

/** The sitemap's pages, always on our own origin: the sitemap names the public address, the scan may run against another. */
export function sitemapPages(xml: string, site: string): string[] {
  const pages = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => {
    const u = new URL(decode(loc!));
    return site + u.pathname + u.search;
  });
  return [...new Set(pages)];
}

/** Every web address a page links to, once, without its #fragment. An address that cannot be parsed is kept, to be reported. */
export function pageLinks(html: string, page: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a(?=\s)[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const href = decode(m[1] ?? m[2] ?? "");
    if (!URL.canParse(href, page)) {
      out.add(href);
      continue;
    }
    const u = new URL(href, page);
    u.hash = "";
    if (u.protocol === "https:" || u.protocol === "http:") out.add(u.href);
  }
  return [...out];
}

type Verdict = { kind: "ok" | "refused" | "robots" } | { kind: "broken"; status_code: number | null; error: string | null };

/** 401, 403 and 429 are a site refusing an automated visitor, not proof that the page is gone. */
export function verdictOf(status: number): Verdict {
  if (status < 400) return { kind: "ok" };
  return [401, 403, 429].includes(status) ? { kind: "refused" } : { kind: "broken", status_code: status, error: null };
}

function failure(e: unknown): Verdict {
  if (e instanceof RobotsError) return { kind: "robots" };
  const err = e as { name?: string; code?: string; message?: string };
  const error = err.name === "TimeoutError" || err.name === "AbortError" ? "no answer in time" : err.code === "ENOTFOUND" ? "the site does not exist (no DNS record)" : (err.message ?? "could not connect");
  return { kind: "broken", status_code: null, error: error.slice(0, 300) };
}

const MAX_LINKS = 2000;
// shortcut: a broken link in the footer is on every page; ten pages are enough to find and fix it.
const PAGES_PER_LINK = 10;

/**
 * Broken-link scan (TDD §10.6): reads the sitemap, checks each link on its pages once, and replaces
 * link_scan_results. Nothing is written until the scan is complete, so a failed scan keeps the last results.
 */
export async function scanLinks(db: SupabaseClient, { siteUrl = process.env.SITE_URL, gapMs = 750 } = {}) {
  const job = must<{ id: string }>(await db.from("job_runs").insert({ job: "links" }).select("id").single());
  let detail: Record<string, unknown> = {};
  let status: "succeeded" | "failed" = "succeeded";
  try {
    if (!siteUrl) throw new Error("SITE_URL is not set");
    const site = new URL(siteUrl).origin;
    const request = politeRequest({ budget: 4 * MAX_LINKS, gapMs, attempts: 2, fetcher: guardedFetch(site) });

    const map = await request(`${site}/sitemap.xml`);
    if (!map.ok) throw new Error(`${map.status} from ${site}/sitemap.xml`);
    const pages = sitemapPages(await readText(map), site);
    if (!pages.length) throw new Error("the sitemap lists no pages");

    const foundOn = new Map<string, Set<string>>();
    const verdicts = new Map<string, Verdict>();
    const note = (url: string, page: string) => foundOn.set(url, (foundOn.get(url) ?? new Set()).add(page));
    async function check(url: string, read?: (html: string) => void) {
      let verdict: Verdict;
      try {
        const res = await request(url);
        verdict = verdictOf(res.status);
        if (read && verdict.kind === "ok") read(await readText(res));
        else await res.body?.cancel();
      } catch (e) {
        verdict = failure(e);
      }
      verdicts.set(url, verdict);
    }

    for (const page of pages) {
      note(page, "/sitemap.xml");
      await check(page, (html) => {
        for (const url of pageLinks(html, page)) note(url, page.slice(site.length));
      });
    }
    if (foundOn.size > MAX_LINKS) throw new Error(`${foundOn.size} links is over the limit of ${MAX_LINKS}; raise MAX_LINKS`);
    for (const url of foundOn.keys()) if (!verdicts.has(url)) await check(url);

    const count = { ok: 0, broken: 0, refused: 0, robots: 0 };
    const checked_at = new Date().toISOString();
    const rows: Record<string, unknown>[] = [];
    for (const [url, v] of verdicts) {
      count[v.kind]++;
      if (v.kind !== "broken") continue;
      const on = [...foundOn.get(url)!].slice(0, PAGES_PER_LINK);
      rows.push(...on.map((found_on) => ({ url, found_on, status_code: v.status_code, error: v.error, checked_at })));
    }
    // New rows first: if the delete fails the next scan clears the old ones, and nothing is lost.
    if (rows.length) must(await db.from("link_scan_results").insert(rows));
    must(await db.from("link_scan_results").delete().lt("checked_at", checked_at));
    detail = { pages: pages.length, links: foundOn.size, ...count };
  } catch (e) {
    status = "failed";
    detail = { error: e instanceof Error ? e.message : String(e) };
  }
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}
