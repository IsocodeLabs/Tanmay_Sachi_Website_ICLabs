import type { Field } from "@/components/admin/content-form";

export const HEALTH: Record<string, string> = { unknown: "Not run yet", healthy: "Healthy", degraded: "Degraded", failing: "Failing" };
export const RUN_STATUS: Record<string, string> = { running: "Running", succeeded: "Succeeded", failed: "Failed" };

/* The readers that exist in apps/worker/src/adapters. */
export const ADAPTERS = [
  ["pib", "PIB press releases"],
  ["ncw", "National Commission for Women: list of women's schemes"],
  ["wcd", "Ministry of Women and Child Development: three missions"],
  ["nbcfdc", "NBCFDC: loans for backward classes"],
  ["mudra", "MUDRA: small business loans"],
  ["nitiwep", "NITI Aayog WEP (not live: no permission for automated reading)"],
  ["myscheme", "myScheme (not live: needs written permission)"],
] as const;

const METHODS = [["feed", "Feed (RSS)"], ["api", "API"], ["html", "Web page"], ["manual", "Manual: never fetched"]] as const;
export const METHOD_KEYS = METHODS.map(([k]) => k);

export const sourceFields = (isNew: boolean): Field[] => [
  ...(isNew ? [{ name: "adapter_key", label: "Reader", type: "select", options: ADAPTERS, hint: "Each reader can be used once. It cannot be changed later." } as Field] : []),
  { name: "name", label: "Name", required: true, hint: "Shown to visitors as a source once it has synced." },
  { name: "base_url", label: "Address to read", required: true, hint: "Starts with https://" },
  { name: "access_method", label: "How it is read", type: "select", options: METHODS },
  { name: "licence", label: "Licence or reuse terms", required: true, hint: "Stored with every record. Write “none published” if the source states none." },
  { name: "crawl_policy", label: "Crawl policy (optional)", hint: "What the source says about automated reading. If it contains the word “disallow”, the source is never fetched." },
  { name: "is_enabled", label: "Switched on: read this source on every run", type: "checkbox" },
];

/** "20 fetched, 2 new": the run's counts that are not zero. */
export const countsText = (counts: unknown) =>
  Object.entries((counts ?? {}) as Record<string, number>).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k.replace("_", " ")}`).join(", ") || "nothing";

export const when = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "Never";
