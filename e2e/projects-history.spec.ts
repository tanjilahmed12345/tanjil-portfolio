import { expect, test, type Locator, type Page } from "@playwright/test";
import { projects } from "../src/content/projects";
import { clickRecordingScroll, skipBoot } from "./helpers";

const dialog = (page: Page) => page.locator("dialog[open]");
const project = () => test.info().project.name;
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
const detailsLink = (page: Page, slug: string) =>
  page.locator(`#project-${slug}-card a.project-details`);

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

/**
 * Load a URL and wait until the page is interactive: the delegated click handler only exists after
 * hydration (before it a Details link is a plain anchor), and a deep link smooth-scrolls to its
 * card for about a second.
 */
async function gotoReady(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator("#projects .project-filter")).toBeVisible();
  await page.waitForLoadState("networkidle");
  if (url.includes("#project-")) await expect.poll(() => scrollY(page)).toBeGreaterThan(0);
  await stable(page);
}

/**
 * Put the opener mid-viewport and hover it. Playwright re-scrolls a target it finds partly covered
 * (sticky bars) or near an edge before clicking, which would move the page after we measured it.
 */
async function prepare(page: Page, opener: Locator) {
  await opener.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await stable(page);
  await opener.hover();
}

/** Wait for any smooth scroll (the page uses scroll-behavior: smooth) to come to rest. */
async function stable(page: Page) {
  let last = -1;
  let same = 0;
  for (let i = 0; i < 60 && same < 3; i++) {
    const y = await scrollY(page);
    same = y === last ? same + 1 : 0;
    last = y;
    await page.waitForTimeout(100);
  }
}

async function inViewport(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  });
}

type Closer = "Escape" | "close button" | "backdrop" | "browser Back";

async function close(page: Page, how: Closer) {
  if (how === "Escape") await page.keyboard.press("Escape");
  else if (how === "close button")
    await page.getByRole("button", { name: "Close project details" }).click();
  else if (how === "backdrop") await page.mouse.click(4, 4);
  else await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
}

const closers: Closer[] = ["Escape", "close button", "backdrop", "browser Back"];

/** Everything a close must leave exactly as the open found it. */
async function expectRestored(
  page: Page,
  before: { y: number; url: string },
  opener: Locator,
  { openerSurvives = true }: { openerSurvives?: boolean } = {},
) {
  // The browser and router can still act ~100ms after a Back; check now and again once settled.
  for (const wait of [0, 350]) {
    if (wait) await page.waitForTimeout(wait);
    expect(Math.abs((await scrollY(page)) - before.y)).toBeLessThanOrEqual(2);
    expect(page.url()).toBe(before.url);
  }
  if (openerSurvives) {
    await expect(opener).toBeFocused();
    expect(await inViewport(opener)).toBe(true);
  } else {
    // The control rotated away while the dialog was open: focus goes to a real element, never <body>.
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
  }
}

