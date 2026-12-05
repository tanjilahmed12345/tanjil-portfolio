import { expect, test, type Page } from "@playwright/test";
import { skipBoot } from "./helpers";

/**
 * QA round 3 (T6): double close from a page that already has a hash entry, repeated open/close,
 * and the hero submissions panel freezing while a project dialog is open (real time).
 */
const dialog = (page: Page) => page.locator("dialog[open]");
const project = () => test.info().project.name;
const ATTR = "data-project-dialog-open";
const closeButton = 'button[aria-label="Close project details"]';
const detailsLink = (page: Page, slug: string) =>
  page.locator(`#project-${slug}-card a.project-details`);
const rows = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('[aria-label="Recent submissions"] ol > li'), (el) =>
      (el.textContent ?? "").trim(),
    ),
  );
const histLen = (page: Page) => page.evaluate(() => history.length);

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#projects .project-filter")).toBeVisible();
  let last = -1;
  let same = 0;
  for (let i = 0; i < 60 && same < 3; i++) {
    const y = await page.evaluate(() => window.scrollY);
    same = y === last ? same + 1 : 0;
    last = y;
    await page.waitForTimeout(100);
  }
}

/** `/#about` -> scroll to the card -> open the dialog. */
async function openFromAbout(page: Page) {
  await page.goto("/#about");
  await settle(page);
  const link = detailsLink(page, "moneypilot");
  await link.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await settle(page);
  await link.hover();
  const before = page.url();
  expect(before).toMatch(/#about$/);
  const length = await histLen(page);
  await link.click();
  await expect(dialog(page)).toBeVisible();
  return { before, length: length + 1 };
}

async function expectStayed(page: Page, before: string, openLength: number, errors: string[]) {
  await expect(dialog(page)).toHaveCount(0);
  await page.waitForTimeout(800);
  expect(page.url()).toBe(before);
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:3100");
  expect(await histLen(page)).toBe(openLength); // back() moves the index, never the length
  await expect(page.locator("html")).not.toHaveAttribute(ATTR);
  expect(errors).toEqual([]);
}

test.describe("double close from /#about", () => {
  test("two synchronous clicks on the close button", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { before, length } = await openFromAbout(page);
    await page.evaluate((s) => {
      const b = document.querySelector<HTMLButtonElement>(s)!;
      b.click();
      b.click();
    }, closeButton);
    await expectStayed(page, before, length, errors);
  });

  test("Escape immediately followed by a close click", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { before, length } = await openFromAbout(page);
    await page.evaluate((s) => {
      document
        .querySelector("dialog[open]")!
        .dispatchEvent(new Event("cancel", { cancelable: true }));
      document.querySelector<HTMLButtonElement>(s)!.click();
    }, closeButton);
    await expectStayed(page, before, length, errors);
  });

  test("real Escape then real close-button click, back to back", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { before, length } = await openFromAbout(page);
    await page.keyboard.press("Escape");
    await page
      .locator(closeButton)
      .click({ timeout: 300 })
      .catch(() => {});
    await expectStayed(page, before, length, errors);
  });

  test("two rapid Escape presses", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { before, length } = await openFromAbout(page);
    await Promise.all([page.keyboard.press("Escape"), page.keyboard.press("Escape")]);
    await expectStayed(page, before, length, errors);
  });

  test("open and close five times in a row: net zero history, same URL", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { before } = await openFromAbout(page);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    const link = detailsLink(page, "moneypilot");
    const idle = await histLen(page);
    for (let i = 0; i < 5; i++) {
      await link.click();
      await expect(dialog(page)).toBeVisible();
      expect(await histLen(page)).toBe(idle); // the push replaces the forward entry
      if (i % 2) await page.locator(closeButton).click();
      else await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      expect(page.url()).toBe(before);
    }
    await page.waitForTimeout(800);
    expect(page.url()).toBe(before);
    expect(await histLen(page)).toBe(idle); // net zero growth over five cycles
    expect(errors).toEqual([]);
  });
});

