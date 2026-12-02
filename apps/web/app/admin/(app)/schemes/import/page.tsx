import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { importSchemes } from "../actions";

export const metadata: Metadata = { title: "Import schemes" };

const EXAMPLE = `[{ "slug": "example-scheme", "title": "Example scheme", "state": "central",
   "source_name": "Ministry portal", "source_url": "https://example.gov.in/scheme",
   "licence": "GODL-India", "fetched_at": "2026-12-01" }]`;

export default async function ImportSchemesPage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl">Import schemes</h1>
      <p className="small" style={{ margin: "8px 0 24px", maxWidth: "640px" }}>
        Paste a JSON list. Every entry is checked first and saved as a <strong>draft</strong>; nothing is published until someone verifies it against the official page.
        Required per entry: slug and title.
      </p>
      <ContentForm
        action={importSchemes}
        initial={{ json: "" }}
        fields={[{ name: "json", label: "Scheme list (JSON)", type: "textarea", rows: 14, required: true, hint: `Example: ${EXAMPLE}` }]}
        translated={[]}
        submitLabel="Import as drafts"
      />
    </>
  );
}
