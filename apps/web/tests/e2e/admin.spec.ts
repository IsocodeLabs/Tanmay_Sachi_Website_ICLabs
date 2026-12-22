import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Admin shell (TDD §9.2, §12). These need no staff credentials: signed-in
// flows are checked against a local Supabase (supabase/README.md).

for (const path of ["/admin", "/admin/articles", "/admin/articles/new", "/admin/pages", "/admin/projects", "/admin/enquiries", "/admin/enquiries/export", "/admin/donations", "/admin/receipts", "/admin/receipts/10bd", "/admin/subscribers", "/admin/curated", "/admin/organisation", "/admin/content", "/admin/schemes", "/admin/schemes/new", "/admin/schemes/import", "/admin/schemes/review", "/admin/media", "/admin/media/new", "/admin/seo", "/admin/seo/edit", "/admin/sources", "/admin/links", "/admin/ranks", "/admin/message-templates", "/admin/users", "/admin/settings", "/admin/analytics", "/admin/subscribers/export", "/admin/redirects", "/admin/redirects/new", "/admin/redirects/import", "/admin/password"]) {
  test(`a visitor opening ${path} is sent to sign-in, not to a locale`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
}

for (const path of ["/admin/sign-in", "/admin/x.y"]) {
  test(`${path} is never indexed or cached and carries a nonce CSP`, async ({ request }) => {
    const res = await request.get(path);
    const headers = res.headers();
    expect(headers["x-robots-tag"]).toBe("noindex, nofollow");
    expect(headers["cache-control"]).toContain("no-store");
    expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  });
}

test("a forgotten password starts at sign-in, and a wrong address is explained at its field", async ({ page }) => {
  await page.goto("/admin/sign-in");
  await page.getByRole("link", { name: "Forgotten your password?" }).click();
  await expect(page).toHaveURL(/\/admin\/forgot-password$/);
  const email = page.getByLabel("Email");
  await email.fill("staff");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(email).toHaveAccessibleDescription(/Enter an email address/);
  await expect(email).toBeFocused();
  await expect(email).toHaveValue("staff");
});

test("no public page links to the admin", async ({ page }) => {
  for (const route of ["/en", "/hi", "/en/contact"]) {
    await page.goto(route);
    await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
  }
});

for (const route of ["/admin/sign-in", "/admin/no-access", "/admin/forgot-password", "/admin/email-link"]) {
  test(`${route} has no serious accessibility violations`, async ({ page }) => {
    await page.goto(route);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);
  });
}
