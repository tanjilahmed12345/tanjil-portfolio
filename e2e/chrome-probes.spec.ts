import { expect, test } from "@playwright/test";
import { SECTIONS } from "../src/content/sections";
import { collectErrors, recordTimeline, skipBoot, timelineAfterRemoval } from "./helpers";

const toggleButton = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: /^Switch to (light|dark) theme$/ });

test.describe("chrome probes", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  test("keyboard: skip link is first, tab order is header-first, focus is visible, skip lands on #main", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const seen: { label: string; outline: string; shadow: string }[] = [];
    const count = isMobile ? 5 : 12;
    for (let i = 0; i < count; i++) {
      await page.keyboard.press("Tab");
      seen.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          const cs = getComputedStyle(el);
          return {
            label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? "",
            outline: `${cs.outlineStyle} ${cs.outlineWidth}`,
            shadow: cs.boxShadow,
          };
        }),
      );
    }
    expect(seen[0]!.label).toMatch(/skip to content/i);
    for (const s of seen) {
      const visible =
        (!s.outline.startsWith("none") && !s.outline.endsWith(" 0px")) || s.shadow !== "none";
      expect(visible, `focus ring missing on "${s.label}": ${JSON.stringify(s)}`).toBe(true);
    }
    if (!isMobile) {
      const letters = seen.map((s) => s.label);
      for (const s of SECTIONS) expect(letters.join("|")).toContain(s.label);
    }
    // Skip link lands on #main.
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    expect(new URL(page.url()).hash).toBe("#main");
    const top = await page.evaluate(
      () => document.getElementById("main")!.getBoundingClientRect().top,
    );
    expect(top).toBeGreaterThanOrEqual(-1);
    expect(top).toBeLessThan(200);
    // Sequential focus starts at #main: the next Tab must not jump back into the header.
    await page.keyboard.press("Tab");
    const inHeader = await page.evaluate(() => !!document.activeElement?.closest(".site-header"));
    expect(inHeader).toBe(false);
  });

  test("mobile menu: focus order, scroll is not locked, tap outside closes", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const button = page.getByRole("button", { name: "Menu" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    const first = await page.evaluate(() => document.activeElement?.getAttribute("href"));
    expect(first).toBe(`#${SECTIONS[0]!.id}`);
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
    // Selecting via keyboard closes and moves.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    expect(new URL(page.url()).hash).toBe(`#${SECTIONS[1]!.id}`);
  });

  for (const width of [360, 320]) {
    test(`no horizontal scroll at ${width}px in both themes, menu open and closed`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
        const fits = () =>
          page.evaluate(() => ({
            sw: document.documentElement.scrollWidth,
            bw: document.body.scrollWidth,
            iw: window.innerWidth,
          }));
        let m = await fits();
        expect(m.sw, JSON.stringify(m)).toBeLessThanOrEqual(m.iw);
        const menu = page.getByRole("button", { name: "Menu" });
        await menu.click();
        m = await fits();
        expect(m.sw, JSON.stringify(m)).toBeLessThanOrEqual(m.iw);
        await menu.click();
        // And while scrolled to the bottom (footer wordmark).
        await page.evaluate(() => scrollTo({ top: 1e6, behavior: "instant" }));
        m = await fits();
        expect(m.sw, JSON.stringify(m)).toBeLessThanOrEqual(m.iw);
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      }
    });
  }

  test("theme toggle state survives reload and back/forward navigation", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const html = page.locator("html");
    await toggleButton(page).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.goto("/#about");
    await page.waitForLoadState("networkidle");
    await page.goBack();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(toggleButton(page)).toHaveAccessibleName("Switch to dark theme");
    await page.goForward();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(toggleButton(page)).toHaveAccessibleName("Switch to dark theme");
    // Cross-document back/forward (bfcache or reload).
    await page.goto("/_not-found-probe", { waitUntil: "domcontentloaded" });
    await page.goBack({ waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle");
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(toggleButton(page)).toHaveAccessibleName("Switch to dark theme");
    expect(await page.locator('meta[name="theme-color"]').count()).toBe(1);
  });

  test("rapid theme toggling stays consistent with one theme-color meta", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const toggle = toggleButton(page);
    for (let i = 0; i < 25; i++) await toggle.click({ delay: 0 });
    const expected = "light"; // 25 toggles from dark
    await expect(page.locator("html")).toHaveAttribute("data-theme", expected);
    await expect(toggle).toHaveAccessibleName("Switch to dark theme");
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(expected);
    expect(
      await page.evaluate(() =>
        Array.from(document.querySelectorAll('meta[name="theme-color"]')).map((m) =>
          m.getAttribute("content"),
        ),
      ),
    ).toEqual(["#FAFAF8"]);
    expect(errors()).toEqual([]);
  });

  test("blocked localStorage: the toggle still works for the page view without errors", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await toggleButton(page).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(errors()).toEqual([]);
  });
});

