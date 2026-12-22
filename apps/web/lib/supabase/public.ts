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

/** The public database client, or null when this environment has no database configured. */
export function publicDb(): SupabaseClient | null {
  if (client !== undefined) return client;
  const config = supabaseConfig();
  // The form secret lets visitor forms insert (0018); without it they are refused.
  const formSecret = runtimeEnv("FORM_SECRET");
  client = config
    ? createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: formSecret ? { headers: { "x-form-secret": formSecret } } : undefined,
      })
    : null;
  return client;
}

// Firebase Hosting (in front of Cloud Run) forwards only a cookie named __session.
// shortcut: a session over 3180 chars is split into __session.0/.1, which Firebase drops; if sign-in loops again, shrink the session or bypass Firebase for /admin.
export const SESSION_COOKIE = { name: "__session", secure: process.env.NODE_ENV === "production" };
