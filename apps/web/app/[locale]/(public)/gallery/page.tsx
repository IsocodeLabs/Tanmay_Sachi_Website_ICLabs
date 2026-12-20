import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { staticMetadata } from "@/lib/page-metadata";
import { SlotShot } from "@/components/ui/slot-shot";
import { getGallery, type Locale } from "@/lib/content";

// Photo gallery: published images with consent on file (media_gallery_public, 0026).
// Design approval pending: house classes only; the empty state uses the mockup's
// art-direction placeholders, as every other photo slot does.

export const generateMetadata = staticMetadata("/gallery");

const GRID = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "18px" } as const;
const PLACEHOLDERS = [
  "A training session in progress, shot from the side of the room, faces turned to the trainer.",
  "Hands sorting documents for a scheme application, natural light.",
  "A woman outside her own shop, mid-conversation, not posed.",
];

export default async function GalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "GalleryPage" });
  const images = await getGallery(locale);
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">{t("home")}</Link> / {t("title")}
          </div>
          <h1 className="h-xl">{t("title")}</h1>
          <p className="lede" style={{ marginTop: "16px", maxWidth: "56ch" }}>
            {t("lede")}
          </p>
        </div>
      </div>
      <section className="tight">
        <div className="wrap">
          <div style={GRID}>
            {images.length
              ? images.map((img) => (
                  <div key={img.id}>
                    <SlotShot image={img} style={{ minHeight: "0" }} />
                    {img.caption && (
                      <p className="small" style={{ marginTop: "8px" }}>
                        {img.caption}
                      </p>
                    )}
                  </div>
                ))
              : PLACEHOLDERS.map((note) => (
                  <SlotShot key={note}>
                    <p lang="en">{note}</p>
                  </SlotShot>
                ))}
          </div>
          {!images.length && (
            <p className="small" style={{ marginTop: "18px" }}>
              {t("empty")}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