test.describe("projects: closing the dialog keeps the page where it was opened from", () => {
  for (const how of closers) {
    test(`far down the grid (GreySheet), closed by ${how}`, async ({ page }) => {
      test.skip(
        how === "backdrop" && project() === "mobile",
        "the full-screen sheet has no backdrop",
      );
      await gotoReady(page, "/");
      const link = detailsLink(page, "greysheet");
      await link.scrollIntoViewIfNeeded();
      // Centre the card so there is room above and below it.
      await page.evaluate(() =>
        document
          .querySelector("#project-greysheet-card")
          ?.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await prepare(page, link);
      await stable(page);
      const before = { y: await scrollY(page), url: page.url() };
      expect(before.y).toBeGreaterThan(1500); // really far from the Projects section top
      before.y = (await clickRecordingScroll(page, link)).y;
      await expect(dialog(page)).toBeVisible();
      expect(new URL(page.url()).hash).toBe("#project-greysheet");
      await close(page, how);
      await expectRestored(page, before, link);
    });
  }

  test("from a hero submission row (Esc), URL and scroll are unchanged", async ({ page }) => {
    await gotoReady(page, "/");
    const row = page.locator("a.sub-name").first();
    await row.scrollIntoViewIfNeeded();
    await prepare(page, row);
    await stable(page);
    const before = { y: await scrollY(page), url: page.url() };
    before.y = (await clickRecordingScroll(page, row)).y;
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    // The panel keeps rotating behind the dialog, so the row may be gone by now.
    await expectRestored(page, before, row, { openerSurvives: false });
  });

  test("from a hero submission row closed by browser Back", async ({ page }) => {
    await gotoReady(page, "/");
    const row = page.locator("a.sub-name").first();
    await row.scrollIntoViewIfNeeded();
    await prepare(page, row);
    await stable(page);
    const before = { y: await scrollY(page), url: page.url() };
    before.y = (await clickRecordingScroll(page, row)).y;
    await expect(dialog(page)).toBeVisible();
    await page.goBack();
    await expect(dialog(page)).toHaveCount(0);
    await expectRestored(page, before, row, { openerSurvives: false });
  });

  for (const how of ["Escape", "browser Back"] as const) {
    test(`from an Experience chip, closed by ${how}`, async ({ page }) => {
      await gotoReady(page, "/");
      const chip = page.locator("#experience a.exp-chip", { hasText: "OneSuite" }).first();
      await page.evaluate(() =>
        document
          .querySelector("#experience a.exp-chip")
          ?.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await chip.scrollIntoViewIfNeeded();
      await prepare(page, chip);
      await stable(page);
      const before = { y: await scrollY(page), url: page.url() };
      expect(before.y).toBeGreaterThan(500);
      before.y = (await clickRecordingScroll(page, chip)).y;
      await expect(dialog(page)).toBeVisible();
      await close(page, how);
      await expectRestored(page, before, chip);
    });
  }

  test("opening from a page that already has a hash returns to that hash", async ({ page }) => {
    await gotoReady(page, "/#about");
    const link = detailsLink(page, "moneypilot");
    await link.scrollIntoViewIfNeeded();
    await prepare(page, link);
    await stable(page);
    const before = { y: await scrollY(page), url: page.url() };
    expect(new URL(before.url).hash).toBe("#about");
    before.y = (await clickRecordingScroll(page, link)).y;
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expectRestored(page, before, link);
  });

  test("Back closes, Forward reopens, and Back again closes without drifting", async ({ page }) => {
    await gotoReady(page, "/");
    const link = detailsLink(page, "sunnah-cure");
    await link.scrollIntoViewIfNeeded();
    await prepare(page, link);
    await stable(page);
    const before = { y: await scrollY(page), url: page.url() };
    before.y = (await clickRecordingScroll(page, link)).y;
    await expect(dialog(page)).toBeVisible();
    await page.goBack();
    await expect(dialog(page)).toHaveCount(0);
    await page.goForward();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).locator("h3")).toHaveText(
      projects.find((p) => p.slug === "sunnah-cure")!.name,
    );
    await page.goBack();
    await expect(dialog(page)).toHaveCount(0);
    // Forward re-opened it with no invoker, so focus falls back to the Projects title.
    await expectRestored(page, before, link, { openerSurvives: false });
  });

  test("a deep link opens over the Projects section and closing leaves a clean URL", async ({
    page,
  }) => {
    await gotoReady(page, "/#project-greysheet");
    await expect(dialog(page)).toBeVisible();
    const section = page.locator("#projects");
    expect(await inViewport(section)).toBe(true); // the dialog sits over the Projects section
    await stable(page);
    const y = await scrollY(page);
    const length = await page.evaluate(() => history.length);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await page.waitForTimeout(350);
    expect(new URL(page.url()).hash).toBe("#projects");
    expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => history.length)).toBe(length);
    expect(await inViewport(section)).toBe(true);
  });

  // The restore must not depend on the page still being where the open left it: a Back to a URL
  // with a fragment, scroll restoration or a layout change can all move it before the close lands.
  for (const how of ["Escape", "browser Back"] as const) {
    test(`a page moved while the dialog is open is put back to the opened-from position, closed by ${how}`, async ({
      page,
    }) => {
      await gotoReady(page, "/");
      const link = detailsLink(page, "greysheet");
      await link.scrollIntoViewIfNeeded();
      await page.evaluate(() =>
        document
          .querySelector("#project-greysheet-card")
          ?.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await prepare(page, link);
      await stable(page);
      const before = { y: 0, url: page.url() };
      before.y = (await clickRecordingScroll(page, link)).y;
      expect(before.y).toBeGreaterThan(1500);
      await expect(dialog(page)).toBeVisible();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      expect(await scrollY(page)).toBeLessThan(before.y - 1000);
      await close(page, how);
      await expectRestored(page, before, link);
    });
  }

  test("prev/next add no history entries and one Back still closes and restores", async ({
    page,
  }) => {
    await gotoReady(page, "/");
    const link = detailsLink(page, "greysheet");
    await link.scrollIntoViewIfNeeded();
    await prepare(page, link);
    await stable(page);
    const before = { y: await scrollY(page), url: page.url() };
    before.y = (await clickRecordingScroll(page, link)).y;
    await expect(dialog(page)).toBeVisible();
    const length = await page.evaluate(() => history.length);
    const next = page.getByRole("button", { name: "Next project" });
    for (let i = 0; i < 3; i++) await next.click();
    expect(await page.evaluate(() => history.length)).toBe(length);
    await page.goBack();
    await expect(dialog(page)).toHaveCount(0);
    await page.waitForTimeout(350);
    expect(Math.abs((await scrollY(page)) - before.y)).toBeLessThanOrEqual(2);
    expect(page.url()).toBe(before.url);
  });
});