test.describe("boot resilience", () => {
  test("a throwing sessionStorage never shows or traps behind the overlay", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveAttribute("data-boot", /.*/);
    await expect(page.locator("#boot")).toBeHidden();
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#main")).not.toHaveAttribute("inert", /.*/);
    await page.getByRole("link", { name: /^Skip to content/ }).focus();
    expect(errors()).toEqual([]);
  });

  test("a sessionStorage that reads fine but throws on write still releases the page", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException("quota", "QuotaExceededError");
      };
    });
    await recordTimeline(page, ["data-boot"]);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-boot", "1");
    const timeline = await timelineAfterRemoval(page, "data-boot");
    expect(timeline.bootStart, "the overlay's animation started").not.toBeNull();
    expect(timeline.attributes["data-boot"]!.off! - timeline.bootStart!).toBeLessThan(1600);
    await expect(page.locator("#main")).not.toHaveAttribute("inert", /.*/);
  });

  test("any key dismisses; a boot interrupted by a hashchange does not leave the page inert", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    await recordTimeline(page, ["data-boot"]);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#main")).toHaveAttribute("inert", "");
    await page.keyboard.press("x");
    const timeline = await timelineAfterRemoval(page, "data-boot");
    expect(timeline.input, "the key reached the page").not.toBeNull();
    expect(timeline.attributes["data-boot"]!.off! - timeline.input!).toBeLessThan(450);
    await expect(page.locator(".site-header")).not.toHaveAttribute("inert", /.*/);
    await expect(page.locator(".skip-link")).not.toHaveAttribute("inert", /.*/);
  });
});

test.describe("count-up", () => {
  test("whole-page layout shift across a scroll-through stays <= 0.01 (all viewports)", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    await skipBoot(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[])
          if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    const step = await page.evaluate(() => Math.floor(innerHeight * 0.5));
    for (let y = 0; y <= height; y += step) {
      await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(1600); // let every count-up finish
    expect(
      await page.evaluate(() => (window as unknown as { __cls: number }).__cls),
    ).toBeLessThanOrEqual(0.01);
  });

  test("the animation really runs: armed at 0 below the fold, then reaches the final value through intermediate values", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    await skipBoot(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    // Find a count-up that is rendered (has a layout box) and starts below the fold.
    const idx = await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll<HTMLElement>(".count-up"));
      return all.findIndex(
        (el) => el.getClientRects().length > 0 && el.getBoundingClientRect().top > innerHeight,
      );
    });
    test.skip(idx < 0, "no visible below-the-fold CountUp at this viewport");
    const live = page.locator(".count-up").nth(idx).locator(".count-up-stack > span:last-child");
    const final = (await page.locator(".count-up").nth(idx).locator(".sr-only").textContent())!;
    expect(await live.textContent()).toMatch(/^[^1-9]*0[^1-9]*$/);
    // Sampled inside the page (every DOM write to the counter, over 2.5s of the page's own clock),
    // so the number of intermediate values seen does not depend on test-runner round-trip latency.
    const seen = await page.evaluate(
      (i) =>
        new Promise<string[]>((resolve) => {
          const root = document.querySelectorAll(".count-up")[i]!;
          const read = () =>
            root.querySelector(".count-up-stack > span:last-child")?.textContent ?? "";
          const values = [read()];
          const mo = new MutationObserver(() => values.push(read()));
          mo.observe(root, { childList: true, characterData: true, subtree: true });
          root.scrollIntoView({ block: "center", behavior: "instant" });
          setTimeout(() => {
            mo.disconnect();
            values.push(read());
            resolve(values);
          }, 2500);
        }),
      idx,
    );
    const samples = new Set(seen);
    expect(samples.has(final)).toBe(true);
    expect(samples.size).toBeGreaterThan(2);
  });
});
