import { expect, test, type Locator, type Page } from "@playwright/test";
import { projects } from "../src/content/projects";
import { skipBoot } from "./helpers";

/**
 * Independent check that opening and closing a project dialog does not move the page, measured
 * with plain reads before the click and after the close (no capture-phase helper). The hero panel
 * is paused first so its rows cannot move under the pointer.
 */
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

async function settle(page: Page) {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const y = await scrollY(page);
    if (y === last) return;
    last = y;
    await page.waitForTimeout(100);
  }
}

async function centre(page: Page, el: Locator) {
  await el.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
  await settle(page);
}

for (const opener of ["hero row", "far-down card"] as const) {
  for (const closer of ["Escape", "browser Back"] as const) {
    test(`scroll position survives open and ${closer} from a ${opener}`, async ({ page }) => {
      test.skip(test.info().project.name === "reduced-motion", "desktop and mobile only");
      await skipBoot(page);
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.locator("[data-sub-pause]").click();
      await expect(page.locator("[data-sub-pause]")).toHaveAttribute("aria-pressed", "true");
      await page.waitForTimeout(1000); // any in-flight row transition finishes

      const target =
        opener === "hero row"
          ? page.locator("a.sub-name").nth(1)
          : page.locator(`#project-${projects[projects.length - 1]!.slug}-card a.project-details`);
      await centre(page, target);
      // The card's reveal transition must be over: while it runs Playwright treats the link as
      // unstable and re-scrolls it before clicking (a runner-side move, not the dialog's).
      await page.waitForTimeout(1500);
      await settle(page);
      const before = await scrollY(page);
      if (opener === "far-down card") expect(before).toBeGreaterThan(500);
      await target.click();
      await expect(page.locator("dialog[open]")).toBeVisible();
      expect(Math.abs((await scrollY(page)) - before)).toBeLessThanOrEqual(2);
      if (closer === "Escape") await page.keyboard.press("Escape");
      else await page.goBack();
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await page.waitForTimeout(500);
      await settle(page);
      expect(Math.abs((await scrollY(page)) - before)).toBeLessThanOrEqual(2);
    });
  }
}
