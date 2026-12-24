import { expect, test } from "@playwright/test";
import { ROUTES, WIDTHS } from "./routes";

// No horizontal scroll at any width from 360px (BUILD_GUIDE §4, PRD A8), one
// H1 per page (TDD §5.6), and the right chrome for the breakpoint.
for (const width of WIDTHS) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const route of ROUTES) {
      test(`${route} has no horizontal scroll and one h1`, async ({ page }) => {
        await page.goto(route);
        await page.evaluate(() => document.fonts.ready);
        const [scrollWidth, innerWidth] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          window.innerWidth,
        ]);
        expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
        // overflow-x:clip hides overflow from scrollWidth, so also look for any
        // visible element running past the viewport, outside scroll containers
        // (carousels, chip strips) and overflow:hidden boxes.
        const overflowing = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const clipped = (el: Element) => {
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
              if (getComputedStyle(p).overflowX !== "visible") return true;
            }
            return false;
          };
          return [...document.querySelectorAll("main *, header *, footer *, nav *")]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.right > vw + 1 && !clipped(el);
            })
            .map((el) => `${el.tagName.toLowerCase()}.${el.className}: ${(el.textContent ?? "").trim().slice(0, 40)}`)
            .slice(0, 5);
        });
        expect(overflowing).toEqual([]);
        await expect(page.locator("h1")).toHaveCount(1);
      });
    }

    test("shows the chrome for this breakpoint", async ({ page }) => {
      await page.goto("/en");
      const web = width >= 1000;
      await expect(page.locator(".webhead")).toBeVisible({ visible: web });
      await expect(page.locator(".mhead")).toBeVisible({ visible: !web });
      await expect(page.locator(".tabbar")).toBeVisible({ visible: !web });
      await expect(page.getByRole("banner")).toHaveCount(1);
    });
  });
}

test.describe("mobile interactions", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("drawer opens from the burger and closes on scrim and link tap", async ({ page }) => {
    await page.goto("/en");
    const drawer = page.locator("#drawer");
    await page.locator("#burger").click();
    await expect(drawer).toHaveClass(/open/);
    await drawer.click({ position: { x: 10, y: 10 } });
    await expect(drawer).not.toHaveClass(/open/);
    await page.locator("#burger").click();
    await drawer.getByRole("link", { name: "Knowledge base" }).click();
    await expect(page).toHaveURL(/\/knowledge$/);
    await expect(drawer).not.toHaveClass(/open/);
  });

  test("the menu takes the focus, keeps it, and gives it back", async ({ page }) => {
    await page.goto("/en");
    await page.locator("#burger").click();
    await expect(page.locator("#drawerClose")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator("#drawer a").last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#drawerClose")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#burger")).toBeFocused();
  });

  test("tab bar marks the current tab", async ({ page }) => {
    await page.goto("/en/schemes");
    await expect(page.locator(".tabbar a.on")).toHaveText(/Schemes/);
  });
});

test.describe("page interactions", () => {
  test("home ask box and its examples open the search results, never a sample answer", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByText("Illustrative response")).toHaveCount(0);
    await page.locator("#askq").fill("loan");
    await page.locator("#askq").press("Enter");
    await expect(page).toHaveURL(/\/en\/search\?q=loan$/);
    await page.goto("/en");
    await page.getByRole("link", { name: "Digital skills training near me" }).click();
    await expect(page).toHaveURL(/\/en\/search\?q=Digital/);
  });

  test("give amount updates the Funds line", async ({ page }) => {
    await page.goto("/en/give");
    await expect(page.locator("#what2")).toContainText("digital skills training support for one woman");
    await page.getByRole("button", { name: "₹10,000" }).click();
    await expect(page.locator("#what2")).toContainText("a full training batch of twelve");
    await expect(page.getByRole("button", { name: "₹10,000" })).toHaveAttribute("aria-pressed", "true");
  });

  test("an article's PDF link prints the article with its address, without the site around it", async ({ page }) => {
    await page.addInitScript(() => { window.print = () => document.body.setAttribute("data-printed", ""); });
    const path = "/en/knowledge/writing-a-project-report-a-bank-will-accept";
    await page.goto(path);
    await expect(page.locator(".print-only")).toBeHidden();
    await expect(async () => {
      await page.getByRole("button", { name: "Download as PDF" }).click();
      await expect(page.locator("body")).toHaveAttribute("data-printed", "", { timeout: 1000 });
    }).toPass();
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".print-only")).toContainText(path);
    await expect(page.locator(".sources")).toBeVisible();
    await expect(page.locator("#s1")).toHaveCSS("break-after", "avoid"); // a heading never ends a sheet
    for (const part of ["header", "footer", ".tabbar", ".toc", ".artbody form", ".arthead button"]) {
      for (const el of await page.locator(part).all()) await expect(el).toBeHidden();
    }
  });

  test("filter chips are single-select", async ({ page }) => {
    await page.goto("/en/schemes");
    const group = page.getByRole("group", { name: "Filter schemes" });
    await group.getByRole("button", { name: "Open now" }).click();
    await expect(group.locator('[aria-pressed="true"]')).toHaveText("Open now");
    await expect(group.locator('[aria-pressed="true"]')).toHaveCount(1);
  });
});

// The receipt pages need a database, so a stand-in goes where their document would be.
test("only the receipt prints, and all of it", async ({ page }) => {
  await page.goto("/en/privacy");
  await page.locator("main section").first().evaluate((section) => {
    section.insertAdjacentHTML("beforeend", '<article class="print-doc"><dl><div><dt>Receipt number</dt><dd>TEST/1</dd></div></dl></article>');
  });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-doc dd")).toBeVisible();
  const others = await page.evaluate(() => [...document.querySelectorAll("body *")]
    .filter((el) => el.checkVisibility() && !el.closest(".print-doc") && !el.querySelector(".print-doc")).length);
  expect(others).toBe(0);
});

// Safari before iOS 15.4 and Chrome before 81 do not say which button sent a form.
for (const old of [false, true]) {
  test(`the article answer is sent${old ? " by a browser that does not name the pressed button" : ""}`, async ({ page }) => {
    if (old) await page.addInitScript(() => { Object.defineProperty(SubmitEvent.prototype, "submitter", { get: () => undefined }); });
    await page.goto("/en/knowledge/writing-a-project-report-a-bank-will-accept");
    const sent = page.waitForRequest((r) => r.method() === "POST");
    await page.getByRole("button", { name: "Partly" }).click();
    const answers = (await sent).postData()!.match(/name="\w*answer"\s+(\w*)/g)!.map((part) => part.split(/\s+/)[1]);
    expect(answers[0]).toBe("partly");
  });
}
