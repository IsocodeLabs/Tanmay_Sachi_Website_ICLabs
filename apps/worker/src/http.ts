import { setTimeout as sleep } from "node:timers/promises";
import { guardedFetch } from "./guarded-fetch.ts";

// Generic agent name with an optional project contact link; never a person's details (TDD §8.2).
const UA = `TanmaysaachiSchemeIndexer/0.1${process.env.WORKER_CONTACT_URL ? ` (+${process.env.WORKER_CONTACT_URL})` : ""}`;

/** Disallow prefixes that apply to every agent ("User-agent: *"). Allow lines are ignored, which only makes us stricter. */
export function robotsDisallows(robots: string): string[] {
  const out: string[] = [];
  let applies = false;
  let inAgents = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const field = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (field === "user-agent") {
      if (!inAgents) applies = false;
      inAgents = true;
      if (value === "*") applies = true;
    } else {
      inAgents = false;
      if (field === "disallow" && applies && value) out.push(value);
    }
  }
  return out;
}

export function allowedByRobots(disallows: string[], url: URL): boolean {
  const path = url.pathname + url.search;
  return !disallows.some((p) => path.startsWith(p.replace(/\*.*$/, "")));
}

export class RobotsError extends Error {}

const MAX_MB = 10;

/** res.text() that gives up on an answer too large to be a page, a feed or a listing. */
export async function readText(res: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    size += chunk.length;
    if (size > MAX_MB * 1024 * 1024) throw new Error(`the answer is over ${MAX_MB} MB`);
    chunks.push(chunk);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;

/**
 * One polite client per source run: robots.txt honoured, one request at a time with a
 * jittered gap, timeouts, back-off on 429 and 5xx, and a hard request budget. No private addresses.
 */
export function politeRequest({ budget = 200, timeoutMs = 20_000, gapMs = 1_500, attempts = 4, fetcher = guardedFetch("") as Fetcher } = {}) {
  let used = 0;
  let last = 0;
  const robots = new Map<string, string[] | "blocked">();

  async function get(url: string): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      if (++used > budget) throw new Error(`request budget of ${budget} used up`);
      const wait = last + gapMs + Math.random() * gapMs - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      let res: Response | null = null;
      try {
        res = await fetcher(url, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(timeoutMs) });
      } catch (e) {
        if (attempt >= attempts) throw e;
      }
      if (res && res.status !== 429 && res.status < 500) return res;
      if (attempt >= attempts) return res!;
      const retryAfter = Number(res?.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 60) * 1000 : 1000 * 2 ** attempt + Math.random() * 1000);
    }
  }

  async function disallows(origin: string): Promise<string[] | "blocked"> {
    let rules = robots.get(origin);
    if (!rules) {
      const res = await get(`${origin}/robots.txt`);
      // No robots.txt means no rules; an unreadable one is treated as "keep out".
      rules = res.ok ? robotsDisallows(await readText(res)) : res.status >= 400 && res.status < 500 ? [] : "blocked";
      robots.set(origin, rules);
    }
    return rules;
  }

  return async function request(url: string): Promise<Response> {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(`not a web address: ${url}`);
    const rules = await disallows(u.origin);
    if (rules === "blocked" || !allowedByRobots(rules, u)) throw new RobotsError(`robots.txt does not allow ${u.pathname}`);
    return get(url);
  };
}

/** The same client for callers that only want a page's text; anything but a success throws. */
export function politeClient(options: Parameters<typeof politeRequest>[0] = {}) {
  const request = politeRequest(options);
  return async function fetchText(url: string): Promise<string> {
    const res = await request(url);
    const u = new URL(url);
    if (!res.ok) throw new Error(`${res.status} from ${u.origin}${u.pathname}`);
    return readText(res);
  };
}
