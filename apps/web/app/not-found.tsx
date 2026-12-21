import Link from "next/link";
import hindi from "@/messages/hi.json";

// Fallback for requests outside a locale (the middleware normally prefixes
// every address with /en or /hi, so this is rarely reached).
export default function RootNotFound() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "48px 24px" }}>
        <main>
          <h1>Page not found</h1>
          <p>
            <Link href="/en">Go to the home page</Link>
          </p>
          <h2 lang="hi">{hindi.NotFound.title}</h2>
          <p lang="hi">
            <Link href="/hi">{hindi.NotFound.home}</Link>
          </p>
        </main>
      </body>
    </html>
  );
}
