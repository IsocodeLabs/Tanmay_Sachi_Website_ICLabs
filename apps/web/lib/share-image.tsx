import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { isDrawable } from "@/lib/seo";

/*
 * The 1200×630 picture chat apps and social sites show for a shared link, in
 * the Approved Design's fonts and colours. assets/fonts holds TrueType copies of
 * public/fonts (the image library cannot read WOFF2); next.config copies these
 * files into the standalone server.
 */

const file = (name: string) => readFile(path.join(process.cwd(), name));
let assets: Promise<Buffer[]> | undefined;
const loadAssets = () =>
  (assets ??= Promise.all([
    file("assets/fonts/instrument-serif-normal-latin.ttf"),
    file("assets/fonts/inter-tight-normal-latin.ttf"),
    file("assets/fonts/inter-tight-normal-latin-ext.ttf"),
    file("public/brand/tanmaysaachi-lockup.png"),
  ]));

// English in every language, and so not in messages/: Hindi words could not be drawn. The first is the home page's headline.
const TEXT = { default: "Opportunity should not depend on where you’re born.", article: "Knowledge base", project: "Project", scheme: "Scheme" } as const;

/** An item's share image, or the site's when the item is missing or its title cannot be drawn. */
export async function shareImage(kind?: "article" | "project" | "scheme", title?: string | null) {
  const [serif, sans, sansExt, lockup] = await loadAssets();
  const own = kind && title && isDrawable(title) ? { kicker: TEXT[kind], title } : { kicker: null, title: TEXT.default };
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "64px 72px", background: "#FBF9F6", borderBottom: "16px solid #E8462E", color: "#16181A", fontFamily: "Serif, Sans, SansExt" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a web page */}
        <img alt="" src={`data:image/png;base64,${lockup!.toString("base64")}`} width={403} height={90} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          {own.kicker && <div style={{ fontFamily: "Sans", fontSize: 30, color: "#C6321F", marginBottom: 16 }}>{own.kicker}</div>}
          <div style={{ display: "block", lineClamp: 4, fontSize: own.title.length > 80 ? 60 : 80, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
            {own.title}
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Serif", data: serif! },
        { name: "Sans", data: sans! },
        { name: "SansExt", data: sansExt! },
      ],
      // The library's default keeps the picture for a year, so a corrected title would never show.
      headers: { "cache-control": "public, max-age=3600" },
    },
  );
}
