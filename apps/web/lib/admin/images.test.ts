import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { makeVariants, processUpload, publicPathFor } from "./images.ts";

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 90 } } }).png().toBuffer();

test("re-encodes to WebP, keeps size, drops metadata", async () => {
  const withExif = await sharp(await png(40, 30)).withExif({ IFD0: { Copyright: "test" } }).jpeg().toBuffer();
  const out = await processUpload(withExif);
  assert.ok(!("error" in out));
  assert.equal(out.width, 40);
  assert.equal(out.height, 30);
  const meta = await sharp(out.bytes).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.exif, undefined);
  assert.match(out.hash, /^[0-9a-f]{64}$/);
});

test("refuses what is not an allowed image, by content not name", async () => {
  assert.ok("error" in (await processUpload(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))));
  assert.ok("error" in (await processUpload(Buffer.from("plain text"))));
  assert.ok("error" in (await processUpload(Buffer.alloc(0))));
});

test("caps the long edge at 2560", async () => {
  const out = await processUpload(await png(3000, 1000));
  assert.ok(!("error" in out));
  assert.equal(out.width, 2560);
});

test("variants never upscale", async () => {
  const small = await makeVariants(await png(300, 200), 300);
  assert.deepEqual(small.map((v) => v.width), [300]);
  const big = await makeVariants(await png(2000, 1000), 2000);
  assert.deepEqual(big.map((v) => v.width), [480, 960, 1600]);
});

test("content-addressed path", () => {
  assert.equal(publicPathFor("abcdef" + "0".repeat(58)), `media/ab/cd/abcdef${"0".repeat(58)}`);
});
