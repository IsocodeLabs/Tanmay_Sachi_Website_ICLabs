import type { SupabaseClient } from "@supabase/supabase-js";

/** Media library items as select options; visitors see a file only once it is published in the library. */
export async function mediaOptions(db: SupabaseClient): Promise<Array<readonly [string, string]>> {
  const { data } = await db.from("media").select("id, alt_text, is_published").order("created_at", { ascending: false });
  return [
    ["", "None"],
    ...(data ?? []).map((m: { id: string; alt_text: { en?: string } | null; is_published: boolean }) => [m.id, `${m.alt_text?.en ?? m.id}${m.is_published ? "" : " (not published)"}`] as const),
  ];
}
