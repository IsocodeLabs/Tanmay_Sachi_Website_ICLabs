import type { Field } from "@/components/admin/content-form";

/** The WhatsApp and SMS wordings of 0028's message_templates. Email wording is in the code. */
export const KEYS = [
  ["confirm", "Confirm sign-up"],
  ["scheme_opened", "Scheme opened"],
  ["scheme_changed", "Scheme changed"],
  ["scheme_closing", "Scheme closing soon"],
  ["scheme_shut", "Scheme closed"],
] as const;
export const CHANNELS = [["whatsapp", "WhatsApp"], ["sms", "SMS"]] as const;
export const LANGUAGES = [["en", "English"], ["hi", "Hindi"]] as const;
export const STATUSES = [["draft", "Draft"], ["submitted", "Submitted"], ["approved", "Approved"], ["rejected", "Rejected"]] as const;

export const TEMPLATE_FIELDS: Field[] = [
  { name: "key", label: "Message", type: "select", options: KEYS },
  { name: "channel", label: "Channel", type: "select", options: CHANNELS },
  { name: "language", label: "Language", type: "select", options: LANGUAGES },
  { name: "status", label: "Status", type: "select", options: STATUSES, hint: "Only an approved message is ever sent. Choose Approved once the provider has approved exactly this wording." },
  { name: "provider_ref", label: "Provider's name or ID", required: true, hint: "WhatsApp: the template name in WhatsApp Manager. SMS: the DLT template ID." },
  { name: "body", label: "Wording", type: "textarea", required: true, hint: "Copy the approved wording. Variables: {{title}}, {{closes_on}}, {{link}}, {{stop_link}}, in the same order as the approved template. The sign-up message must include {{link}}; every other message must include {{stop_link}}." },
];
