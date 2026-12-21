import { expect, test } from "@playwright/test";

// First visit without photos: under roughly 400 KB (TDD §13). Hindi pages are the heaviest, they carry one more font.
for (const path of ["/hi", "/hi/schemes", "/en/contact"]) {
  test(`${path} stays within the page weight budget`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium reports sizes as sent");
    test.skip(!process.env.CI && !process.env.BUILT, "the development server sends unpacked files");
    const sizes: Promise<number>[] = [];
    page.on("requestfinished", (r) => {
      if (r.resourceType() !== "image" && !r.url().includes("_rsc=")) sizes.push(r.sizes().then((s) => s.responseBodySize));
    });
    await page.goto(path, { waitUntil: "networkidle" });
    const kb = (await Promise.all(sizes)).reduce((a, b) => a + b, 0) / 1024;
    expect(kb).toBeGreaterThan(100); // sizes were really reported
    expect(kb).toBeLessThan(410);
  });
}
