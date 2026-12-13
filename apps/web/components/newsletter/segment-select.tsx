import { useTranslations } from "next-intl";
import { ENQUIRY_TYPES } from "@/lib/forms/enquiry";

/** The newsletter segment, in the words of the Contact form's "I am getting in touch about". */
export function SegmentSelect({ id, label, value }: { id: string; label: string; value?: string | null }) {
  const t = useTranslations("Newsletter");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name="segment" defaultValue={value ?? ""}>
        <option value="">{t("segmentNone")}</option>
        {ENQUIRY_TYPES.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </div>
  );
}
