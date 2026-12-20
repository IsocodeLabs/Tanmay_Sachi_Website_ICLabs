import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { ContentScore } from "@/components/admin/content-score";
import { DEFAULT_BODY, LEGAL_PAGES, type LegalKey } from "@/components/legal/legal-page";
import { requireStaff } from "@/lib/supabase/admin";
import { savePage } from "../actions";
import { PAGE_FIELDS, PAGE_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "New page" };

export default async function NewPagePage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  await requireStaff();
  // "Write it" on the pages list starts a legal page with its key, usual title and built-in text, if it has one.
  const { key } = await searchParams;
  const initial: Record<string, string> = key && key in LEGAL_PAGES ? { key, en_title: LEGAL_PAGES[key as LegalKey], en_body: DEFAULT_BODY[key as LegalKey] ?? "" } : {};
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New page</h1>
      <ContentForm action={savePage.bind(null, null)} initial={initial} fields={PAGE_FIELDS} translated={PAGE_TRANSLATED}>
        <ContentScore initial={initial} descriptions={{ en: "", hi: "" }} />
      </ContentForm>
    </>
  );
}
