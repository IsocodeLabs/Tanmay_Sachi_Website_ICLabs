import type { Field } from "@/components/admin/content-form";

// Every kind documents_kind_check allows (0016, 0045).
export const KINDS = [
  ["annual_report", "Annual report"],
  ["audited_accounts", "Audited accounts"],
  ["utilisation_statement", "Utilisation statement"],
  ["income_tax_filing", "Income tax filing"],
  ["policy", "Policy"],
  ["registration", "Registration"],
  ["organisation_profile", "Organisation profile (linked on the Partner page)"],
  ["other", "Other"],
] as const;

export function documentFields(hasFile: boolean): Field[] {
  return [
    { name: "kind", label: "Kind", type: "select", options: KINDS },
    { name: "period", label: "Period", hint: "For example: FY 2025-26." },
    { name: "file", label: hasFile ? "Replace the PDF" : "PDF", type: "file", accept: "application/pdf", hint: hasFile ? "A PDF is attached. Choose another only to replace it." : "A PDF, 10 MB or smaller." },
    { name: "is_published", label: "Show on the site", type: "checkbox", hint: "Needs a PDF. The organisation profile is linked on the Partner page; reports, filings and policies are listed on the Accountability page." },
  ];
}

export const DOCUMENT_TRANSLATED: Field[] = [{ name: "title", label: "Title", required: true }];
