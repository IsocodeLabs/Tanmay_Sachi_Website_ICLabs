import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { ContentScore } from "@/components/admin/content-score";
import { LinkSuggestions } from "@/components/admin/link-suggestions";
import { ARTICLE_FIELDS, ARTICLE_TRANSLATED } from "../fields";
import { PublishControls } from "@/components/admin/publish-controls";
import { linkSuggestions } from "@/lib/admin/link-suggestions";
import { sourcesToText, type Source } from "@/lib/content/article";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { saveArticle, setArticlePublished } from "../actions";

export const metadata: Metadata = { title: "Edit article" };

type Translation = { locale: string; title: string; summary: string | null; topic: string | null; side_note: string | null; body: { text?: string } | null; status: string };

export default async function EditArticlePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const { saved } = await searchParams;
  const db = await adminDb();
  const { data: a } = await db
    .from("articles")
    .select("id, slug, kind, read_minutes, is_published, article_translations(locale, title, summary, body, topic, side_note, status)")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  // Separate read: before migration 0017 there is no article_schemes table, and the field starts empty.
  const { data: links } = await db.from("article_schemes").select("schemes(slug)").eq("article_id", id).order("position").returns<{ schemes: { slug: string } | null }[]>();

  // Separate read: before migration 0025 there is no sources column, and the field starts empty.
  const { data: src } = await db.from("articles").select("sources").eq("id", id).maybeSingle<{ sources: Source[] }>();

  // Separate reads: before migration 0031 there is no target_keyword column, and the field starts empty.
  const { data: keywords } = await db.from("article_translations").select("locale, target_keyword").eq("article_id", id).returns<{ locale: string; target_keyword: string | null }[]>();
  const { data: hero } = await db.from("articles").select("media:hero_media_id(alt_text)").eq("id", id).maybeSingle<{ media: { alt_text: { en?: string; hi?: string } } | null }>();
  const alt = hero?.media?.alt_text;

  const tr = (locale: string) => (a.article_translations as Translation[]).find((t) => t.locale === locale);
  const initial: Record<string, string> = {
    slug: a.slug,
    kind: a.kind,
    read_minutes: a.read_minutes ? String(a.read_minutes) : "",
    related_schemes: (links ?? []).flatMap((l) => l.schemes?.slug ?? []).join(", "),
    sources: sourcesToText(src?.sources ?? []),
  };
  for (const locale of ["en", "hi"]) {
    const t = tr(locale);
    initial[`${locale}_title`] = t?.title ?? "";
    initial[`${locale}_summary`] = t?.summary ?? "";
    initial[`${locale}_target_keyword`] = keywords?.find((k) => k.locale === locale)?.target_keyword ?? "";
    initial[`${locale}_topic`] = t?.topic ?? "";
    initial[`${locale}_side_note`] = t?.side_note ?? "";
    initial[`${locale}_body`] = t?.body?.text ?? "";
  }

  const suggestions = await linkSuggestions(db, {
    path: `/knowledge/${a.slug}`,
    articleId: a.id,
    keywords: [initial.en_target_keyword!, initial.hi_target_keyword!],
    topics: [initial.en_topic!, initial.hi_topic!],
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
          published: locale === "en" ? a.is_published && tr("en")?.status === "published" : tr("hi")?.status === "published",
          blockedReason: locale === "hi" && !a.is_published ? "Publish English first." : undefined,
        }))}
        action={setArticlePublished.bind(null, a.id)}
      />
      <ContentForm action={saveArticle.bind(null, a.id)} initial={initial} fields={ARTICLE_FIELDS} translated={ARTICLE_TRANSLATED}>
        <ContentScore initial={initial} imageAlt={alt && { en: alt.en ?? "", hi: alt.hi ?? "" }} />
        <LinkSuggestions items={suggestions} />
      </ContentForm>
    </>
  );
}
