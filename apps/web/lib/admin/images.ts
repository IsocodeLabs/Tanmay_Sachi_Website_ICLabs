import { createHash } from "node:crypto";
import sharp from "sharp";

/*
 * Image handling for the media library (TDD §9.3, task 1 D4). Every upload is
 * sniffed from its bytes (not its name), re-encoded to WebP and stripped of
 * metadata, which removes EXIF GPS. Variants are made at publish time.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(["jpeg", "png", "webp", "avif", "heif"]); // sharp reports AVIF as heif
const MAX_EDGE = 2560;
export const VARIANT_WIDTHS = [480, 960, 1600] as const;

export type Processed = { bytes: Buffer; width: number; height: number; hash: string };

/** Returns the re-encoded image, or an error message for the editor. */
export async function processUpload(input: Buffer): Promise<Processed | { error: string }> {
  if (input.byteLength === 0) return { error: "Choose an image to upload." };
  if (input.byteLength > MAX_UPLOAD_BYTES) return { error: "The image must be 10 MB or smaller." };
  let format: string | undefined;
  try {
    format = (await sharp(input).metadata()).format;
  } catch {
    return { error: "That file is not an image we can read." };
  }
  if (!format || !ALLOWED.has(format)) return { error: "Upload a JPEG, PNG, WebP or AVIF image." };

  // rotate() applies the EXIF orientation; sharp drops all metadata unless asked to keep it.
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { bytes: data, width: info.width, height: info.height, hash: createHash("sha256").update(data).digest("hex") };
}

/** Content-addressed folder for the published files: media/ab/cd/<sha256>. */
export const publicPathFor = (hash: string) => `media/${hash.slice(0, 2)}/${hash.slice(2, 4)}/${hash}`;

/** Published widths no larger than the original, always at least one. */
export async function makeVariants(original: Buffer, width: number) {
  const widths = VARIANT_WIDTHS.filter((w) => w < width);
  const all = [...widths, Math.min(width, 1600 satisfies (typeof VARIANT_WIDTHS)[2])].filter((w, i, a) => a.indexOf(w) === i);
  return Promise.all(
    all.map(async (w) => ({ width: w, bytes: await sharp(original).resize({ width: w }).webp({ quality: 80 }).toBuffer() })),
  );
}
