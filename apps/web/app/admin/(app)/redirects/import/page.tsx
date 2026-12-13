import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { importRedirects } from "../actions";

export const metadata: Metadata = { title: "Import redirects" };

export default async function ImportRedirectsPage() {
  await requireStaff("administrator");
  return (
    <>
      <h1 className="h-xl">Import redirects</h1>
      <p className="small" style={{ margin: "8px 0 24px", maxWidth: "640px" }}>
        Paste rows from a spreadsheet, or a CSV file&apos;s text, with the column names <strong>from</strong>, <strong>to</strong> and <strong>status code</strong> in the first row. An empty status code means 308 (moved for good). Every entry is checked. If any entry is wrong, each one is listed with its reason and <strong>nothing is imported</strong>: fix them and import the whole list again.
      </p>
      <ContentForm
        action={importRedirects}
        initial={{ csv: "" }}
        fields={[
          { name: "csv", label: "Redirects (spreadsheet rows or CSV, up to 500)", type: "textarea", rows: 14, required: true, hint: "Example: from, to, status code on the first line, then /old-page, /schemes, 308 on the next." },
          { name: "is_external", label: "Some new addresses are on other websites, and I have checked them", type: "checkbox" },
        ]}
        translated={[]}
        submitLabel="Import redirects"
      />
    </>
  );
}
