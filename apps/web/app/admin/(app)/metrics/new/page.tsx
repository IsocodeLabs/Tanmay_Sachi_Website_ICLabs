import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { saveMetric } from "../actions";
import { METRIC_FIELDS, METRIC_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "New metric" };

export default async function NewMetricPage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New metric</h1>
      <ContentForm action={saveMetric.bind(null, null)} initial={{}} fields={METRIC_FIELDS} translated={METRIC_TRANSLATED} submitLabel="Save" />
    </>
  );
}
