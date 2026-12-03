/*
 * CDN purge after consent withdrawal (TDD §9.3 step 5, task 1 D5). The CDN
 * invalidation account (CDN_INVALIDATION_SA) does not exist yet, so every path
 * is reported "not_configured". Never claim a purge that did not happen.
 */

export type PurgeStatus = "purged" | "failed" | "not_configured";

// shortcut: no CDN invalidation account yet; replace with a real adapter when CDN_INVALIDATION_SA exists.
export async function purgePaths(paths: string[]): Promise<{ path: string; status: PurgeStatus }[]> {
  return paths.map((path) => ({ path, status: "not_configured" }));
}
