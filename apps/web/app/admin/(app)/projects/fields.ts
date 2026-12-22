import type { Field } from "@/components/admin/content-form";

export function projectFields(pillars: Array<{ id: string; title: string }>): Field[] {
  return [
    { name: "slug", label: "Web address", required: true, hint: "Appears as /projects/web-address." },
    { name: "pillar_id", label: "Pillar", type: "select", options: [["", "None"], ...pillars.map((p) => [p.id, p.title] as const)] },
    { name: "status", label: "Status", type: "select", options: [["upcoming", "Upcoming"], ["active", "Active"], ["completed", "Completed"]] },
    { name: "progress_percent", label: "Progress (%)", inputMode: "numeric" },
    { name: "location", label: "Location" },
    { name: "state", label: "State" },
    { name: "district", label: "District" },
    { name: "participants", label: "Participants", inputMode: "numeric" },
    { name: "start_date", label: "Start date", hint: "As YYYY-MM-DD." },
    { name: "delivery_partner", label: "Delivery partner" },
    { name: "show_raised", label: "Show the amount raised to visitors", type: "checkbox", hint: "Only the total is shown, never individual gifts." },
    { name: "is_featured", label: "Featured: first on the Projects page, and shown on the home page", type: "checkbox" },
  ];
}

export const PROJECT_TRANSLATED: Field[] = [
  { name: "title", label: "Title", required: true },
  { name: "summary", label: "Summary", type: "textarea", rows: 3 },
  { name: "body", label: "The problem", type: "textarea", rows: 10, hint: "Plain text. Leave a blank line between paragraphs." },
  { name: "plan", label: "What we will do", type: "textarea", rows: 6, hint: "The steps, in plain text. Leave a blank line between paragraphs." },
  { name: "unknowns", label: "What we do not know yet", type: "textarea", rows: 3 },
  { name: "community", label: "Community" },
  { name: "measures", label: "What we will measure", type: "textarea", rows: 4, hint: "One per line, in the same order in both languages." },
  { name: "outcomes", label: "Outcomes (needed to publish a completed project)", type: "textarea", rows: 3 },
  { name: "utilisation", label: "How the money was used (needed to publish a completed project)", type: "textarea", rows: 3 },
  { name: "shortfall_note", label: "Shortfall note (needed to publish a completed project)", type: "textarea", rows: 3 },
];
