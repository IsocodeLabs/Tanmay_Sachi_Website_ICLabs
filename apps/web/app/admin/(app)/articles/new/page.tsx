import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { ContentScore } from "@/components/admin/content-score";
import { ARTICLE_FIELDS, ARTICLE_TRANSLATED } from "../fields";
import { requireStaff } from "@/lib/supabase/admin";
import { saveArticle } from "../actions";

export const metadata: Metadata = { title: "New article" };

export default async function NewArticlePage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New article</h1>
      <ContentForm action={saveArticle.bind(null, null)} initial={{ kind: "guide" }} fields={ARTICLE_FIELDS} translated={ARTICLE_TRANSLATED}>
        <ContentScore initial={{}} />
      </ContentForm>
    </>
  );
}
