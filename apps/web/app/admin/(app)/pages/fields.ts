import type { Field } from "@/components/admin/content-form";
import { LEGAL_PAGES } from "@/components/legal/legal-page";

/** The site pages whose text is written here. A page with any other key would show nowhere. */
export const PAGE_KEYS = ["about", ...Object.keys(LEGAL_PAGES)];

export const PAGE_FIELDS: Field[] = [
  { name: "key", label: "Page", type: "select", required: true, options: [["", "Choose a page"], ...PAGE_KEYS.map((key) => [key, `/${key}`] as const)] },
];

export const PAGE_TRANSLATED: Field[] = [
  { name: "title", label: "Title", required: true },
  { name: "target_keyword", label: "Target keyword", hint: "The word or phrase people would search for, up to 100 characters. Never shown on the site; the content check below uses it." },
  { name: "body", label: "Body", type: "textarea", rows: 14, hint: "Plain text. Leave a blank line between paragraphs. Start each line with - for a list or 1. for steps, or split columns with | for a table. Start a paragraph with ## to make it a section heading." },
];
