import type { Metadata } from "next";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { Button } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { addQuestion, deleteQuestion, moveQuestion, saveQuestion, setQuestionPublished } from "./actions";

type Link = { question_id: string; schemes?: { slug: string } | null; articles?: { slug: string } | null };

export const metadata: Metadata = { title: "Curated questions" };

export default async function CuratedPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireStaff();
  const { error } = await searchParams;
  const db = await adminDb();
  const { data: rows } = await db
    .from("curated_questions")
    .select("id, question, answer, position, is_published")
    .order("position")
    .order("created_at");
  const questions = rows ?? [];
  // Separate reads: before migration 0025 these tables do not exist, and the fields start empty.
  const [{ data: qs }, { data: qa }] = await Promise.all([
    db.from("curated_question_schemes").select("question_id, schemes(slug)").returns<Link[]>(),
    db.from("curated_question_articles").select("question_id, articles(slug)").returns<Link[]>(),
  ]);
  const slugs = (links: Link[] | null, id: string) =>
    (links ?? []).filter((l) => l.question_id === id).flatMap((l) => (l.schemes ?? l.articles)?.slug ?? []).join(", ");

  return (
    <>
      <h1 className="h-xl">Curated questions</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        Suggested questions on the Ask page, shown in this order. Only published ones appear. The Ask page counts the published schemes and articles linked to each and shows when they last changed. A question with a short answer can also appear as an FAQ in Google.
      </p>
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}

      {questions.length === 0 ? (
        <p className="small">No questions yet.</p>
      ) : (
        <ol style={{ padding: 0, listStyle: "none" }}>
          {questions.map((q, i) => {
            const text = q.question as { en: string; hi?: string };
            const answer = q.answer as { en: string; hi?: string } | null;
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
                  <Button type="submit" ghost sm>{q.is_published ? "Withdraw" : "Publish"}<span className="sr-only">: {text.en}</span></Button>
                </form>
                <ConfirmDelete action={deleteQuestion.bind(null, q.id)} item={text.en} />
                <form action={saveQuestion.bind(null, q.id)} style={{ flex: "1 1 100%", display: "flex", gap: "12px", alignItems: "end", flexWrap: "wrap" }}>
                  <div className="field" style={{ flex: "1 1 280px", margin: 0 }}>
                    <label htmlFor={`ae-${q.id}`}>Short answer, English</label>
                    <textarea id={`ae-${q.id}`} name="answer_en" rows={3} maxLength={1000} defaultValue={answer?.en} />
                  </div>
                  <div className="field" style={{ flex: "1 1 280px", margin: 0 }}>
                    <label htmlFor={`ah-${q.id}`}>Short answer, Hindi (optional)</label>
                    <textarea id={`ah-${q.id}`} name="answer_hi" lang="hi" rows={3} maxLength={1000} defaultValue={answer?.hi} />
                  </div>
                  <div className="field" style={{ flex: "1 1 220px", margin: 0 }}>
                    <label htmlFor={`qs-${q.id}`}>Schemes that answer it</label>
                    <input id={`qs-${q.id}`} name="schemes" defaultValue={slugs(qs, q.id)} placeholder="scheme web addresses, separated by commas" />
                  </div>
                  <div className="field" style={{ flex: "1 1 220px", margin: 0 }}>
                    <label htmlFor={`qa-${q.id}`}>Articles that answer it</label>
                    <input id={`qa-${q.id}`} name="articles" defaultValue={slugs(qa, q.id)} placeholder="article web addresses, separated by commas" />
                  </div>
                  <Button type="submit" ghost sm aria-label={`Save: ${text.en}`}>Save</Button>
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
