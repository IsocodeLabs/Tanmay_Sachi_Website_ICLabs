import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { saveProject } from "../actions";
import { PROJECT_TRANSLATED, projectFields } from "../fields";
import { pillarOptions } from "../pillars";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage() {
  await requireStaff();
  const pillars = await pillarOptions(await adminDb());
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New project</h1>
      <ContentForm action={saveProject.bind(null, null)} initial={{ status: "upcoming" }} fields={projectFields(pillars)} translated={PROJECT_TRANSLATED} />
    </>
  );
}
