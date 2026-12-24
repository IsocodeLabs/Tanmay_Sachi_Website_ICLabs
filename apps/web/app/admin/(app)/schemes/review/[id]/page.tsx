import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { textChanges } from "@/lib/admin/text-changes";
import { suggestedRelevance } from "@/lib/admin/women-relevance";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { approveSignal, dismissSignal } from "../../actions";
import { REVIEWABLE } from "../../fields";

export const metadata: Metadata = { title: "Review a change" };

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

export default async function ReviewSignalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const { error } = await searchParams;
  const db = await adminDb();
  const { data: sig } = await db.from("change_signals").select("id, scheme_id, kind, detail, status, detected_at").eq("id", id).maybeSingle();
  if (!sig) notFound();
  const { data: s } = sig.scheme_id
    ? await db.from("schemes").select("*, scheme_translations(locale, title, summary)").eq("id", sig.scheme_id).maybeSingle()
    : { data: null };

  const proposed = ((sig.detail as { proposed?: Record<string, unknown> })?.proposed ?? {}) as Record<string, unknown>;
  // Written by the worker beside `proposed`, so approving never applies them unseen (TDD §8.5, §8.6).
  const extra = sig.detail as { draft?: { summary_en?: string; summary_hi?: string; hi_rejected?: string; rejected?: string }; suggestions?: { women_relevance?: { score: number; likely: boolean; reasons: string[] } } } | null;
  const draft = extra?.draft?.summary_en;
  const women = extra?.suggestions?.women_relevance;
  // Kept for the reviewer only: some sources require permission before their wording is reproduced.
  const { source_text: sourceText, fields: differs } = (sig.detail ?? {}) as { source_text?: string; fields?: { source_text?: { previous_source?: string } } };
  const before = differs?.source_text?.previous_source;
  const changes = sourceText && before ? textChanges(before, sourceText) : null;
  const current = (s ?? {}) as Record<string, unknown>;
  const hi = (s?.scheme_translations as { locale: string; title: string; summary: string | null }[] | undefined)?.find((t) => t.locale === "hi");
  const fields = (proposed.fields ?? current.fields ?? {}) as Record<string, unknown>;
  const text = [proposed.title ?? current.title, fields.eligibility, fields.description].filter((v) => typeof v === "string").join(" \n ");
  // A value a person already set wins over the classifier's guess.
  const relevance = (current.women_relevance as string | null | undefined) || suggestedRelevance(women, text);
  const keys = REVIEWABLE.filter((k) => k in proposed || (s && current[k] != null));
  const official = (proposed.source_url ?? current.source_url) as string | undefined;
  const open = sig.status === "open";

  return (
    <>
      <h1 className="h-xl">{show(proposed.title ?? current.title)}</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        {sig.kind === "new" ? "A new scheme found at the source." : "The source differs from what the site shows."} Detected {new Date(sig.detected_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.
        {!open && ` Already ${sig.status}.`}
      </p>
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}
      {official && (
        <p style={{ marginBottom: "20px" }}>
          <a href={official} target="_blank" rel="noopener noreferrer">Check the official page</a> before approving.
        </p>
      )}

      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "32px" }}>
        <caption className="sr-only">Published value and proposed value for each field</caption>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
            <th scope="col" style={{ padding: "8px 8px 8px 0" }}>Field</th>
            <th scope="col" style={{ padding: "8px" }}>On the site now</th>
            <th scope="col" style={{ padding: "8px" }}>Proposed</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => {
            const changed = k in proposed && show(proposed[k]) !== show(current[k]);
            return (
              <tr key={k} style={{ borderBottom: "1px solid var(--rule)", background: changed ? "var(--coral-soft, rgba(255,120,90,.08))" : undefined }}>
                <th scope="row" style={{ padding: "8px 8px 8px 0", textAlign: "left", fontWeight: changed ? 700 : 400 }}>
                  {k.replace("_", " ")}{changed && <span className="small"> (changed)</span>}
                </th>
                <td style={{ padding: "8px", overflowWrap: "anywhere" }}>{show(current[k])}</td>
                <td style={{ padding: "8px", overflowWrap: "anywhere" }}>{k in proposed ? show(proposed[k]) : "unchanged"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {sourceText && (
        <div style={{ border: "1px solid var(--rule)", padding: "16px", marginBottom: "32px", maxWidth: "760px", overflowWrap: "anywhere" }}>
          <h2 className="h-sm">What the source says</h2>
          <p className="small" style={{ margin: "4px 0 12px" }}>For you to read, never published. Write the summary in your own words.</p>
          {changes && (
            <>
              <h3 className="small"><strong>Now on the page, not there before</strong></h3>
              <ul style={{ margin: "4px 0 12px", paddingLeft: "20px" }}>{changes.added.map((p, i) => <li key={i}>{p}</li>)}</ul>
              <h3 className="small"><strong>No longer on the page</strong></h3>
              <ul style={{ margin: "4px 0 12px", paddingLeft: "20px" }}>{changes.removed.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </>
          )}
          <details>
            <summary>Read the full text</summary>
            <p style={{ marginTop: "8px", whiteSpace: "pre-line" }}>{sourceText}</p>
          </details>
        </div>
      )}

      {women && (
        <div style={{ border: "1px solid var(--rule)", padding: "16px", marginBottom: "32px", maxWidth: "760px" }}>
          <p><strong>Women-relevance suggestion:</strong> {women.likely ? "likely relevant" : "not clear from the words alone"} (score {women.score})</p>
          {women.reasons.length > 0 && <p className="small" style={{ marginTop: "4px" }}>{women.reasons.join("; ")}</p>}
          <p className="small" style={{ marginTop: "4px" }}>A suggestion only. It preselects the choice below; check it against the official page.</p>
        </div>
      )}

      {open && (
        <div style={{ display: "grid", gap: "32px", maxWidth: "760px" }}>
          <form action={approveSignal.bind(null, sig.id)}>
            <h2 className="h-sm">Approve and publish</h2>
            <p className="small" style={{ margin: "4px 0 12px" }}>Approving applies the proposed values, records you as the verifier with today&apos;s date, and publishes.</p>
            <div className="field">
              <label htmlFor="r-en">Plain-language summary (English)</label>
              <textarea id="r-en" name="en_summary" rows={4} defaultValue={draft ?? show(proposed.summary ?? current.summary).replace(/^—$/, "")} aria-describedby="r-en-hint" />
              <div className="hint" id="r-en-hint">
                {draft && <strong>AI-drafted: check every word against the official page. </strong>}
                {extra?.draft?.rejected && <>No AI draft ({extra.draft.rejected}). </>}
                Say who it is for; never tell the reader they are eligible.
              </div>
            </div>
            <div className="field">
              <label htmlFor="r-women">Women&apos;s relevance</label>
              <select id="r-women" name="women_relevance" required defaultValue={relevance} aria-describedby="r-women-hint">
                <option value="" disabled>Choose one</option>
                <option value="women_only">Women only</option>
                <option value="women_priority">Women given priority</option>
                <option value="general">General</option>
              </select>
              <div className="hint" id="r-women-hint">Required. Only women-only and women-priority schemes are listed on the public site; general ones stay reachable by their own page.</div>
            </div>
            <div className="field">
              <label htmlFor="r-hi-title">Name (Hindi, optional)</label>
              <input id="r-hi-title" name="hi_title" lang="hi" defaultValue={hi?.title ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="r-hi">Summary (Hindi, optional; written or checked by a person)</label>
              <textarea id="r-hi" name="hi_summary" lang="hi" rows={4} defaultValue={hi?.summary ?? ""} aria-describedby="r-hi-hint" />
              {/* Shown beside the box, never in it: approving publishes the box, and no uncorrected AI Hindi may go out that way. */}
              <div className="hint" id="r-hi-hint">
                {extra?.draft?.summary_hi ? (
                  <>
                    <strong>AI-drafted Hindi, not saved.</strong> Copy it into the box and correct it. It publishes only with a Hindi name.
                    <span lang="hi" style={{ display: "block", marginTop: "6px" }}>{extra.draft.summary_hi}</span>
                  </>
                ) : (
                  extra?.draft?.hi_rejected && <>No Hindi draft ({extra.draft.hi_rejected}).</>
                )}
              </div>
            </div>
            <Button type="submit">Approve and publish</Button>
          </form>

          <form action={dismissSignal.bind(null, sig.id)} style={{ borderTop: "1px solid var(--rule)", paddingTop: "24px" }}>
            <h2 className="h-sm">Reject</h2>
            <div className="field">
              <label htmlFor="r-reason">Reason</label>
              <input id="r-reason" name="reason" required maxLength={1000} />
            </div>
            <Button type="submit" ghost>Reject change</Button>
          </form>
        </div>
      )}
    </>
  );
}
