import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { SlotShot } from "@/components/ui/slot-shot";
import { getGallery, type Locale } from "@/lib/content";

// Photo gallery: published images with consent on file (media_gallery_public, 0026).
// Design approval pending: house classes only; the empty state uses the mockup's
// art-direction placeholders, as every other photo slot does.

export const metadata: Metadata = { title: "Gallery", description: "Photographs from our work, published with the consent of the people in them." };

const GRID = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "18px" } as const;
const PLACEHOLDERS = [
  "A training session in progress, shot from the side of the room, faces turned to the trainer.",
  "Hands sorting documents for a scheme application, natural light.",
  "A woman outside her own shop, mid-conversation, not posed.",
];

export default async function GalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const images = await getGallery(locale);
  return (
    <>
      <div className="pagehead">
        <div className="wrap">
          <div className="crumb">
            <Link href="/">Home</Link> / Gallery
          </div>
          <h1 className="h-xl">Gallery</h1>
          <p className="lede" style={{ marginTop: "16px", maxWidth: "56ch" }}>
            Photographs from our work. Every one is published with the recorded consent of the people in it, and comes down if that consent is withdrawn.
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
                    <p>{note}</p>
                  </SlotShot>
                ))}
          </div>
          {!images.length && (
            <p className="small" style={{ marginTop: "18px" }}>
              No photographs are published yet.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
