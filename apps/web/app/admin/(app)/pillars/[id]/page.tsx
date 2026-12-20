import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm, type Field } from "@/components/admin/content-form";
import { PublishControls } from "@/components/admin/publish-controls";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { mediaOptions } from "../../media/options";
import { savePillar, setPillarPublished } from "../actions";

export const metadata: Metadata = { title: "Edit pillar" };

type Bilingual = { en?: string; hi?: string } | null;
type Translation = { locale: string; title: string; spine: string | null; summary: string | null; body: { text?: string } | null; status: string };

const TRANSLATED: Field[] = [
  { name: "title", label: "Title", required: true },
  { name: "spine", label: "Spine (short line under the title)" },
  { name: "summary", label: "Summary", type: "textarea", rows: 3 },
  { name: "body", label: "Body", type: "textarea", rows: 10, hint: "Plain text. Leave a blank line between paragraphs." },
  { name: "measures", label: "What we will measure", type: "textarea", rows: 4, hint: "One per line, in the same order in both languages." },
];

export default async function EditPillarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const { saved } = await searchParams;
  const db = await adminDb();
  const [{ data: p }, media] = await Promise.all([
    db.from("pillars").select("*, pillar_translations(locale, title, spine, summary, body, status)").eq("id", id).maybeSingle(),
    mediaOptions(db),
  ]);
  if (!p) notFound();

  const fields: Field[] = [
    { name: "slug", label: "Web address", required: true, hint: "Appears as /work/web-address." },
    { name: "status", label: "Status", type: "select", options: [["active", "Active"], ["design", "In design"], ["planned", "Planned"]] },
    { name: "position", label: "Order", inputMode: "numeric", hint: "Lower numbers come first." },
    { name: "hero_media_id", label: "Hero image", type: "select", options: media, hint: "Shown on this pillar's page once it is published in Media; in Hindi it also needs Hindi alt text. Without one, the page shows the picture chosen in Media for pillar pages." },
  ];
  const tr = (locale: string) => (p.pillar_translations as Translation[]).find((t) => t.locale === locale);
  const initial: Record<string, string> = { slug: p.slug, status: p.status, position: String(p.position), hero_media_id: p.hero_media_id ?? "" };
  for (const l of ["en", "hi"] as const) {
    const t = tr(l);
    initial[`${l}_title`] = t?.title ?? "";
    initial[`${l}_spine`] = t?.spine ?? "";
    initial[`${l}_summary`] = t?.summary ?? "";
    initial[`${l}_body`] = t?.body?.text ?? "";
    initial[`${l}_measures`] = ((p.measures ?? []) as Bilingual[]).map((m) => m?.[l] ?? "").join("\n");
  }

  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>{initial.en_title || p.slug}</h1>
      {saved && <p className="small" role="status" style={{ marginBottom: "16px" }}>Saved.</p>}
      <PublishControls
        items={(["en", "hi"] as const).map((locale) => ({
          locale,
          label: locale === "en" ? "English" : "Hindi",
          exists: Boolean(tr(locale)),
          published: locale === "en" ? p.is_published && tr("en")?.status === "published" : tr("hi")?.status === "published",
          blockedReason: locale === "hi" && !p.is_published ? "Publish English first." : undefined,
        }))}
        action={setPillarPublished.bind(null, p.id)}
      />
      <ContentForm action={savePillar.bind(null, p.id)} initial={initial} fields={fields} translated={TRANSLATED} />
    </>
  );
}
