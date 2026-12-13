import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { saveSource } from "../actions";
import { sourceFields } from "../fields";

export const metadata: Metadata = { title: "New source" };

export default async function NewSourcePage() {
  await requireStaff("administrator");
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New source</h1>
      <ContentForm action={saveSource.bind(null, null)} initial={{ adapter_key: "pib", access_method: "feed" }} fields={sourceFields(true)} translated={[]} submitLabel="Add source" />
    </>
  );
}
