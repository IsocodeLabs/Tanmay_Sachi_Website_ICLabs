/*
 * Usage figures for /admin/analytics: GA4 Data API and Search Console API,
 * read-only, with the Cloud Run service account's own short-lived token. No key
 * is stored. These APIs refuse the metadata server's default cloud-platform
 * token; Cloud Run issues other scopes through `?scopes=`. Access to grant:
 * docs/operations.md, "Google Analytics and Search Console figures".
 * Server-side only.
 */

const TOKEN_URL = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** An access token from the Cloud Run metadata server, with its default scope (cloud-platform) unless one is named. */
export async function googleToken(scope?: string): Promise<string> {
  const res = await fetch(scope ? `${TOKEN_URL}?scopes=${scope}` : TOKEN_URL, {
    headers: { "Metadata-Flavor": "Google" },
    cache: "no-store",
    signal: AbortSignal.timeout(3_000),
  });
  if (!res.ok) throw new Error(`token HTTP ${res.status}`);
  const { access_token } = (await res.json()) as { access_token?: string };
  if (!access_token) throw new Error("no token");
  return access_token;
}

async function post<T>(url: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    // Google's own reason, e.g. no access to the property or the API turned off.
    const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(`HTTP ${res.status}${err?.error?.message ? `: ${err.error.message}` : ""}`);
  }
  return (await res.json()) as T;
}

/** The figures, or one plain sentence saying why there are none. */
export type Report<T> = { data: T } | { note: string };

// shortcut: kept in this instance's memory, so each Cloud Run instance asks Google for itself; share it through the database if the API quota is ever felt.
const cache = new Map<string, { at: number; data: unknown }>();

async function report<T>(key: string, load: () => Promise<T>): Promise<Report<T>> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < HOUR) return { data: hit.data as T };
  try {
    const data = await load();
    cache.set(key, { at: Date.now(), data });
    return { data };
  } catch (e) {
    const why = e instanceof Error ? e.message : "error";
    console.error("google report failed", why);
    return {
      note: /^HTTP 40[134]\b/.test(why)
        ? `Google refused this request (${why}). Check that the website's service account has been given access and that the API is turned on.`
        : "Figures could not be loaded from Google just now. Try again later.",
    };
  }
}

export type Usage = { users: number; views: number; pages: { path: string; views: number }[] };

/** Users, page views and the ten most viewed pages over the last 28 full days. */
export async function getUsage(property = process.env.GA4_PROPERTY_ID): Promise<Report<Usage>> {
  if (!property) return { note: "Not connected. Figures show here once GA4_PROPERTY_ID is set for this site." };
  if (!/^\d+$/.test(property)) return { note: "GA4_PROPERTY_ID must be the numeric property ID, not the measurement ID that starts with G-." };
  return report(`ga4:${property}`, async () => {
    type Rows = { rows?: { dimensionValues?: { value: string }[]; metricValues: { value: string }[] }[] };
    const token = await googleToken("https://www.googleapis.com/auth/analytics.readonly");
    const url = `https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`;
    const dateRanges = [{ startDate: "28daysAgo", endDate: "yesterday" }];
    const views = { name: "screenPageViews" };
    const [totals, pages] = await Promise.all([
      post<Rows>(url, token, { dateRanges, metrics: [{ name: "activeUsers" }, views] }),
      post<Rows>(url, token, { dateRanges, metrics: [views], dimensions: [{ name: "pagePath" }], orderBys: [{ metric: { metricName: views.name }, desc: true }], limit: 10 }),
    ]);
    // No visits in the period comes back as no rows.
    const total = totals.rows?.[0]?.metricValues ?? [];
    return {
      users: Number(total[0]?.value ?? 0),
      views: Number(total[1]?.value ?? 0),
      pages: (pages.rows ?? []).map((r) => ({ path: r.dimensionValues?.[0]?.value ?? "", views: Number(r.metricValues[0]?.value ?? 0) })),
    };
  });
}

type SearchRow = { clicks: number; impressions: number };
export type SearchFigures = SearchRow & { from: string; to: string; queries: (SearchRow & { query: string })[] };

/** Clicks, impressions and the ten top queries in Google Search. Final figures run two to three days behind, so the 28 days end three days ago. */
export async function getSearchFigures(site = process.env.SEARCH_CONSOLE_SITE): Promise<Report<SearchFigures>> {
  if (!site) return { note: "Not connected. Figures show here once SEARCH_CONSOLE_SITE is set for this site." };
  return report(`gsc:${site}`, async () => {
    const token = await googleToken("https://www.googleapis.com/auth/webmasters.readonly");
    const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
    const day = (ago: number) => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);
    const range = { startDate: day(30), endDate: day(3) };
    type Rows = { rows?: (SearchRow & { keys?: string[] })[] };
    const [totals, queries] = await Promise.all([
      post<Rows>(url, token, range),
      post<Rows>(url, token, { ...range, dimensions: ["query"], rowLimit: 10 }),
    ]);
    return {
      from: range.startDate,
      to: range.endDate,
      clicks: totals.rows?.[0]?.clicks ?? 0,
      impressions: totals.rows?.[0]?.impressions ?? 0,
      queries: (queries.rows ?? []).map((r) => ({ query: r.keys?.[0] ?? "", clicks: r.clicks, impressions: r.impressions })),
    };
  });
}
