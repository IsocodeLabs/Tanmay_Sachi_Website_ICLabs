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
