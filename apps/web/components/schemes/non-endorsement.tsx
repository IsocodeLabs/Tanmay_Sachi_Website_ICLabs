import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

// TDD §8.10: one non-endorsement notice, shared by the scheme pages and the attributions page.
export async function NonEndorsement({ withLink = true }: { withLink?: boolean }) {
  const t = await getTranslations();
  return (
    <p className="small">
      {t("Schemes.nonEndorsement")}
      {withLink && (
        <>
          {" "}
          <Link href="/attributions" style={{ textDecoration: "underline" }}>{t("Shell.footer.attributions")}</Link>
        </>
      )}
    </p>
  );
}
