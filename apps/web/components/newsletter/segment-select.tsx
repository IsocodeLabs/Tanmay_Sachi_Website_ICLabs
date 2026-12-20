import { useTranslations } from "next-intl";
import { ENQUIRY_TYPES } from "@/lib/forms/enquiry";

/** The newsletter segment, in the words of the Contact form's "I am getting in touch about". */
export function SegmentSelect({ id, label, value }: { id: string; label: string; value?: string | null }) {
  const t = useTranslations("Newsletter");
  const types = useTranslations("EnquiryTypes");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name="segment" defaultValue={value ?? ""}>
        <option value="">{t("segmentNone")}</option>
        {ENQUIRY_TYPES.map(([v]) => (
          <option key={v} value={v}>{types(v)}</option>
        ))}
      </select>
    </div>
  );
}
