"use client";

import Link from "next/link";

// Admin panel errors: plain, English only. Details stay in the server log.
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="wrap" style={{ paddingTop: "64px", paddingBottom: "64px" }}>
      <h1 className="h-xl">Something went wrong</h1>
      <p className="lede" style={{ margin: "12px 0 32px", maxWidth: "52ch" }}>
        This page could not be loaded. Try again; if it keeps failing, tell the developer what you were doing.
      </p>
      <button type="button" className="btn" onClick={reset}>
        Try again
      </button>{" "}
      <Link className="btn ghost" href="/admin">
        Admin home
      </Link>
    </main>
  );
}