test.describe("hero panel and the dialog attribute (real time)", () => {
  test.beforeEach(() => {
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    test.slow();
  });

  /** Record the timestamp each time a new row arrives (row count + head text change). */
  async function watchPushes(page: Page) {
    await page.evaluate(() => {
      const w = window as unknown as { __pushes: number[] };
      w.__pushes = [];
      const head = () =>
        (
          document.querySelector('[aria-label="Recent submissions"] ol > li')?.textContent ?? ""
        ).trim();
      let prev = head();
      window.setInterval(() => {
        const cur = head();
        if (cur !== prev && cur.endsWith("Running")) w.__pushes.push(performance.now());
        prev = cur;
      }, 20);
    });
  }
  const pushes = (page: Page) =>
    page.evaluate(() => (window as unknown as { __pushes: number[] }).__pushes);

  async function toTop(page: Page) {
    await page.waitForTimeout(400); // the loader re-asserts the saved scroll for ~100ms after a close
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.mouse.move(5, 5);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }

  async function expectCadence(page: Page) {
    await toTop(page);
    const p0 = (await pushes(page)).length;
    await expect
      .poll(async () => (await pushes(page)).length, { timeout: 20000 })
      .toBeGreaterThanOrEqual(p0 + 4);
    const list = (await pushes(page)).slice(p0);
    for (let i = 1; i < list.length; i++) {
      const gap = list[i]! - list[i - 1]!;
      expect(gap, `gap ${i}: ${gap}`).toBeGreaterThan(2300);
      expect(gap, `gap ${i}: ${gap}`).toBeLessThan(2900);
    }
  }

  test("control: the panel rotates with no dialog", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    await watchPushes(page);
    await toTop(page);
    await expect
      .poll(async () => (await pushes(page)).length, { timeout: 12000 })
      .toBeGreaterThan(0);
  });

  for (const how of ["Escape", "close button", "backdrop", "browser Back"] as const) {
    test(`from a project card, closed by ${how}: frozen while open, attribute removed, cadence normal`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/");
      await settle(page);
      await watchPushes(page);
      const link = detailsLink(page, "moneypilot");
      await link.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await settle(page);
      await link.click();
      await expect(dialog(page)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute(ATTR, "");
      // Bring the hero panel into view behind the modal and check it does not rotate.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(300);
      const frozen = await rows(page);
      const n = (await pushes(page)).length;
      await page.waitForTimeout(3300);
      expect(await rows(page)).toEqual(frozen);
      expect((await pushes(page)).length).toBe(n);
      await expect(page.locator("html")).toHaveAttribute(ATTR, "");

      if (how === "Escape") await page.keyboard.press("Escape");
      else if (how === "close button") await page.locator(closeButton).click();
      else if (how === "backdrop") await page.mouse.click(4, 4);
      else await page.goBack();
      await expect(dialog(page)).toHaveCount(0);
      await expect(page.locator("html")).not.toHaveAttribute(ATTR);
      await expectCadence(page);
      await expect(page.locator("html")).not.toHaveAttribute(ATTR);
      expect(errors).toEqual([]);
    });
  }

  test("Pause button state is unaffected by a dialog (paused stays paused, running stays running)", async ({
    page,
  }) => {
    await page.goto("/");
    await settle(page);
    const pause = page.locator("[data-sub-pause]");
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    const link = detailsLink(page, "moneypilot");
    await link.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await settle(page);
    await link.click();
    await expect(dialog(page)).toBeVisible();
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(pause).toHaveAttribute("aria-pressed", "false");

    await pause.evaluate((el) => (el as HTMLButtonElement).click());
    await expect(pause).toHaveAttribute("aria-pressed", "true");
    await link.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await settle(page);
    await link.click();
    await expect(dialog(page)).toBeVisible();
    await expect(pause).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(pause).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).not.toHaveAttribute(ATTR);
    // Still paused: rows do not move.
    await toTopAndHold(page);
  });

  async function toTopAndHold(page: Page) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.mouse.move(5, 5);
    await page.waitForTimeout(300);
    const before = await rows(page);
    await page.waitForTimeout(3300);
    expect(await rows(page)).toEqual(before);
  }

  test("from a hero row: frozen, focus returns to the link naming the same project, cadence normal", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await settle(page);
    await page.waitForTimeout(5500); // let rows rotate so the opener is not an original row
    await watchPushes(page);
    const row = page
      .getByRole("region", { name: "Recent submissions" })
      .locator("a.sub-name")
      .nth(2);
    const name = (await row.textContent())!.trim();
    await row.click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).locator("h3")).toHaveText(name);
    await page.mouse.move(5, 5);
    await expect(page.locator("html")).toHaveAttribute(ATTR, "");
    const frozen = await rows(page);
    await page.waitForTimeout(3500);
    expect(await rows(page)).toEqual(frozen);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute(ATTR);
    const active = await page.evaluate(() => {
      const a = document.activeElement as HTMLAnchorElement | null;
      return {
        tag: a?.tagName,
        text: (a?.textContent ?? "").trim(),
        href: a?.getAttribute("href"),
      };
    });
    expect(active.tag).toBe("A");
    expect(active.text).toBe(name);
    expect(active.href).toMatch(/^#project-/);
    // Move focus off the row link (a focused row holds the panel by design), then check cadence.
    await page.locator("[data-sub-pause]").focus();
    await expectCadence(page);
    expect(errors).toEqual([]);
  });

  test("from a deep link: attribute set, panel frozen behind the modal, removed after close, cadence normal", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/#project-moneypilot");
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute(ATTR, "");
    await watchPushes(page);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(300);
    const frozen = await rows(page);
    await page.waitForTimeout(3500);
    expect(await rows(page)).toEqual(frozen);
    expect((await pushes(page)).length).toBe(0);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute(ATTR);
    await expectCadence(page);
    expect(errors).toEqual([]);
  });

  test("Back/Forward toggles the attribute with the dialog and prev/next keeps it", async ({
    page,
  }) => {
    await page.goto("/");
    await settle(page);
    const link = detailsLink(page, "moneypilot");
    await link.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await settle(page);
    await link.click();
    await expect(page.locator("html")).toHaveAttribute(ATTR, "");
    await page.keyboard.press("Escape").catch(() => {});
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute(ATTR);
    await page.goForward();
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute(ATTR, "");
    await page.goBack();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute(ATTR);
  });
});