test.describe("projects: focus when the opener is gone", () => {
  const personal = projects.find((p) => p.category === "personal")!;

  test("opener hidden by the Client filter: focus lands on the Projects title, not <body>", async ({
    page,
  }) => {
    await gotoReady(page, "/");
    const client = page.getByRole("button", { name: /^Client/ });
    await client.scrollIntoViewIfNeeded();
    await client.click();
    await expect(detailsLink(page, personal.slug)).toBeHidden();
    // A hash written by hand: no invoker control exists for the hidden card.
    await page.evaluate((slug) => {
      location.hash = `#project-${slug}`;
    }, personal.slug);
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("#projects-title")).toBeFocused();
    await page.waitForTimeout(350);
    await expect(page.locator("#projects-title")).toBeFocused();
    await expect(client).toHaveAttribute("aria-pressed", "true");
  });

  test("opener filtered out while open (opened, filter changed behind the modal) falls back too", async ({
    page,
  }) => {
    await gotoReady(page, "/");
    const link = detailsLink(page, personal.slug);
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(dialog(page)).toBeVisible();
    // The modal blocks pointer filtering, so drive the same state change from script.
    await page.evaluate(() => {
      document
        .querySelectorAll<HTMLButtonElement>("#projects .project-filter button")
        .forEach((b) => {
          if (/^Client/.test(b.textContent ?? "")) b.click();
        });
    });
    await expect(link).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("#projects-title")).toBeFocused();
  });

  test("a dialog opened by deep link on first load focuses the Projects title when closed", async ({
    page,
  }) => {
    await gotoReady(page, `/#project-${personal.slug}`);
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("#projects-title")).toBeFocused();
    await page.waitForTimeout(350);
    await expect(page.locator("#projects-title")).toBeFocused();
  });
});

test.describe("projects: native modal focus handling", () => {
  test("Shift+Tab right after open lands on the control before the title in DOM order", async ({
    page,
  }) => {
    await gotoReady(page, "/#project-moneypilot");
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator("#pd-title")).toBeFocused();
    const expected = await page.evaluate(() => {
      const title = document.getElementById("pd-title")!;
      const selector =
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';
      const before = Array.from(title.closest("dialog")!.querySelectorAll<HTMLElement>(selector))
        .filter(
          (el) =>
            el.getClientRects().length > 0 &&
            (el.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        )
        .pop();
      before?.setAttribute("data-expect-focus", "");
      return before?.getAttribute("aria-label") ?? before?.tagName ?? null;
    });
    expect(expected).not.toBeNull();
    await page.keyboard.press("Shift+Tab");
    expect(
      await page.evaluate(() => document.activeElement?.hasAttribute("data-expect-focus")),
    ).toBe(true);
    // Tab forward again returns to the title's neighbour, still inside the dialog.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("dialog"))).toBe(true);
  });

  test("Shift+Tab and Tab never put focus on the page behind the modal", async ({ page }) => {
    await gotoReady(page, "/#project-moneypilot");
    await expect(dialog(page)).toBeVisible();
    for (const key of ["Shift+Tab", "Tab"]) {
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press(key);
        const where = await page.evaluate(() => {
          const a = document.activeElement;
          return !a || a === document.body ? "chrome" : a.closest("dialog") ? "dialog" : "page";
        });
        // Headless Chromium wraps inside the modal; reaching browser chrome shows up as <body>.
        expect(where, `${key} #${i}`).toBe("dialog");
      }
    }
  });
});

