import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/*
 * The website's database client (TDD §2.2, §7.2). It holds only the public
 * (publishable) key, so it can read the *_public views and add a row to the
 * visitor forms, and nothing else: drafts, enquiries and donations are out of
 * its reach in the database itself. The privileged key never reaches the web
 * application. Server-side use only; nothing here is sent to the browser.
 */

let client: SupabaseClient | null | undefined;

// Read at run time, not build time: Next inlines `process.env.NEXT_PUBLIC_*`
// written literally, but not a dynamic lookup, so each Cloud Run environment
// supplies its own project (TDD App. C names).
const runtimeEnv = (name: string) => process.env[name];

/** This environment's project URL and publishable key, or null when none is configured. */
export function supabaseConfig(): { url: string; key: string } | null {
  const url = runtimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = runtimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return url && key ? { url, key } : null;
}

/** The public address of an uploaded PDF (admin Documents, 0020). */
export const documentUrl = (path: string) => `${supabaseConfig()?.url}/storage/v1/object/public/documents-public/${path}`;

let silentAt = 0;

/**
 * Reads get one answer within 5 seconds or fail, so a visitor is not kept waiting while the database is away. Once one
 * has run out of time, those that follow within 2 seconds fail at once: a page makes several, one after the other.
 * Writes pass untouched: they are never sent twice, nor given up on when they may have gone through.
 */
const boundedFetch: typeof fetch = async (input, init) => {
  if (init?.method !== "GET" && init?.method !== "HEAD") return fetch(input, init);
  // A caller with its own limit (/api/health) is asking whether the database answers now.
  if (!init.signal && Date.now() - silentAt < 2_000) throw new Error("the database did not answer a moment ago");
  const limited = { ...init, signal: init.signal ?? AbortSignal.timeout(5_000) };
  try {
    // Once more at once: a connection kept open from before may have been closed. After the limit this fails immediately.
    return await fetch(input, limited).catch(() => fetch(input, limited));
  } catch (error) {
    if (limited.signal.aborted) silentAt = Date.now();
    throw error;
  }
};

/** The public database client, or null when this environment has no database configured. */
export function publicDb(): SupabaseClient | null {
  if (client !== undefined) return client;
  const config = supabaseConfig();
  // The form secret lets visitor forms insert (0018); without it they are refused.
  const formSecret = runtimeEnv("FORM_SECRET");
  client = config
    ? createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false },
        // The library's own retries wait 1, 2 and 4 seconds for every read.
        db: { retry: false },
        global: { fetch: boundedFetch, headers: formSecret ? { "x-form-secret": formSecret } : undefined },
      })
    : null;
  return client;
}

// Firebase Hosting (in front of Cloud Run) forwards only a cookie named __session.
// shortcut: a session over 3180 chars is split into __session.0/.1, which Firebase drops; if sign-in loops again, shrink the session or bypass Firebase for /admin.
export const SESSION_COOKIE = { name: "__session", secure: process.env.NODE_ENV === "production" };
