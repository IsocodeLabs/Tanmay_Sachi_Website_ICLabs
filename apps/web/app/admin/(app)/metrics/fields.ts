import type { Field } from "@/components/admin/content-form";
import { METRICS } from "@/lib/content/queries";

export const METRIC_FIELDS: Field[] = [
  // shortcut: the four keys are proposed; the Foundation must still OK them (content map GAP 9).
  { name: "key", label: "Figure", type: "select", options: METRICS.map(([key, label]) => [key, label] as const), hint: "One record per figure on the home page." },
  { name: "value", label: "Value", inputMode: "decimal", hint: "Leave empty until the figure is checked; the site shows — meanwhile." },
  { name: "unit", label: "Unit", hint: "Optional, for example %." },
  { name: "source_name", label: "Source", hint: "Where the figure comes from, for example an annual report." },
  { name: "source_url", label: "Source web address", hint: "Starts with https://." },
  { name: "verified", label: "I have checked this figure against its source", type: "checkbox" },
  { name: "is_published", label: "Show on the site", type: "checkbox" },
];

export const METRIC_TRANSLATED: Field[] = [{ name: "label", label: "Label", hint: "Optional; the home page's own wording is used when empty." }];
