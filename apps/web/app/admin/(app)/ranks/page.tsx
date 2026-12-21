import type { Metadata } from "next";
import { ContentForm } from "@/components/admin/content-form";
import { Button } from "@/components/ui/primitives";
import { changeText, overLimit, placeText, usd, type Lookup } from "@/lib/admin/ranks";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { when } from "../sources/fields";
import { addKeyword, saveLimit, setKeywordActive } from "./actions";

export const metadata: Metadata = { title: "Keyword ranks" };

type Keyword = { id: string; keyword: string; locale: "en" | "hi"; is_active: boolean; rank_lookups: Lookup[] };
type Notes = Array<{ keyword: string; error: string }>;
type Run = { started_at: string; status: string; detail: { reason?: string; error?: string; asked?: number; answered?: number; waiting?: number; refused?: Notes; failed?: Notes } };

const DONE: Record<string, string> = { added: "Keyword added.", on: "Followed again.", off: "No longer followed.", limit: "Limit saved." };
const LANGUAGE = { en: "English", hi: "Hindi" };

const cell = { padding: "10px 8px 10px 0", verticalAlign: "top" } as const;
const section = { borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" } as const;

export default async function RanksPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const db = await adminDb();
  const [{ data: list, error }, { data: costs }, { data: flag }, { data: setting }, { data: last }] = await Promise.all([
    db
      .from("rank_keywords")
      .select("id, keyword, locale, is_active, rank_lookups(position, url, checked_at, depth)")
      .eq("rank_lookups.status", "done")
      .order("is_active", { ascending: false })
      .order("created_at")
      .order("checked_at", { referencedTable: "rank_lookups", ascending: false })
      .limit(2, { referencedTable: "rank_lookups" })
      .returns<Keyword[]>(),
    db.rpc("rank_costs"),
    db.from("feature_flags").select("enabled").eq("key", "rank_tracking").maybeSingle(),
    db.from("site_settings").select("value").eq("key", "rank_monthly_limit_usd").maybeSingle(),
    db.from("job_runs").select("started_at, status, detail").eq("job", "ranks").order("started_at", { ascending: false }).limit(1).maybeSingle<Run>(),
  ]);
  const intro = (
    <>
      <h1 className="h-xl">Keyword ranks</h1>
      <p className="small" style={{ margin: "8px 0 20px", maxWidth: "640px" }}>
        Where this site stands in Google in India, on a phone, for the words you list. It is looked up once a week through DataForSEO, and the Foundation&apos;s account there pays for each lookup.
      </p>
    </>
  );
  // Also what shows when the code runs before the migration.
  if (error || !list || !costs) {
    return (
      <>
        {intro}
        <p role="alert">Could not load the keywords. If this page has never worked here, database update 0044 has not been applied yet.</p>
      </>
    );
  }

  const { spent_usd: spent, last_price_usd: price } = costs as { spent_usd: number; last_price_usd: number | null };
  const limit = typeof setting?.value === "number" ? setting.value : null;
  const active = list.filter((k) => k.is_active).length;
  const next = price === null ? null : active * price;
  const usedUp = limit !== null && overLimit(spent, price, limit);
  const why = [
    !flag?.enabled && "Keyword ranks are switched off. An administrator can turn them on in Settings.",
    limit === null && "No monthly limit is set. An administrator sets it on this page.",
    usedUp && "The limit for this month is used up. Lookups go on next month, or when an administrator raises it.",
  ].filter((w): w is string => Boolean(w));
  const problems = [...(last?.detail.refused ?? []), ...(last?.detail.failed ?? [])];

  return (
    <>
      {intro}
      {DONE[sp.done ?? ""] && <p className="small" role="status">{DONE[sp.done ?? ""]}</p>}
      {sp.error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{sp.error}</p>}

      <section aria-labelledby="cost" style={section}>
        <h2 id="cost" className="h-sm">Cost</h2>
        {why.length > 0 && (
          <div style={{ marginTop: "8px" }}>
            <p><strong>Nothing is being looked up:</strong></p>
            <ul style={{ paddingLeft: "20px", listStyle: "disc" }}>{why.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
        <p style={{ marginTop: "8px" }}>
          Spent this month: <strong>{usd(spent)}</strong>{limit !== null && ` of a limit of US$${limit.toFixed(2)}`}
        </p>
        <p>
          Next run: <strong>{next === null ? "not known until the first lookup" : usd(next)}</strong>
          {next !== null && price !== null && ` (${active} ${active === 1 ? "keyword" : "keywords"} at the last price, ${usd(price)} each)`}
          {next !== null && limit !== null && !usedUp && overLimit(spent, next, limit) && ". That is more than is left this month, so the run will stop early, with the oldest keywords done first."}
        </p>
        <p className="small" style={{ marginTop: "4px" }}>
          A request that got no clear answer counts as spent. DataForSEO&apos;s own bill is the final word.
        </p>
        <p className="small" style={{ marginTop: "8px" }}>
          {!last && "No run yet."}
          {last?.status === "running" && `A run started ${when(last.started_at)} and has not finished.`}
          {last?.status === "skipped" && `The last run, ${when(last.started_at)}, asked for nothing: ${last.detail.reason ?? "no reason recorded"}`}
          {last?.status === "failed" && <strong>The last run, {when(last.started_at)}, failed: {(last.detail.error ?? "no keyword was accepted").replace(/\.?$/, ".")}</strong>}
          {last?.status === "succeeded" && `Last run ${when(last.started_at)}: ${last.detail.asked ?? 0} asked, ${last.detail.answered ?? 0} answered.${last.detail.reason ? ` It stopped early: ${last.detail.reason}` : ""}`}
          {last?.detail.waiting ? ` ${last.detail.waiting} still to come; the next run collects them at no cost.` : ""}
        </p>
        {problems.length > 0 && (
          <ul className="small" style={{ paddingLeft: "20px", listStyle: "disc" }}>
            {problems.map((p, i) => <li key={i}>{p.keyword}: {p.error}</li>)}
          </ul>
        )}
      </section>

      <section aria-labelledby="keywords" style={section}>
        <h2 id="keywords" className="h-sm">Keywords</h2>
        {list.length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>No keywords yet.</p>
        ) : (
          <div style={{ overflowX: "auto", position: "relative" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "8px" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
                  <th scope="col" style={cell}>Keyword</th>
                  <th scope="col" style={cell}>Position</th>
                  <th scope="col" style={cell}>Change</th>
                  <th scope="col" style={cell}>Page found</th>
                  <th scope="col" style={cell}>Checked</th>
                  <th scope="col" style={cell}>Follow</th>
                </tr>
              </thead>
              <tbody>
                {list.map((k) => {
                  const [latest, before] = k.rank_lookups;
                  return (
                    <tr key={k.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                      <td style={{ ...cell, minWidth: "140px", overflowWrap: "anywhere" }}>
                        <span lang={k.locale}>{k.keyword}</span>
                        <span className="small" style={{ display: "block" }}>{LANGUAGE[k.locale]}{k.is_active ? "" : " · not followed"}</span>
                      </td>
                      <td style={{ ...cell, minWidth: "90px" }}>{latest ? placeText(latest) : "Not checked yet"}</td>
                      <td style={{ ...cell, minWidth: "90px" }}>{latest ? changeText(latest, before) : "—"}</td>
                      <td style={{ ...cell, minWidth: "140px", overflowWrap: "anywhere" }}>
                        {latest?.url ? <a href={latest.url} target="_blank" rel="noopener noreferrer">{latest.url}<span className="sr-only"> (opens in a new tab)</span></a> : "—"}
                      </td>
                      <td style={{ ...cell, minWidth: "110px" }}>{latest ? when(latest.checked_at) : "—"}</td>
                      <td style={cell}>
                        <form action={setKeywordActive.bind(null, k.id, !k.is_active)}>
                          <Button type="submit" ghost sm>{k.is_active ? "Stop" : "Follow again"}<span className="sr-only"> {k.keyword}, {LANGUAGE[k.locale]}</span></Button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="add" style={section}>
        <h2 id="add" className="h-sm" style={{ marginBottom: "12px" }}>Add a keyword</h2>
        {/* A new key empties the form after a save. */}
        <ContentForm
          key={list.length}
          action={addKeyword}
          initial={{ locale: "en" }}
          fields={[
            { name: "keyword", label: "Keyword", required: true, hint: "What someone would type into Google. Each keyword is paid for every week." },
            { name: "locale", label: "Google in", type: "select", options: [["en", "English"], ["hi", "Hindi"]] },
          ]}
          translated={[]}
          submitLabel="Add keyword"
        />
      </section>

      {staff.role === "administrator" && (
        <section aria-labelledby="limit-title" style={section}>
          <h2 id="limit-title" className="h-sm" style={{ marginBottom: "12px" }}>Monthly limit</h2>
          <ContentForm
            key={limit}
            action={saveLimit}
            initial={{ limit: limit === null ? "" : String(limit) }}
            fields={[{ name: "limit", label: "Most to spend in a month, in US dollars", required: true, inputMode: "decimal", hint: "Checked before every request. 0 stops all lookups. The month follows Indian time." }]}
            translated={[]}
            submitLabel="Save limit"
          />
        </section>
      )}
    </>
  );
}
