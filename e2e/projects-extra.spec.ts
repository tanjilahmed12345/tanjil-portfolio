import { expect, test, type Page } from "@playwright/test";
import { projects } from "../src/content/projects";
import { collectErrors, skipBoot } from "./helpers";

const dialog = (page: Page) => page.locator("dialog[open]");
const project = () => test.info().project.name;
const hash = (page: Page) => new URL(page.url()).hash;

async function expectCleanState(page: Page) {
  await expect(dialog(page)).toHaveCount(0);
  expect(
    await page.evaluate(() => ({
      // the marquee's static aria-hidden duplicate is inert by design (T7); only dialog-set inert counts
      inert: document.querySelectorAll("[inert]:not(.marquee-dup)").length,
      overflow: getComputedStyle(document.documentElement).overflow,
    })),
  ).toEqual({ inert: 0, overflow: "visible" });
}

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

test.describe("projects: pre-existing #project-<slug> links open the dialog", () => {
  test("hero submission rows open their project and focus returns to the row", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    const rows = page.locator("a.sub-name");
    const count = await rows.count();
    expect(count).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < 5; i++) {
      const row = rows.nth(i);
      await row.scrollIntoViewIfNeeded();
      const href = (await row.getAttribute("href"))!;
      const slug = href.replace("#project-", "");
      const name = projects.find((p) => p.slug === slug)!.name;
      await row.click();
      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page).locator("h3")).toHaveText(name);
      expect(hash(page)).toBe(href);
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      expect(hash(page)).toBe("");
      // Focus is handed back to the opener (the router may take ~100ms to settle after Back).
      await expect
        .poll(
          () =>
            page.evaluate((h) => {
              const a = document.activeElement;
              return a instanceof HTMLAnchorElement && a.getAttribute("href") === h
                ? "row"
                : a?.id === "projects-title"
                  ? "heading"
                  : (a?.tagName ?? "none");
            }, href),
          { timeout: 2000 },
        )
        .toMatch(/^(row|heading)$/);
    }
    expect(errors()).toEqual([]);
  });

  test("hero 'View all' goes to #projects and opens no dialog", async ({ page }) => {
    await page.goto("/");
    const all = page.locator("a.sub-all");
    await all.scrollIntoViewIfNeeded();
    await all.click();
    await expect(page).toHaveURL(/#projects$/);
    await page.waitForTimeout(300);
    await expect(dialog(page)).toHaveCount(0);
  });

  for (const name of ["GreySheet", "OneSuite", "Bmboo Lighting", "DermaQuest"]) {
    test(`Experience chip "${name}" opens its dialog and Esc refocuses the chip`, async ({
      page,
    }) => {
      await page.goto("/");
      const chip = page.locator("#experience a.exp-chip", { hasText: name }).first();
      await chip.scrollIntoViewIfNeeded();
      await chip.click();
      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page).locator("h3")).toHaveText(name);
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      await expect(chip).toBeFocused();
      expect(hash(page)).toBe("");
    });
  }
});

test.describe("projects: filter interplay", () => {
  test("deep link to a card the filter hides opens, and closing keeps focus somewhere real", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Client/ }).click();
    const personal = projects.find((p) => p.category === "personal")!;
    // A hash link written by hand (no invoker control), then a hero-style link click.
    await page.evaluate((slug) => {
      location.hash = `#project-${slug}`;
    }, personal.slug);
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).locator("h3")).toHaveText(personal.name);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    const active = await page.evaluate(
      () => document.activeElement?.id ?? document.activeElement?.tagName,
    );
    expect(active).not.toBe("BODY");
    await expectCleanState(page);
    // The filter is untouched by the dialog.
    await expect(page.getByRole("button", { name: /^Client/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("opening from a visible card, then filtering is not possible; filter clicks keep focus on the button", async ({
    page,
  }) => {
    await page.goto("/");
    const client = page.getByRole("button", { name: /^Client/ });
    await client.scrollIntoViewIfNeeded();
    await client.click();
    await expect(client).toBeFocused();
    const personal = page.getByRole("button", { name: /^Personal/ });
    await personal.click();
    await expect(personal).toBeFocused();
  });

  test("Tab never lands inside a hidden card", async ({ page }) => {
    test.skip(project() === "mobile", "keyboard traversal");
    await page.goto("/");
    await page.getByRole("button", { name: /^Client/ }).click();
    await page.getByRole("button", { name: /^Client/ }).focus();
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const a = document.activeElement;
        const c = a?.closest("article[data-project-slug]");
        return c ? `${c.getAttribute("data-category")}:${c.getAttribute("data-project-slug")}` : "";
      });
      if (info) seen.push(info);
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((s) => s.startsWith("personal:"))).toEqual([]);
  });
});

