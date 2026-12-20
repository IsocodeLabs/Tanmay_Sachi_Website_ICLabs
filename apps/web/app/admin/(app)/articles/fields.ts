import type { Field } from "@/components/admin/content-form";

export const ARTICLE_FIELDS: Field[] = [
  { name: "slug", label: "Web address", required: true, hint: "Appears as /knowledge/web-address. Lower-case letters, numbers and hyphens." },
  { name: "kind", label: "Kind", type: "select", options: [["guide", "Guide"], ["research", "Research"], ["field_note", "Field note"], ["method_note", "Method note"], ["data_note", "Data note"]] },
  { name: "read_minutes", label: "Reading time (minutes)", inputMode: "numeric" },
  { name: "related_schemes", label: "Related schemes", hint: "Scheme web addresses (the part after /schemes/), separated by commas, in the order to show them. Only published schemes appear on the site." },
  { name: "sources", label: "Sources and further reading", type: "textarea", rows: 4, hint: "One per line: title | web address | date. The date (YYYY-MM-DD) is optional. Shown under the article in every language." },
];

export const ARTICLE_TRANSLATED: Field[] = [
  { name: "title", label: "Title", required: true },
  { name: "summary", label: "Summary", type: "textarea", rows: 3 },
  { name: "target_keyword", label: "Target keyword", hint: "The word or phrase people would search for, up to 100 characters. Never shown on the site; the content check below uses it." },
  { name: "topic", label: "Topic", hint: "A short tag, for example the subject area." },
  { name: "side_note", label: "Side note", hint: "A short line shown beside the title in the library." },
  { name: "body", label: "Body", type: "textarea", rows: 12, hint: "Plain text. Leave a blank line between paragraphs. Start each line with - for a list or 1. for steps, or split columns with | for a table. Start a paragraph with ## to make it a section heading; the headings become the contents list." },
];
