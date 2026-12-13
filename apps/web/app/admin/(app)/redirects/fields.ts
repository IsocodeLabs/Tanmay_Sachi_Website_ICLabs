import type { Field } from "@/components/admin/content-form";

export const REDIRECT_FIELDS: Field[] = [
  { name: "from_path", label: "Old address", required: true, hint: "A path on this site without the language, for example /old-page. It covers English and Hindi, and wins over a page with the same address." },
  { name: "to_path", label: "New address", required: true, hint: "A path on this site, for example /schemes. Visitors keep their language." },
  {
    name: "status_code",
    label: "Type",
    type: "select",
    options: [["308", "308 Moved for good"], ["301", "301 Moved for good (older form)"], ["307", "307 For now"], ["302", "302 For now (older form)"]],
    hint: "Browsers remember a move for good, even after it is switched off. Use 307 if you are not sure.",
  },
  { name: "is_external", label: "Outside address: the new address is on another website, and I have checked it", type: "checkbox" },
];
