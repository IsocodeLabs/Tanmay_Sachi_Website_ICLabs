import { jsonLdText } from "@/lib/json-ld";

/** Structured data for search engines; a data block, not a script, so the page's CSP does not apply to it. */
export function JsonLd({ data }: { data: object | null }) {
  return data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />;
}
