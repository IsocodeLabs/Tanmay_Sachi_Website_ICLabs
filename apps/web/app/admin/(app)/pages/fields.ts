import type { Field } from "@/components/admin/content-form";

export const PAGE_FIELDS: Field[] = [
  { name: "key", label: "Page", required: true, hint: "Its web address, for example about, privacy or refund-policy." },
];

export const PAGE_TRANSLATED: Field[] = [
  { name: "title", label: "Title", required: true },
  { name: "target_keyword", label: "Target keyword", hint: "The word or phrase people would search for, up to 100 characters. Never shown on the site; the content check below uses it." },
  { name: "body", label: "Body", type: "textarea", rows: 14, hint: "Plain text. Leave a blank line between paragraphs. Start each line with - for a list or 1. for steps, or split columns with | for a table. Start a paragraph with ## to make it a section heading." },
];
