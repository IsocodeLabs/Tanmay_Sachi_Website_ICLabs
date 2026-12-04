import type { Metadata, Viewport } from "next";
import "../fonts.css";
import "../globals.css";

// The admin panel (TDD §9): English only, outside the locale routes, never indexed.
export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Tanmaysaachi admin" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Render per request: the database settings are read at run time, so a page built
// without them (Cloud Build has none) must not be frozen as "sign-in not available".
export const dynamic = "force-dynamic";

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
