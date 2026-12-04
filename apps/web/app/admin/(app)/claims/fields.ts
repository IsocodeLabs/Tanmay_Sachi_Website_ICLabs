import type { Field } from "@/components/admin/content-form";

export const CLAIM_FIELDS: Field[] = [
  { name: "position", label: "Order", inputMode: "numeric", hint: "Lower numbers come first." },
  { name: "expected_by", label: "Expected by", hint: "When we expect to know, as YYYY-MM-DD. Optional." },
  { name: "is_published", label: "Show on the Accountability page", type: "checkbox" },
];

export const CLAIM_TRANSLATED: Field[] = [
  { name: "claim", label: "What we have not proven", type: "textarea", rows: 2, required: true },
  { name: "why", label: "Why not yet", type: "textarea", rows: 3 },
];
