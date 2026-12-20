/**
 * AI drafting of plain-language English and Hindi summaries (TDD §8.6): Gemini Flash on Vertex AI, REST only.
 * The Foundation agreed to Hindi first drafts that a person corrects (content request, December 2026).
 * Only the summary is drafted in Hindi: a scheme's official Hindi name is never made up.
 * The Hindi is checked on its own; failing it keeps the English draft.
 * Never throws and never blocks ingestion: every failure comes back as { rejected }.
 * A draft is only a suggestion for the review queue (§8.8); nothing is published without a person.
 */
import type { NormalisedScheme } from "./types.ts";
import { MAX_SUMMARY_CHARS, rejectReason } from "./validate.ts";

export type DraftResult = { summary_en: string; summary_hi?: string; hi_rejected?: string; ai_drafted: true } | { rejected: string };

export interface DraftOptions {
  /** Per-run cap: drafts still allowed this run. Decremented on every model call, accepted or not. */
  budget: { remaining: number };
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
}

type DraftInput = Pick<NormalisedScheme, "title" | "category" | "fields">;

const TOKEN_URL = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";

const INSTRUCTION = [
  "You write a short plain-language summary of an Indian government scheme for a public website, in English and in Hindi.",
  "Use only the facts in the record you are given. Do not add any number, amount, date or percentage that is not in the record.",
  "Describe the scheme in the third person. Never tell the reader they are eligible, qualify, or will get anything, and never promise an outcome.",
  `Write two to four sentences, at most ${MAX_SUMMARY_CHARS} characters, in each language.`,
  "summary_en is in English only. summary_hi says the same in simple everyday Hindi in Devanagari script, with digits 0-9, and keeps the scheme's name as the record writes it.",
].join(" ");

/** The record's own text, which the draft is checked against. */
export function sourceText(record: DraftInput): string {
  const parts: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === "string" || typeof v === "number") parts.push(String(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk([record.title, record.category, record.fields]);
  return parts.join("\n");
}

export async function draftSummary(record: DraftInput, opts: DraftOptions): Promise<DraftResult> {
  const env = opts.env ?? process.env;
  const project = env.VERTEX_PROJECT, location = env.VERTEX_LOCATION, model = env.VERTEX_MODEL;
  if (!project || !location || !model) return { rejected: "drafting not configured" };
  if (!(opts.budget.remaining > 0)) return { rejected: "per-run drafting cap reached" };
  opts.budget.remaining--;
  const doFetch = opts.fetch ?? fetch;
  try {
    const tokenRes = await doFetch(TOKEN_URL, { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(5_000) });
    if (!tokenRes.ok) return { rejected: `metadata token request failed: HTTP ${tokenRes.status}` };
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) return { rejected: "metadata server returned no token" };

    const host = location === "global" ? "aiplatform.googleapis.com" : `${location}-aiplatform.googleapis.com`;
    const url = `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${model}:generateContent`;
    const res = await doFetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCTION }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify({ title: record.title, category: record.category, fields: record.fields }) }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2048, // Devanagari takes several times more tokens than English
          responseMimeType: "application/json",
          responseSchema: { type: "OBJECT", properties: { summary_en: { type: "STRING" }, summary_hi: { type: "STRING" } }, required: ["summary_en", "summary_hi"] },
        },
      }),
    });
    if (!res.ok) return { rejected: `model request failed: HTTP ${res.status}` };
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return { rejected: "model returned no output" };
    const { summary_en: summary, summary_hi: hindi } = JSON.parse(text) as { summary_en?: unknown; summary_hi?: unknown };
    if (typeof summary !== "string") return { rejected: "output does not match the schema" };
    const source = sourceText(record);
    const reason = rejectReason(summary, source);
    if (reason) return { rejected: reason };
    const hiReason = typeof hindi === "string" ? rejectReason(hindi, source, "hi") : "no Hindi returned";
    return { summary_en: summary.trim(), ...(hiReason ? { hi_rejected: hiReason } : { summary_hi: (hindi as string).trim() }), ai_drafted: true };
  } catch (e) {
    return { rejected: `drafting failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}
