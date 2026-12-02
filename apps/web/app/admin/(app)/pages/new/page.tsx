import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { savePage } from "../actions";
import { PAGE_FIELDS, PAGE_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "New page" };

export default async function NewPagePage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New page</h1>
      <ContentForm action={savePage.bind(null, null)} initial={{}} fields={PAGE_FIELDS} translated={PAGE_TRANSLATED} />
    </>
  );
}
