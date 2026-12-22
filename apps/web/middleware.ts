import { createServerClient } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { redirectTarget, type Redirect } from "./lib/redirects";
import { publicDb, SESSION_COOKIE, supabaseConfig } from "./lib/supabase/public";
import { endWithBrowser } from "./lib/supabase/session-cookie";

// Adds the locale prefix: "/" → "/en", "/work" → "/en/work".
const intl = createMiddleware(routing);

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return admin(request);
  const redirect = redirectTarget(await redirects(), request.url);
  return redirect ? NextResponse.redirect(redirect.url, redirect.status) : intl(request);
}

// Active redirects (TDD §10.6), read through the anon-readable redirects_public
// view and kept for a minute so a page view does not wait on the database.
// A failed read keeps the ones already known until the next refresh.
let known = new Map<string, Redirect>();
let refresh: { at: number; done: Promise<void> } | undefined;

async function readRedirects(): Promise<void> {
  const db = publicDb();
  const rows: Redirect[] = [];
  // The database answers at most 1,000 rows at a time.
  for (let page = 0; db && rows.length === page * 1000; page++) {
    const { data, error } = await db.from("redirects_public").select("from_path, to_path, status_code").order("from_path").range(page * 1000, page * 1000 + 999);
    if (error) return;
    if (!data.length) break;
    rows.push(...data);
  }
  known = new Map(rows.map((r) => [r.from_path, r]));
}

async function redirects(): Promise<Map<string, Redirect>> {
  if (!refresh || Date.now() - refresh.at >= 60_000) refresh = { at: Date.now(), done: readRedirects() };
  // shortcut: a visitor waits 1 second at most, the read itself goes on; on a server that has just started, a slower database means one moved address is "not found".
  await Promise.race([refresh.done, new Promise((resolve) => setTimeout(resolve, 1_000))]);
  return known;
}

// Admin area (TDD §9.2, §12): English only, never indexed or cached, a
// per-request CSP nonce, and the staff session refreshed on every request.
async function admin(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const config = supabaseConfig();
  const csp = [
    "default-src 'self'",
    // Next adds the nonce to its own scripts when it sees it in the request's CSP header.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Media previews are short-lived signed URLs from Supabase Storage.
    `img-src 'self' data: ${config?.url ?? ""}`.trim(),
    "font-src 'self'",
    `connect-src 'self' ${config?.url ?? ""}`.trim(),
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("content-security-policy", csp);
  let response = NextResponse.next({ request: { headers } });

  if (config) {
    const db = createServerClient(config.url, config.key, {
      cookieOptions: SESSION_COOKIE,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          headers.set("cookie", request.headers.get("cookie") ?? "");
          response = NextResponse.next({ request: { headers } });
          for (const { name, value, options } of list) response.cookies.set(name, value, endWithBrowser(options));
        },
      },
    });
    await db.auth.getUser();
  }

  response.headers.set("content-security-policy", csp);
  response.headers.set("x-robots-tag", "noindex, nofollow");
  response.headers.set("cache-control", "no-store");
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("referrer-policy", "same-origin");
  response.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  return response;
}

export const config = {
  // Skip Next internals, API routes and files with an extension (icons, brand assets). The admin
  // has no files of its own, so every address under it gets the admin's headers, a dot or not.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)", "/admin/:path*"],
};
