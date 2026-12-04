import type { Parsed } from "./types.ts";

/** Collapse whitespace so formatting changes at the source are not reported as changes (TDD §8.4). */
export function clean(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
}

/** Matches the slug check on public.schemes. */
export function slugify(v: string): string {
  return v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}

// shortcut: ISO 3166-2:IN codes as revised in 2020/2023 (DH, LA, CG, OD, TS, UK); confirm against the codes staff use before live runs.
const STATES: Record<string, string> = {
  "andaman and nicobar islands": "IN-AN", "andhra pradesh": "IN-AP", "arunachal pradesh": "IN-AR", "assam": "IN-AS",
  "bihar": "IN-BR", "chandigarh": "IN-CH", "chhattisgarh": "IN-CG",
  "dadra and nagar haveli and daman and diu": "IN-DH", "delhi": "IN-DL", "goa": "IN-GA", "gujarat": "IN-GJ",
  "haryana": "IN-HR", "himachal pradesh": "IN-HP", "jammu and kashmir": "IN-JK", "jharkhand": "IN-JH",
  "karnataka": "IN-KA", "kerala": "IN-KL", "ladakh": "IN-LA", "lakshadweep": "IN-LD", "madhya pradesh": "IN-MP",
  "maharashtra": "IN-MH", "manipur": "IN-MN", "meghalaya": "IN-ML", "mizoram": "IN-MZ", "nagaland": "IN-NL",
  "odisha": "IN-OD", "puducherry": "IN-PY", "punjab": "IN-PB", "rajasthan": "IN-RJ", "sikkim": "IN-SK",
  "tamil nadu": "IN-TN", "telangana": "IN-TS", "tripura": "IN-TR", "uttar pradesh": "IN-UP", "uttarakhand": "IN-UK",
  "west bengal": "IN-WB",
};

/** A state name to 'central' or its code; throws on a name we do not know rather than guessing. */
export function stateCode(name: unknown): string {
  const n = clean(name).toLowerCase().replace(/&/g, "and").replace(/^nct of /, "");
  if (!n || n === "central" || n === "all india" || n === "india") return "central";
  const code = STATES[n];
  if (!code) throw new Error(`unknown state "${clean(name)}"`);
  return code;
}

/** Normalise every item, keeping going past a bad one and reporting it. */
export function normaliseAll<I, T>(items: I[], fn: (item: I) => T): Parsed<T> {
  const out: Parsed<T> = { records: [], errors: [] };
  items.forEach((item, i) => {
    try {
      out.records.push(fn(item));
    } catch (e) {
      out.errors.push(`item ${i}: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
  return out;
}

export function required(v: unknown, name: string): string {
  const s = clean(v);
  if (!s) throw new Error(`missing ${name}`);
  return s;
}

/** Only http(s) links reach the review queue. */
export function link(v: unknown, name: string): string {
  const s = required(v, name);
  const u = new URL(s);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(`${name} is not a web link`);
  return u.href;
}
