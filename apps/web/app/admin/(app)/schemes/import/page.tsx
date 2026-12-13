import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { importSchemes } from "../actions";

export const metadata: Metadata = { title: "Import schemes" };

const EXAMPLE = `slug, title, summary, state, category, women_relevance, source_name, source_url, licence, fetched_at, closes_on
example-scheme, Example scheme, …, central, Credit, women_only, Ministry portal, https://example.gov.in/scheme, GODL-India, 2026-12-01, 2027-03-31`;

export default async function ImportSchemesPage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl">Import schemes</h1>
      <p className="small" style={{ margin: "8px 0 24px", maxWidth: "640px" }}>
        Paste rows from a spreadsheet (first row = column names), a CSV file&apos;s text, or a JSON list. Every entry is checked first and saved as a <strong>draft</strong>; nothing is published until someone verifies it against the official page.
        Required per entry: slug and title. Set women_relevance to women_only or women_priority for the scheme to show on the home page once verified.
      </p>
      <ContentForm
        action={importSchemes}
        initial={{ json: "" }}
        fields={[{ name: "json", label: "Scheme list (spreadsheet rows, CSV or JSON)", type: "textarea", rows: 14, required: true, hint: `Example: ${EXAMPLE}` }]}
        translated={[]}
        submitLabel="Import as drafts"
      />
    </>
  );
}
