import { readdirSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// By name, so that a file this version does not have yet is not answered "not found, keep for a week" during a deployment.
const KEPT_FILES = ["fonts", "brand"].flatMap((dir) => readdirSync(path.join(__dirname, "public", dir)).map((file) => `/${dir}/${file}`));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Self-contained server for the Cloud Run container (see /Dockerfile).
  output: "standalone",
  // npm workspaces: trace dependencies from the repository root.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // Read from disk when a share image is drawn (lib/share-image.tsx); the tracer does not find them by itself.
  outputFileTracingIncludes: { "/**/opengraph-image*": ["./assets/fonts/*.ttf", "./public/brand/tanmaysaachi-lockup.png"] },
  // Images come from Supabase Storage / CDN once the media library exists
  // (BUILD_GUIDE §9). Hosts are added to remotePatterns at that point.
  // Media uploads go through a server action; images are capped at 10 MB in lib/admin/images.ts.
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  // Libraries ship newer JavaScript than the phones we support can read, and Next.js converts only what is listed here.
  // scripts/check-browser-syntax.mjs fails the build if one is missing.
  transpilePackages: ["next-intl", "use-intl", "intl-messageformat", "@formatjs/fast-memoize", "@formatjs/icu-messageformat-parser", "@formatjs/icu-skeleton-parser", "zod", "@supabase/ssr", "@supabase/supabase-js", "@supabase/auth-js", "@supabase/functions-js", "@supabase/postgrest-js", "@supabase/realtime-js", "@supabase/storage-js", "@supabase/phoenix", "iceberg-js", "cookie"],
  webpack(config, { isServer, webpack }) {
    // Next.js's own browser code uses globalThis, which Chrome 67 to 70 do not have.
    if (!isServer) config.plugins.push(new webpack.DefinePlugin({ globalThis: "self" }));
    return config;
  },
  images: {
    unoptimized: true,
    remotePatterns: [],
  },
  // Public pages: no framing (clickjacking on Give/Contact) and no MIME sniffing.
  // shortcut: no script CSP here, since public pages are prerendered and a nonce needs per-request rendering; add a hash-based CSP if third-party scripts arrive.
  // /admin is excluded: its middleware sets a stricter per-request CSP.
  async headers() {
    return [
      // Not fingerprinted, so a week rather than a year.
      ...KEPT_FILES.map((source) => ({ source, headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] })),
      // Firebase Hosting must not keep pages: after a deployment it served old ones whose scripts were gone, and edits
      // and withdrawn pictures would show late. Next's own page cache still answers. Same value as Next's dynamic pages.
      { source: "/:path((?:en|hi)(?!.*opengraph-image).*)", headers: [{ key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" }] },
      {
        source: "/:path((?!admin(?:/|$)).*)",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
