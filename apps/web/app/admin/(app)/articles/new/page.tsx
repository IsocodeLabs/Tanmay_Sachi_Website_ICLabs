import type { Metadata } from "next";
import { ArticleForm } from "@/components/admin/article-form";
import { requireStaff } from "@/lib/supabase/admin";
import { saveArticle } from "../actions";

export const metadata: Metadata = { title: "New article" };

export default async function NewArticlePage() {
  await requireStaff();
  return (
    <>
      <h1 className="h-xl" style={{ marginBottom: "24px" }}>New article</h1>
      <ArticleForm action={saveArticle.bind(null, null)} initial={{}} />
    </>
  );
}
