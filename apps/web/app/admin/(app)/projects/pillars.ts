import type { SupabaseClient } from "@supabase/supabase-js";

/** Pillars for the project form. Pillars are loaded by the development team in Phase 1 (TDD §9.4). */
export async function pillarOptions(db: SupabaseClient) {
  const { data } = await db.from("pillars").select("id, slug, pillar_translations(locale, title)").order("position");
  return (data ?? []).map((p: { id: string; slug: string; pillar_translations: { locale: string; title: string }[] }) => ({
    id: p.id,
    title: p.pillar_translations.find((t) => t.locale === "en")?.title ?? p.slug,
  }));
}
