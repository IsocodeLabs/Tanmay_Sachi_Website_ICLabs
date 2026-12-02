import type { Field } from "@/components/admin/content-form";

export function projectFields(pillars: Array<{ id: string; title: string }>): Field[] {
  return [
    { name: "slug", label: "Web address", required: true, hint: "Appears as /projects/web-address." },
    { name: "pillar_id", label: "Pillar", type: "select", options: [["", "None"], ...pillars.map((p) => [p.id, p.title] as const)] },
    { name: "status", label: "Status", type: "select", options: [["upcoming", "Upcoming"], ["active", "Active"], ["completed", "Completed"]] },
    { name: "progress_percent", label: "Progress (%)", inputMode: "numeric" },
    { name: "location", label: "Location" },
    { name: "is_featured", label: "Featured on the Projects page", type: "checkbox" },
  ];
}

export const PROJECT_TRANSLATED: Field[] = [
  { name: "title", label: "Title", required: true },
  { name: "summary", label: "Summary", type: "textarea", rows: 3 },
  { name: "body", label: "Body", type: "textarea", rows: 10, hint: "Plain text. Leave a blank line between paragraphs." },
  { name: "unknowns", label: "What we do not know yet", type: "textarea", rows: 3 },
  { name: "outcomes", label: "Outcomes (needed to publish a completed project)", type: "textarea", rows: 3 },
  { name: "utilisation", label: "How the money was used (needed to publish a completed project)", type: "textarea", rows: 3 },
  { name: "shortfall_note", label: "Shortfall note (needed to publish a completed project)", type: "textarea", rows: 3 },
];
