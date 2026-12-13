import type { Field } from "@/components/admin/content-form";
import type { BadgeVariant } from "@/components/ui/primitives";

export const STATUS_LABEL = { open: "Open", soon: "Opening soon", changed: "Changed", shut: "Shut" } as const;
export const STATUS_BADGE: Record<keyof typeof STATUS_LABEL, BadgeVariant> = { open: "open", soon: "soon", changed: "chg", shut: "shut" };

export const SCHEME_FIELDS: Field[] = [
  { name: "slug", label: "Web address", required: true, hint: "Lower-case letters, numbers and hyphens." },
  { name: "status", label: "Status", type: "select", options: Object.entries(STATUS_LABEL) },
  { name: "state", label: "State", hint: "A state code such as IN-MH, or central for a central scheme." },
  { name: "category", label: "Category" },
  {
    name: "women_relevance",
    label: "Women's relevance",
    type: "select",
    options: [["", "Not confirmed"], ["women_only", "Women only"], ["women_priority", "Women given priority"], ["general", "General"]],
    hint: "Set only after a person has confirmed it against the official page.",
  },
  { name: "source_name", label: "Source name", hint: "The official provider, e.g. the ministry's portal." },
  { name: "source_url", label: "Official page link" },
  { name: "licence", label: "Licence", hint: "For example: GODL-India." },
  { name: "fetched_at", label: "Fetched on", hint: "YYYY-MM-DD: when the details were taken from the source." },
  { name: "closes_on", label: "Closing date", hint: "YYYY-MM-DD: the last day to apply, from the official page. Leave empty if none is given. Subscribers are told when it is 7 days away." },
  { name: "fields", label: "Other details (JSON)", type: "textarea", rows: 4, hint: "Structured details as a JSON object. Leave {} if none." },
];

export const SCHEME_TRANSLATED: Field[] = [
  { name: "title", label: "Name", required: true },
  {
    name: "summary",
    label: "Plain-language summary",
    type: "textarea",
    rows: 4,
    hint: "Say who the scheme is for. Never tell the reader they are eligible or qualify; the database refuses it.",
  },
];

export const REVIEWABLE = ["title", "summary", "status", "state", "category", "women_relevance", "source_name", "source_url", "licence", "fetched_at", "closes_on", "fields"] as const;

const DAY = 86_400_000;

/** Commitment 4: age is derived from the verified date; reminder at 75 days, stale at 90. */
export function age(verifiedAt: string | null, now: number) {
  if (!verifiedAt) return { days: null, label: "Never verified", flag: "stale" as const };
  const days = Math.floor((now - Date.parse(verifiedAt)) / DAY);
  if (days >= 90) return { days, label: `${days} days: stale`, flag: "stale" as const };
  if (days >= 75) return { days, label: `${days} days: check soon`, flag: "due" as const };
  return { days, label: `${days} days`, flag: null };
}