test.describe("projects: dialog robustness", () => {
  test("rapid prev/next and open/close leave no stuck inert, scroll lock or hash", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto("/#project-moneypilot");
    await expect(dialog(page)).toBeVisible();
    const next = page.getByRole("button", { name: "Next project" });
    const prev = page.getByRole("button", { name: "Previous project" });
    for (let i = 0; i < 12; i++) await next.click({ delay: 0 });
    for (let i = 0; i < 5; i++) await prev.click({ delay: 0 });
    // 1 + 12 - 5 = 8 steps from MoneyPilot (index 1) over 11 projects.
    const expected = projects[(1 + 12 - 5) % projects.length]!;
    await expect(dialog(page).locator("h3")).toHaveText(expected.name);
    expect(hash(page)).toBe(`#project-${expected.slug}`);
    await page.keyboard.press("Escape");
    await expectCleanState(page);
    expect(hash(page)).toBe("#projects");

    // Rapid open/close from the cards, with Esc and the button mixed.
    const link = page.locator("#project-greysheet-card a.project-details");
    await link.scrollIntoViewIfNeeded();
    for (let i = 0; i < 4; i++) {
      await link.click();
      await expect(dialog(page)).toBeVisible();
      if (i % 2) await page.keyboard.press("Escape");
      else await page.getByRole("button", { name: "Close project details" }).click();
      await expect(dialog(page)).toHaveCount(0);
    }
    await expectCleanState(page);
    expect(hash(page)).toBe("#projects");
    await expect(link).toBeFocused();
    expect(errors()).toEqual([]);
  });

  test("Esc right after the dialog opens closes it cleanly", async ({ page }) => {
    await page.goto("/");
    const link = page.locator("#project-sunnah-cure-card a.project-details");
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape"); // straight after the open animation starts
    await expect(dialog(page)).toHaveCount(0);
    await expectCleanState(page);
    expect(hash(page)).toBe("");
  });

  test("page behind does not scroll while open and the lock is released on close", async ({
    page,
  }) => {
    await page.goto("/");
    const link = page.locator("#project-greysheet-card a.project-details");
    await link.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800); // let smooth scrolling settle
    const y = await page.evaluate(() => scrollY);
    await link.click();
    await expect(dialog(page)).toBeVisible();
    await page.mouse.move(2, 2);
    await page.mouse.wheel(0, 900);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => scrollY)).toBe(y);
    await page.keyboard.press("Escape");
    await expectCleanState(page);
  });

  for (const width of [390, 320]) {
    test(`dialog at ${width}px has no horizontal overflow and its content scrolls`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly");
      await page.setViewportSize({ width, height: 700 });
      await page.goto("/#project-enjoying-mock");
      await expect(dialog(page)).toBeVisible();
      await page.waitForTimeout(500);
      await page.waitForTimeout(800); // the deep-link anchor scroll settles first
      const y0 = await page.evaluate(() => scrollY);
      await page.mouse.move(width / 2, 300);
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(250);
      expect(await page.evaluate(() => scrollY)).toBe(y0);
      const m = await page.evaluate(() => {
        const d = document.querySelector("dialog[open]") as HTMLElement;
        const sw = (el: Element) => el.scrollWidth - el.clientWidth;
        const scroller = [d, ...Array.from(d.querySelectorAll<HTMLElement>("*"))].find(
          (el) =>
            el !== d.querySelector(".pd-viewport") &&
            el.scrollHeight > el.clientHeight + 4 &&
            ["auto", "scroll"].includes(getComputedStyle(el).overflowY),
        );
        return {
          docOverflow: sw(document.documentElement),
          dialogOverflow: sw(d),
          rect: d.getBoundingClientRect().toJSON(),
          anyChildBeyond: Array.from(d.querySelectorAll("*")).some(
            (el) =>
              el.getBoundingClientRect().right > innerWidth + 1 && !el.closest(".pd-viewport"),
          ),
          hasScroller: !!scroller,
          scrollerTop: scroller
            ? (() => {
                scroller.scrollTop = 200;
                return scroller.scrollTop;
              })()
            : -1,
        };
      });
      expect(m.docOverflow).toBeLessThanOrEqual(0);
      expect(m.dialogOverflow).toBeLessThanOrEqual(0);
      expect(m.rect.right).toBeLessThanOrEqual(width + 1);
      expect(m.anyChildBeyond).toBe(false);
      expect(m.hasScroller).toBe(true);
      expect(m.scrollerTop).toBeGreaterThan(0);
    });
  }
});

test.describe("projects: page-level checks", () => {
  test("skip link is visible only while focused", async ({ page }) => {
    await page.goto("/");
    const skip = page.locator("a.skip-link");
    const box = async () =>
      skip.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return {
          onScreen:
            r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.width > 1 && r.height > 1,
        };
      });
    expect((await box()).onScreen).toBe(false);
    if (project() === "mobile") return;
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    expect((await box()).onScreen).toBe(true);
    await page.keyboard.press("Tab");
    expect((await box()).onScreen).toBe(false);
  });

  test("every external link opens in a new tab with noopener noreferrer", async ({ page }) => {
    await page.goto("/");
    const bad = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))
        .filter(
          (a) =>
            /^https?:\/\//.test(a.getAttribute("href")!) &&
            new URL(a.href).origin !== location.origin,
        )
        .filter((a) => {
          const rel = a.rel.split(/\s+/);
          return a.target !== "_blank" || !rel.includes("noopener") || !rel.includes("noreferrer");
        })
        .map((a) => `${a.getAttribute("href")} target=${a.target} rel=${a.rel}`),
    );
    expect(bad).toEqual([]);
  });

  test("heading order never skips a level and there is one h1", async ({ page }) => {
    await page.goto("/");
    const levels = await page.evaluate(() =>
      Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"))
        .filter((h) => !h.closest("[hidden],[aria-hidden=true],[inert]"))
        .map((h) => ({ l: Number(h.tagName[1]), t: h.textContent?.trim().slice(0, 30) })),
    );
    expect(levels.filter((h) => h.l === 1)).toHaveLength(1);
    const jumps = levels.filter((h, i) => i > 0 && h.l - levels[i - 1]!.l > 1);
    expect(jumps).toEqual([]);
  });
});
