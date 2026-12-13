import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { ContentScore } from "@/components/admin/content-score";
import { LinkSuggestions } from "@/components/admin/link-suggestions";
import { PublishControls } from "@/components/admin/publish-controls";
import { linkSuggestions } from "@/lib/admin/link-suggestions";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { savePage, setPagePublished } from "../actions";
import { PAGE_FIELDS, PAGE_TRANSLATED } from "../fields";

export const metadata: Metadata = { title: "Edit page" };

type Translation = { locale: string; title: string; body: { text?: string } | null; status: string };

export default async function EditPagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const { saved } = await searchParams;
  const db = await adminDb();
  const { data: p } = await db
    .from("pages")
    .select("id, key, is_published, page_translations(locale, title, body, status)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();
  // Separate read: before migration 0031 there is no target_keyword column, and the field starts empty.
  const { data: keywords } = await db.from("page_translations").select("locale, target_keyword").eq("page_id", id).returns<{ locale: string; target_keyword: string | null }[]>();
  const { data: seo } = await db.from("seo_fields").select("locale, description").eq("path", `/${p.key}`);
  // The photo slot named after the page, such as about.image.
  const { data: slot } = await db.from("media_slots_public").select("alt_text").eq("slot", `${p.key}.image`).maybeSingle<{ alt_text: { en?: string; hi?: string } }>();
  const description = (locale: string): string => seo?.find((s) => s.locale === locale)?.description ?? "";

  const tr = (locale: string) => (p.page_translations as Translation[]).find((t) => t.locale === locale);
  const initial: Record<string, string> = { key: p.key };
  for (const locale of ["en", "hi"]) {
    initial[`${locale}_title`] = tr(locale)?.title ?? "";
    initial[`${locale}_target_keyword`] = keywords?.find((k) => k.locale === locale)?.target_keyword ?? "";
    initial[`${locale}_body`] = tr(locale)?.body?.text ?? "";
  }
  const suggestions = await linkSuggestions(db, {
    path: `/${p.key}`,
    keywords: [initial.en_target_keyword!, initial.hi_target_keyword!],
    linked: Object.values(initial).join("\n"),
  });

  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "8px" }}>{initial.en_title}</h1>
      {saved && <p className="small" role="status" style={{ marginBottom: "16px" }}>Saved.</p>}
      <PublishControls
        items={(["en", "hi"] as const).map((locale) => ({
          locale,
          label: locale === "en" ? "English" : "Hindi",
          exists: Boolean(tr(locale)),
          published: locale === "en" ? p.is_published && tr("en")?.status === "published" : tr("hi")?.status === "published",
          blockedReason: locale === "hi" && !p.is_published ? "Publish English first." : undefined,
        }))}
        action={setPagePublished.bind(null, p.id)}
      />
      <ContentForm action={savePage.bind(null, p.id)} initial={initial} fields={PAGE_FIELDS} translated={PAGE_TRANSLATED}>
        <ContentScore initial={initial} descriptions={{ en: description("en"), hi: description("hi") }} imageAlt={slot ? { en: slot.alt_text.en ?? "", hi: slot.alt_text.hi ?? "" } : undefined} />
        <LinkSuggestions items={suggestions} />
      </ContentForm>
    </>
  );
}
