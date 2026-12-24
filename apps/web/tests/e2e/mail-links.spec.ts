import { expect, test } from "@playwright/test";

// The buttons behind the links in our mail, pressed before the scripts load.
test.use({ javaScriptEnabled: false });

const TOKEN = "A".repeat(43);

for (const path of ["/en/newsletter/confirm", "/en/unsubscribe"]) {
  test(`${path} answers without scripts`, async ({ page }) => {
    await page.goto(`${path}?token=${TOKEN}`);
    await page.locator("main form button[type=submit]").first().click();
    await expect(page).toHaveURL(/done=no/);
  });
}
