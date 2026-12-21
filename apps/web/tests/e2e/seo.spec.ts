import { expect, test } from "@playwright/test";

// What search engines and chat apps read from a page (TDD §10.6).
for (const path of ["/en", "/en/about", "/en/knowledge/writing-a-project-report-a-bank-will-accept"]) {
  test(`${path} names itself, its share image loads, and its structured data parses`, async ({ page, request }) => {
    await page.goto(path);
    const meta = (selector: string, attribute = "content") => page.locator(selector).getAttribute(attribute);
    expect(new URL((await meta('link[rel="canonical"]', "href"))!).pathname).toBe(path);
    expect(await meta('meta[property="og:title"]')).toBeTruthy();
    expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    const image = new URL((await meta('meta[property="og:image"]'))!);
    const res = await request.get(image.pathname + image.search);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    for (const text of await page.locator('script[type="application/ld+json"]').allTextContents()) {
      expect(JSON.parse(text)["@context"]).toBe("https://schema.org");
    }
  });
}

// Firebase Hosting would keep a page past a deployment, an edit or a withdrawn picture (next.config.ts).
test("no shared cache may keep a page; share images and scripts may be kept", async ({ request }) => {
  const cache = async (path: string) => (await request.get(path)).headers()["cache-control"];
  for (const path of ["/en", "/hi/about", "/en/give"]) {
    expect(await cache(path), path).toContain("no-store");
    expect(await cache(path), path).not.toContain("s-maxage");
  }
  expect(await cache("/en/opengraph-image")).toContain("max-age=3600");
  expect(await cache("/fonts/inter-tight-rupee.woff2")).toContain("max-age=604800");
  // Asked for during a deployment, a new font would otherwise stay "not found" for a week.
  expect(await cache("/fonts/not-there.woff2")).toContain("no-store");
});

test("the health address says the database cannot be reached when there is none", async ({ request }) => {
  const res = await request.get("/api/health");
  expect([200, 503]).toContain(res.status());
  expect(await res.text()).toBe(res.ok() ? "ok" : "database unreachable");
  expect(res.headers()["cache-control"]).toBe("no-store");
});
