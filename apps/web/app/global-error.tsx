"use client";

// Last-resort 500, shown only when a root layout itself fails: no stylesheet,
// fonts or translations can be relied on here, so it is plain inline markup in English.
// Design pending approval, like the 404 (TDD Appendix A).
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "48px 24px", color: "#16181A" }}>
        <h1>Something went wrong</h1>
        <p>This page could not be loaded just now. Please try again in a moment.</p>
        <p>
          <button type="button" onClick={reset}>
            Try again
          </button>{" "}
          {/* Plain <a>: a full reload is wanted when the app shell has failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/en">Go to the home page</a>
        </p>
      </body>
    </html>
  );
}