test.describe("projects: dialog chunk failure", () => {
  test("a failed chunk request leaves the page usable and a later click retries", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    await gotoReady(page, "/");
    await page.waitForLoadState("networkidle");
    // Everything the page needs is loaded; abort only scripts requested from now on.
    const abort = (route: import("@playwright/test").Route) =>
      route.request().resourceType() === "script" ? route.abort() : route.continue();
    await page.route("**/_next/static/**", abort);
    const link = detailsLink(page, "moneypilot");
    await link.scrollIntoViewIfNeeded();
    const failed = page.waitForEvent(
      "requestfailed",
      (request) => request.resourceType() === "script",
    );
    await link.click();
    await failed;
    // The route keeps aborting while the page is checked; the grace period would expose any hidden
    // background retry (there is none: one attempt per user action).
    await page.waitForTimeout(800);
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("#projects-title")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Client/ })).toBeEnabled();
    expect(pageErrors).toEqual([]);

    await page.unroute("**/_next/static/**", abort);
    await link.click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).locator("h3")).toHaveText("MoneyPilot");
    expect(pageErrors).toEqual([]);
  });
});

test.describe("projects: closing twice in a row goes back exactly one entry", () => {
  const closeButton = 'button[aria-label="Close project details"]';

  /** A page with prior history (about:blank), the dialog opened from a Details link. */
  async function openWithHistory(page: Page) {
    await page.goto("about:blank");
    await gotoReady(page, "/");
    const link = detailsLink(page, "moneypilot");
    await link.scrollIntoViewIfNeeded();
    await prepare(page, link);
    await stable(page);
    const before = { url: page.url(), y: await scrollY(page) };
    await link.click();
    await expect(dialog(page)).toBeVisible();
    return { before, length: await page.evaluate(() => history.length) };
  }

  async function expectOneBack(
    page: Page,
    before: { url: string },
    length: number,
    errors: string[],
  ) {
    await expect(dialog(page)).toHaveCount(0);
    // A second, wrongly issued Back lands asynchronously; give it time to show.
    await page.waitForTimeout(600);
    expect(page.url()).toBe(before.url);
    expect(await page.evaluate(() => history.length)).toBe(length);
    expect(errors).toEqual([]);
  }

  test("two clicks on the close button in the same task", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    const { before, length } = await openWithHistory(page);
    await page.evaluate((selector) => {
      const button = document.querySelector<HTMLButtonElement>(selector)!;
      button.click();
      button.click();
    }, closeButton);
    await expectOneBack(page, before, length, errors);
  });

  test("Escape (cancel) immediately followed by a click on the close button", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    const { before, length } = await openWithHistory(page);
    await page.evaluate((selector) => {
      // What Escape delivers to the app: a cancelable `cancel` event on the open dialog.
      document
        .querySelector("dialog[open]")!
        .dispatchEvent(new Event("cancel", { cancelable: true }));
      document.querySelector<HTMLButtonElement>(selector)!.click();
    }, closeButton);
    await expectOneBack(page, before, length, errors);
  });

  test("Escape pressed twice without waiting", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    const { before, length } = await openWithHistory(page);
    await Promise.all([page.keyboard.press("Escape"), page.keyboard.press("Escape")]);
    await expectOneBack(page, before, length, errors);
  });

  test("a close that follows a finished close still works (the guard clears)", async ({ page }) => {
    const { before, length } = await openWithHistory(page);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await page.waitForTimeout(100);
    const link = detailsLink(page, "moneypilot");
    await prepare(page, link);
    await link.click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expectOneBack(page, before, length, []);
  });
});
