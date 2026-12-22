import { expect, test } from "@playwright/test";

// Bilingual framework (Agreement cl. 3.2, TDD §5.2).
test.describe("locale routing", () => {
  test("/ and unprefixed addresses go to English", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await page.goto("/work");
    await expect(page).toHaveURL(/\/en\/work$/);
  });

  test("unknown addresses show the 404 page inside the site", async ({ page }) => {
    const res = await page.goto("/en/no-such-page");
    expect(res?.status()).toBe(404);
    await expect(page.locator("h1")).toHaveText("We couldn't find that page.");
    await expect(page).toHaveTitle("Page not found · Tanmaysaachi");
    await expect(page.locator("footer")).toBeVisible();
    for (const path of ["/hi/no-such-page", "/en/schemes/no-such-scheme", "/en/knowledge/no-such-article"]) {
      expect((await page.goto(path))?.status()).toBe(404);
      await expect(page).toHaveTitle(path.startsWith("/hi") ? "पेज नहीं मिला · Tanmaysaachi" : "Page not found · Tanmaysaachi");
    }
  });
});

test("an address with a dot where the language belongs is not found, at any depth", async ({ request }) => {
  for (const path of ["/ads.txt", "/a.b/projects", "/a.b/projects/featured", "/a.b/work/womens-economic-independence", "/a.b/schemes/x", "/a.b/knowledge/writing-a-project-report-a-bank-will-accept"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test.describe("English pages", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("are English, show no fallback notice and offer Hindi", async ({ page }) => {
    await page.goto("/en/work");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".langnote")).toHaveCount(0);
    const pill = page.locator(".webhead a.lang");
    await expect(pill).toHaveText("हिंदी");
    await expect(pill.locator("span")).toHaveAttribute("lang", "hi");
    await pill.click();
    await expect(page).toHaveURL(/\/hi\/work$/);
  });
});

test.describe("Hindi pages", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("show Hindi without a draft or fallback notice", async ({ page }) => {
    await page.goto("/hi/work");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.locator("#app")).not.toHaveAttribute("lang", "en");
    await expect(page.locator(".langnote")).toHaveCount(0);
    await expect(page.locator("h1")).toHaveText(/[\u0900-\u097F]/);
  });

  test("are not offered to search engines outside live", async ({ page }) => {
    await page.goto("/hi/work");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("keep navigation in Hindi and switch back to English", async ({ page }) => {
    await page.goto("/hi/work");
    await expect(page.locator('.webnav a[href="/hi/projects"]')).toHaveText("प्रोजेक्ट");
    const pill = page.locator(".webhead a.lang");
    await expect(pill).toHaveText("English");
    await pill.click();
    await expect(page).toHaveURL(/\/en\/work$/);
  });
});

test.describe("mobile switch", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("shows the short language names", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator(".mtop a.lang")).toHaveText("हिं");
    await page.goto("/hi");
    await expect(page.locator(".mtop a.lang")).toHaveText("EN");
  });
});
