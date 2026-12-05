import type { ComponentProps } from "react";
import type { SlotImage } from "@/lib/content";
import { supabaseConfig } from "@/lib/supabase/public";
import { Shot } from "./primitives";

/** A design photo slot: the published image when there is one (GAP 1), else the mockup's placeholder (children). Server only. */
export function SlotShot({ image, children, style, ...rest }: ComponentProps<typeof Shot> & { image?: SlotImage }) {
  const base = supabaseConfig()?.url;
  if (!image || !base) return <Shot style={style} {...rest}>{children}</Shot>;
  const widths = Object.keys(image.variants).map(Number).sort((a, b) => a - b);
  const src = (w: number) => `${base}/storage/v1/object/public/media-public/${image.variants[w]}`;
  return (
    <Shot style={{ ...style, padding: 0 }} {...rest}>
      {/* eslint-disable-next-line @next/next/no-img-element -- next.config has images unoptimized; variants are pre-sized */}
      <img
        src={src(widths[widths.length - 1]!)}
        srcSet={widths.map((w) => `${src(w)} ${w}w`).join(", ")}
        sizes="(max-width: 900px) 100vw, 50vw"
        alt={image.alt}
        width={image.width ?? undefined}
        height={image.height ?? undefined}
        style={{ alignSelf: "stretch", width: "100%", height: "auto", objectFit: "cover" }}
      />
    </Shot>
  );
}
