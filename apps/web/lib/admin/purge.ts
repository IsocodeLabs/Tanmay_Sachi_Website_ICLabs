import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Taking a picture off the public store and the CDN (TDD §9.3 step 5, task 1 D5).
 * The CDN invalidation account (CDN_INVALIDATION_SA) does not exist yet, so every
 * path is reported "not_configured". Never claim a purge that did not happen.
 */

/**
 * Deletes a published picture's files and names them. Null when the store still has
 * some or did not answer: keep `public_path`, the only record of where they are.
 */
export async function removePublicFiles(store: ReturnType<SupabaseClient["storage"]["from"]>, folder: string | null): Promise<string[] | null> {
  if (!folder) return [];
  const { data, error } = await store.list(folder);
  if (error) {
    console.error("public file list failed", error.name);
    return null;
  }
  if (!data.length) return [];
  const paths = data.map((f) => `${folder}/${f.name}`);
  const removed = await store.remove(paths);
  if (removed.error) console.error("public file delete failed", removed.error.name);
  // Asked again, because the store answers without an error for files it did not delete.
  const left = await store.list(folder);
  return left.data?.length === 0 ? paths : null;
}

export type PurgeStatus = "purged" | "failed" | "not_configured";

// shortcut: no CDN invalidation account yet; replace with a real adapter when CDN_INVALIDATION_SA exists.
export async function purgePaths(paths: string[]): Promise<{ path: string; status: PurgeStatus }[]> {
  return paths.map((path) => ({ path, status: "not_configured" }));
}
