/*
 * The rank provider: DataForSEO's Google organic results, for India. Everything that is DataForSEO's own is in
 * this file; another provider replaces it by exporting the same five names (ranks.ts uses nothing else).
 * Its cheapest way is the standard queue: a task is posted (charged once), and its result is collected minutes
 * later, free of charge, for 30 days. https://docs.dataforseo.com/v3/serp/google/organic/task_post/ (read 2026-12-21)
 */

const API = "https://api.dataforseo.com/v3/serp/google/organic";
const INDIA = 2356; // Google's own number for the country, which DataForSEO uses

/** Results asked for. Each ten cost one page. */
export const DEPTH = 30;
/** The list price of one lookup, used until a real one is known: three pages at US$0.0006 each. */
export const LIST_PRICE_USD = 0.0018;
export const missingVars = () => ["DATAFORSEO_LOGIN", "DATAFORSEO_PASSWORD"].filter((name) => !process.env[name]?.trim());

type Task = { id?: string; status_code?: number; status_message?: string; cost?: number; result?: Array<{ datetime?: string; items?: Item[] | null }> | null };
type Item = { type: string; rank_group: number; url: string | null };

async function call(path: string, body?: object): Promise<{ http: number; code: number; message: string; task: Task }> {
  const auth = Buffer.from(`${process.env.DATAFORSEO_LOGIN?.trim()}:${process.env.DATAFORSEO_PASSWORD?.trim()}`).toString("base64");
  let res: Response;
  try {
    res = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    throw new Error(`DataForSEO could not be reached: ${(e as { cause?: { code?: string } }).cause?.code ?? (e instanceof Error ? e.name : "error")}`);
  }
  const answer = (await res.json().catch(() => null)) as { status_code?: number; status_message?: string; tasks?: Task[] | null } | null;
  return { http: res.status, code: answer?.status_code ?? 0, message: (answer?.status_message ?? `HTTP ${res.status}`).slice(0, 200), task: answer?.tasks?.[0] ?? {} };
}

/** Codes about the whole account (sign-in, balance, limits), not about one keyword. */
const isAccount = (code: number) => code === 40100 || code === 40104 || Math.floor(code / 100) === 402;
const isRefusal = (code: number) => code >= 40000 && code < 50000;

/**
 * Asks for one keyword, and is charged for it. `refused` means DataForSEO said no and took nothing. It throws when nobody
 * can tell whether the request was taken; the caller counts that as spent and never repeats it.
 */
export async function order(keyword: string, language: "en" | "hi"): Promise<{ taskId: string; costUsd: number | null } | { refused: string; account: boolean }> {
  const { http, code, message, task } = await call("/task_post", [
    {
      // DataForSEO decodes %xx, and reads "+" as a space.
      keyword: keyword.replace(/%/g, "%25").replace(/\+/g, "%2B"),
      location_code: INDIA,
      language_code: language,
      device: "mobile",
      depth: DEPTH,
      // On by default from 2026-12-21, and charged as one more page.
      resolve_poisoned_results: false,
    },
  ]);
  if ([401, 402, 404].includes(http) || (http === 200 && isRefusal(code))) return { refused: message, account: true };
  const status = task.status_code ?? 0;
  if (http === 200 && code === 20000) {
    if (status === 20100 && task.id) return { taskId: task.id, costUsd: typeof task.cost === "number" && task.cost >= 0 ? task.cost : null };
    if (isRefusal(status) && !task.cost) return { refused: (task.status_message ?? String(status)).slice(0, 200), account: isAccount(status) };
  }
  throw new Error(`DataForSEO gave no clear answer: ${task.status_message ?? message}`.slice(0, 300));
}

/**
 * The first organic result on `host` (or its www address): null while the task waits in the queue, `failed` when it will never
 * have a result. It throws on a passing problem; asking again costs nothing.
 */
export async function collect(taskId: string, host: string): Promise<{ position: number | null; url: string | null; checkedAt: string } | { failed: string } | null> {
  const { http, code, message, task } = await call(`/task_get/regular/${encodeURIComponent(taskId)}`);
  if (http !== 200 || code !== 20000) throw new Error(`DataForSEO refused to give a result: ${message}`);
  const status = task.status_code ?? 0;
  if (status === 40601 || status === 40602) return null; // handed over, in the queue
  // 40106: some pages are missing and were not charged. 40102: Google shows nothing for this keyword.
  if (![20000, 40106, 40102].includes(status)) {
    const why = `${task.status_message ?? status}`.slice(0, 200);
    if (isRefusal(status) && !isAccount(status)) return { failed: why };
    throw new Error(`DataForSEO refused to give a result: ${why}`);
  }
  const result = task.result?.[0];
  if (!result && status !== 40102) return { failed: "the answer holds no results" };
  const own = result?.items?.find((i) => i.type === "organic" && i.url !== null && URL.canParse(i.url) && new URL(i.url).hostname.replace(/^www\./, "") === host);
  // "2019-11-15 12:57:46 +00:00"
  const at = new Date((result?.datetime ?? "").replace(" ", "T").replace(" ", ""));
  return { position: own?.rank_group ?? null, url: own?.url ?? null, checkedAt: (Number.isNaN(at.getTime()) ? new Date() : at).toISOString() };
}
