import type { Metadata } from "next";
import { Button } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { addQuestion, deleteQuestion, moveQuestion, setQuestionPublished } from "./actions";

export const metadata: Metadata = { title: "Curated questions" };

export default async function CuratedPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireStaff();
  const { error } = await searchParams;
  const { data: rows } = await (await adminDb())
    .from("curated_questions")
    .select("id, question, position, is_published")
    .order("position")
    .order("created_at");
  const questions = rows ?? [];

  return (
    <>
      <h1 className="h-xl">Curated questions</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        Suggested questions on the Ask page, shown in this order. Only published ones appear.
      </p>
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}

      {questions.length === 0 ? (
        <p className="small">No questions yet.</p>
      ) : (
        <ol style={{ padding: 0, listStyle: "none" }}>
          {questions.map((q, i) => {
            const text = q.question as { en: string; hi?: string };
            return (
              <li key={q.id} style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", padding: "10px 0", borderBottom: "1px solid var(--rule)" }}>
                <span style={{ flex: "1 1 320px" }}>
                  {text.en}
                  {text.hi && <span className="small" lang="hi" style={{ display: "block" }}>{text.hi}</span>}
                  <span className="small" style={{ display: "block" }}>{q.is_published ? "Published" : "Draft"}{text.hi ? "" : " · no Hindi yet"}</span>
                </span>
                <form action={moveQuestion.bind(null, q.id, -1)}>
                  <Button type="submit" ghost sm disabled={i === 0} aria-label={`Move up: ${text.en}`}>↑</Button>
                </form>
                <form action={moveQuestion.bind(null, q.id, 1)}>
                  <Button type="submit" ghost sm disabled={i === questions.length - 1} aria-label={`Move down: ${text.en}`}>↓</Button>
                </form>
                <form action={setQuestionPublished.bind(null, q.id, !q.is_published)}>
                  <Button type="submit" ghost sm>{q.is_published ? "Withdraw" : "Publish"}</Button>
                </form>
                <form action={deleteQuestion.bind(null, q.id)}>
                  <Button type="submit" ghost sm>Delete</Button>
                </form>
              </li>
            );
          })}
        </ol>
      )}

      <form action={addQuestion} style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "32px", maxWidth: "640px" }}>
        <h2 className="h-sm">Add a question</h2>
        <div className="field">
          <label htmlFor="q-en">English</label>
          <input id="q-en" name="en" required maxLength={300} />
        </div>
        <div className="field">
          <label htmlFor="q-hi">Hindi (optional; written by a person, never machine-translated)</label>
          <input id="q-hi" name="hi" lang="hi" maxLength={300} />
        </div>
        <Button type="submit">Add as draft</Button>
      </form>
    </>
  );
}
