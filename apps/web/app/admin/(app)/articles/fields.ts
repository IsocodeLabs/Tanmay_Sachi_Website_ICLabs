import type { Field } from "@/components/admin/content-form";

export const ARTICLE_FIELDS: Field[] = [
  { name: "slug", label: "Web address", required: true, hint: "Appears as /knowledge/web-address. Lower-case letters, numbers and hyphens." },
  { name: "kind", label: "Kind", type: "select", options: [["guide", "Guide"], ["research", "Research"], ["field_note", "Field note"]] },
  { name: "read_minutes", label: "Reading time (minutes)", inputMode: "numeric" },
];

export const ARTICLE_TRANSLATED: Field[] = [
  { name: "title", label: "Title", required: true },
  { name: "summary", label: "Summary", type: "textarea", rows: 3 },
  { name: "body", label: "Body", type: "textarea", rows: 12, hint: "Plain text. Leave a blank line between paragraphs." },
];
