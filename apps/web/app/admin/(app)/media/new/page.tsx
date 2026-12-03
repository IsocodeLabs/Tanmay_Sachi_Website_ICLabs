import type { Metadata } from "next";
import { ContentForm, type Field } from "@/components/admin/content-form";
import { requireStaff } from "@/lib/supabase/admin";
import { uploadMedia } from "../actions";

export const metadata: Metadata = { title: "Upload an image" };

const FIELDS: Field[] = [
  { name: "file", label: "Image", type: "file", accept: "image/jpeg,image/png,image/webp,image/avif", required: true, hint: "JPEG, PNG, WebP or AVIF, up to 10 MB. Location data is removed." },
  { name: "album", label: "Album", hint: "Optional, e.g. the project or event." },
];
const TRANSLATED: Field[] = [
  { name: "alt", label: "Alt text", required: true, hint: "What the image shows, for people who cannot see it. English is required now; Hindi before publishing in Hindi." },
  { name: "caption", label: "Caption", type: "textarea", rows: 2 },
];

export default async function UploadMediaPage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>Upload an image</h1>
      <p className="small" style={{ marginBottom: "24px" }}>The image stays private until a named consent is recorded and it is published.</p>
      <ContentForm action={uploadMedia} initial={{}} fields={FIELDS} translated={TRANSLATED} submitLabel="Upload" />
    </>
  );
}
