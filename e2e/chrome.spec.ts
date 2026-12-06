import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { profile } from "../src/content/profile";
import { SECTIONS } from "../src/content/sections";
import {
  collectErrors,
  recordTimeline,
  skipBoot,
  timelineAfterAppearance,
  timelineAfterRemoval,
} from "./helpers";

const ratingSnapshot = JSON.parse(
  readFileSync(new URL("../src/content/codeforces-rating.json", import.meta.url), "utf8"),
) as { contests: unknown[] };

const HEADER_H = { desktop: 56, mobile: 48 };

/** Wait until the page has stopped scrolling (two equal samples 120ms apart). */
async function settled(page: Page): Promise<number> {
  let last = -1;
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => window.scrollY);
        const stable = y === last;
        last = y;
        return stable;
      },
      { intervals: [120], timeout: 5000 },
    )
    .toBe(true);
  return last;
}

/**
 * Scroll through the whole page in viewport steps so every observer fires. Each step waits for two
 * rendered frames in the page (IntersectionObserver entries are computed while a frame renders and
 * delivered before the next one), so a loaded machine cannot skip past an element before it was
 * sampled; nothing here depends on elapsed time.
 */
async function scrollThrough(page: Page): Promise<void> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = await page.evaluate(() => Math.floor(window.innerHeight * 0.6));
  const scrollAndRender = (top: number) =>
    page.evaluate(async (y) => {
      window.scrollTo({ top: y, behavior: "instant" });
      for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
    }, top);
  for (let y = 0; y <= height; y += step) await scrollAndRender(y);
  await scrollAndRender(await page.evaluate(() => document.documentElement.scrollHeight));
}

const sectionsNav = (page: Page) => page.getByRole("navigation", { name: "Sections", exact: true });

test.describe("with the boot suppressed", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  test("header index lists A-H linking to the sections and tracks the active one", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the index lives in the disclosure menu below 768px");
    const errors = collectErrors(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const nav = sectionsNav(page);
    await expect(nav).toBeVisible();
    for (const s of SECTIONS) {
      const link = nav.locator(`a[href="#${s.id}"]`);
      // The name leads with the visible letter so it contains the visible text (WCAG 2.5.3).
      await expect(link).toHaveAccessibleName(`${s.letter} ${s.label}`);
      await expect(link).toContainText(s.letter);
    }
    expect(SECTIONS.map((s) => s.letter).join("")).toBe("ABCDEFGH");

    for (const s of [SECTIONS[2]!, SECTIONS[5]!, SECTIONS[7]!, SECTIONS[0]!]) {
      const link = nav.locator(`a[href="#${s.id}"]`);
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "location", { timeout: 500 });
      await expect(nav.locator('[aria-current="location"]')).toHaveCount(1);
      await settled(page);
      const h2 = page.locator(`#${s.id}-title`);
      const box = await h2.boundingBox();
      const viewport = page.viewportSize()!;
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(HEADER_H.desktop);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
      // The section's own data-active drives the rail letter.
      await expect(page.locator(`#${s.id}`)).toHaveAttribute("data-active", "");
    }
    expect(errors()).toEqual([]);
  });

  test("scrolling (no click) moves aria-current and is not written to the URL", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => {
      const el = document.getElementById("stack")!;
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 100, behavior: "instant" });
    });
    await expect(sectionsNav(page).locator('a[href="#stack"]')).toHaveAttribute(
      "aria-current",
      "location",
    );
    expect(new URL(page.url()).hash).toBe("");
  });

  test("anchor navigation keeps the target heading below the header", async ({ page }) => {
    await page.goto("/#publications");
    await page.waitForLoadState("networkidle");
    await settled(page);
    const box = await page.locator("#publications-title").boundingBox();
    const header = await page.locator(".site-header").boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(header!.height);
  });

  test("mobile: index is a disclosure menu; Esc closes it and returns focus", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile);
    const errors = collectErrors(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(sectionsNav(page)).toHaveCount(0); // closed sheet and desktop nav are out of the a11y tree
    const button = page.getByRole("button", { name: "Menu" });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#section-sheet")).toBeHidden();

    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(button).toHaveAttribute("aria-controls", "section-sheet");
    await expect(page.locator("#section-sheet")).toBeVisible();
    await expect(sectionsNav(page)).toHaveCount(1);
    await expect(sectionsNav(page).getByRole("link")).toHaveCount(SECTIONS.length);

    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
    await expect(page.locator("#section-sheet")).toBeHidden();

    // Selecting a row closes the menu and navigates.
    await button.click();
    await sectionsNav(page).getByRole("link", { name: "Projects" }).click();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#projects")).toBeInViewport();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflow).toBe(true);
    expect(errors()).toEqual([]);
  });

  test("no horizontal scroll at 320px and 390px with the menu open", async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const menu = page.getByRole("button", { name: "Menu" });
      await menu.click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await menu.click();
    }
  });

  test("theme toggle switches, persists, updates theme-color and survives reload without flash", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const html = page.locator("html");
    const toggle = page.getByRole("button", { name: /^Switch to (light|dark) theme$/ });
    await expect(toggle).toHaveAccessibleName("Switch to light theme");
    await expect(html).toHaveAttribute("data-theme", "dark");

    await toggle.click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAccessibleName("Switch to dark theme");
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
    const colors = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll('meta[name="theme-color"]')).map((m) =>
          m.getAttribute("content"),
        ),
      );
    expect(await colors()).toEqual(["#FAFAF8"]);

    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBe(
      "light",
    );
    await page.waitForLoadState("networkidle");
    await expect(toggle).toHaveAccessibleName("Switch to dark theme");
    expect(await colors()).toEqual(["#FAFAF8"]);

    await toggle.click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    expect(await colors()).toEqual(["#0B0B0C"]);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
    expect(errors()).toEqual([]);
  });

  test("scroll progress bar is aria-hidden and reaches ~100% at the bottom", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const bar = page.locator(".scroll-progress");
    await expect(bar).toHaveAttribute("aria-hidden", "true");
    const ratio = async () =>
      page.evaluate(() => {
        const r = document.querySelector(".scroll-progress")!.getBoundingClientRect();
        return r.width / window.innerWidth;
      });
    expect(await ratio()).toBeLessThan(0.01);
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
    );
    await expect.poll(ratio).toBeGreaterThan(0.98);
    expect(await ratio()).toBeLessThanOrEqual(1.001);
    // Header hairline appears once scrolled past 8px.
    await expect
      .poll(() =>
        page.evaluate(() =>
          Number(getComputedStyle(document.querySelector(".header-line")!).opacity),
        ),
      )
      .toBe(1);
  });

  test("palette trigger has a name and a click that does not throw", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const trigger = page.getByRole("button", { name: "Search" });
    await expect(trigger).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
    await trigger.click();
    expect(errors()).toEqual([]);
  });

  test("footer shows the subtitle and links, and back to top works", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const footer = page.locator("footer.site-footer");
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.getByText(profile.footerSubtitle, { exact: true })).toBeVisible();
    await expect(footer.getByRole("link", { name: /^GitHub/ })).toHaveAttribute(
      "href",
      profile.github,
    );
    await expect(footer.getByRole("link", { name: /^LinkedIn/ })).toHaveAttribute(
      "href",
      profile.linkedin,
    );
    await expect(footer.getByRole("link", { name: "Email" })).toHaveAttribute(
      "href",
      `mailto:${profile.email}`,
    );
    await expect(footer.getByRole("link", { name: /^Résumé/ })).toHaveAttribute(
      "href",
      profile.resume,
    );
    await expect(footer.getByText(/© \d{4} Tanjil Ahmed/)).toBeVisible();
    await expect(footer.locator(".footer-wordmark")).toHaveAttribute("aria-hidden", "true");

    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
    );
    await footer.getByRole("link", { name: "Back to top", exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBe(0);
    expect(new URL(page.url()).hash).toBe("#top");
  });

  test("exactly one theme-color meta and no console errors across the chrome", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await scrollThrough(page);
    expect(await page.locator('meta[name="theme-color"]').count()).toBe(1);
    expect(errors()).toEqual([]);
  });
});

test.describe("intro boot", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion", "reduced motion never boots");
  });

  test("runs once: visible, inert page, completes within 1.4s, records boot-seen", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    // The duration is measured on the page's own clock, from the overlay's own animation start to
    // the moment data-boot is removed, so a loaded machine cannot stretch it.
    await recordTimeline(page, ["data-boot"]);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const boot = page.locator("#boot");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-boot", "1");
    await expect(boot).toBeVisible();
    await expect(page.locator("#main")).toHaveAttribute("inert", "");
    await expect(page.locator(".site-header")).toHaveAttribute("inert", "");
    await expect(boot.getByRole("button", { name: /Skip intro/ })).toBeFocused();
    // Mid-sequence the counter is running, later the verdict replaces it.
    await expect(boot.locator(".boot-ok")).toBeVisible();
    const timeline = await timelineAfterRemoval(page, "data-boot");
    expect(timeline.bootStart, "the overlay's animation started").not.toBeNull();
    const duration = timeline.attributes["data-boot"]!.off! - timeline.bootStart!;
    expect(duration, "boot duration on the page clock (ms)").toBeLessThan(1400);
    await expect(boot).toBeHidden();
    await expect(page.locator("#main")).not.toHaveAttribute("inert", /.*/);
    expect(await page.evaluate(() => sessionStorage.getItem("boot-seen"))).toBe("1");

    // Second load in the same session: no overlay at all.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(html).not.toHaveAttribute("data-boot", /.*/);
    await expect(boot).toBeHidden();
    expect(errors()).toEqual([]);
  });

  for (const how of ["Escape", "click", "Skip button"] as const) {
    test(`dismisses immediately on ${how}`, async ({ page }) => {
      await recordTimeline(page, ["data-boot"]);
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const boot = page.locator("#boot");
      await expect(boot).toBeVisible();
      await expect(page.locator("#main")).toHaveAttribute("inert", ""); // hydrated and armed
      if (how === "Escape") await page.keyboard.press("Escape");
      else if (how === "click") await boot.click({ position: { x: 40, y: 200 } });
      else await boot.getByRole("button", { name: /Skip intro/ }).click();
      // "Immediately" is the 160ms skip fade: input to removal on the page clock, not wall-clock.
      const timeline = await timelineAfterRemoval(page, "data-boot");
      expect(timeline.input, "the dismissing input reached the page").not.toBeNull();
      expect(timeline.attributes["data-boot"]!.off! - timeline.input!).toBeLessThan(450);
      expect(await page.evaluate(() => sessionStorage.getItem("boot-seen"))).toBe("1");
      await expect(page.locator("#main")).not.toHaveAttribute("inert", /.*/);
    });
  }

  test("a #about hash skips the boot", async ({ page }) => {
    await page.goto("/#about", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveAttribute("data-boot", /.*/);
    await expect(page.locator("#boot")).toBeHidden();
  });

  // "all static" is the literal spec case (CSS is blocked too); "scripts only" keeps the styles so
  // the overlay really is on screen until the failsafe.
  for (const [label, pattern] of [
    ["all of _next/static", "**/_next/static/**"],
    ["scripts only", /\/_next\/static\/.*\.js(\?|$)/],
  ] as const) {
    test(`failsafe: with the client bundle blocked (${label}) the overlay is gone by 2.7s`, async ({
      page,
    }) => {
      await recordTimeline(page, ["data-boot"]);
      await page.route(pattern, (route) => route.abort());
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("data-boot", "1");
      if (label === "scripts only") await expect(page.locator("#boot")).toBeVisible();
      // The deadline is measured from navigation start, which is the page's performance.now() origin.
      const timeline = await timelineAfterRemoval(page, "data-boot");
      expect(timeline.attributes["data-boot"]!.off!).toBeLessThan(2700);
      await expect(page.locator("#boot")).toBeHidden();
      await expect(page.locator("#main")).not.toHaveAttribute("inert", /.*/);
    });
  }

  test.describe("JavaScript disabled", () => {
    test.use({ javaScriptEnabled: false });
    test("no overlay and no inert content", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("#boot")).toBeHidden();
      await expect(page.locator("main#main")).toBeVisible();
      await expect(page.locator("#main")).not.toHaveAttribute("inert", /.*/);
    });
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no boot, everything revealed at once, count-up shows final values", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveAttribute("data-boot", /.*/);
    await page.waitForLoadState("networkidle");
    const hidden = await page.evaluate(
      () =>
        Array.from(document.querySelectorAll("[data-reveal]")).filter(
          (el) => getComputedStyle(el).opacity !== "1" || getComputedStyle(el).transform !== "none",
        ).length,
    );
    expect(hidden).toBe(0);
    await page.locator("#publications").scrollIntoViewIfNeeded();
    const live = page.locator("#publications .count-up-stack > span:last-child");
    await expect(live).toHaveText(String(await live.textContent()));
    const final = await page.locator("#publications .count-up .sr-only").first().textContent();
    expect(await live.first().textContent()).toBe(final);
    // The progress bar still works under reduced motion (it is data, not motion).
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
    );
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.querySelector(".scroll-progress")!.getBoundingClientRect().width /
            window.innerWidth,
        ),
      )
      .toBeGreaterThan(0.98);
  });
});

test.describe("reveal", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  test("below-the-fold [data-reveal] elements get data-revealed after scrolling", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    test.slow(); // a frame-by-frame scroll through the whole page
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    // Elements under display:none (the chip at xl, the meta below sm) cannot intersect; ignore them.
    const pending = () =>
      page.evaluate(
        () =>
          Array.from(document.querySelectorAll("[data-reveal]:not([data-revealed])")).filter(
            (el) => el.getClientRects().length > 0,
          ).length,
      );
    expect(await pending()).toBeGreaterThan(0);
    expect(await page.locator("html").getAttribute("data-reveal-all")).toBeNull();
    await scrollThrough(page);
    await expect.poll(pending).toBe(0);
    // The last elements were only just revealed: let their fade (and its delay) finish, then look.
    await page.evaluate(async () => {
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a instanceof CSSTransition)
          .map((a) => a.finished.catch(() => null)),
      );
      await new Promise((r) => requestAnimationFrame(r));
    });
    const stillHidden = await page.evaluate(
      () =>
        Array.from(document.querySelectorAll("[data-reveal]")).filter(
          (el) => el.getClientRects().length > 0 && getComputedStyle(el).opacity === "0",
        ).length,
    );
    expect(stillHidden).toBe(0);
  });

  test.describe("JavaScript disabled", () => {
    test.use({ javaScriptEnabled: false });
    test("everything is visible", async ({ page }) => {
      await page.goto("/");
      const result = await page.evaluate(() =>
        Array.from(document.querySelectorAll("[data-reveal]")).map((el) => {
          const cs = getComputedStyle(el);
          return { opacity: cs.opacity, transform: cs.transform };
        }),
      );
      expect(result.length).toBeGreaterThan(0);
      for (const r of result) {
        expect(r.opacity).toBe("1");
        expect(r.transform).toBe("none");
      }
    });
  });

  for (const [label, pattern] of [
    ["all of _next/static", "**/_next/static/**"],
    ["scripts only", /\/_next\/static\/.*\.js(\?|$)/],
  ] as const) {
    test(`failsafe: with the client bundle blocked (${label}) data-reveal-all is set by 3.2s`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name === "reduced-motion");
      await recordTimeline(page, ["data-reveal-all"]);
      await page.route(pattern, (route) => route.abort());
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const html = page.locator("html");
      await expect(html).toHaveAttribute("data-js", "1");
      if (label === "scripts only") {
        // Styles are loaded, so below-the-fold content is hidden until the failsafe fires.
        const opacity = () =>
          page.evaluate(
            () =>
              getComputedStyle(document.querySelector("#projects-title")!.parentElement!).opacity,
          );
        expect(await opacity()).toBe("0");
      }
      const timeline = await timelineAfterAppearance(page, "data-reveal-all");
      expect(timeline.attributes["data-reveal-all"]!.on!).toBeLessThan(3200);
      const opacities = await page.evaluate(() =>
        Array.from(document.querySelectorAll("[data-reveal]")).map(
          (el) => getComputedStyle(el).opacity,
        ),
      );
      expect(opacities.length).toBeGreaterThan(0);
      expect(opacities.every((o) => o === "1")).toBe(true);
    });
  }
});

test.describe("count-up", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  test("SSR HTML carries the final values", async ({ request }) => {
    const html = await (await request.get("/")).text();
    const rated = ratingSnapshot.contests.length;
    expect(html).toContain(`<span class="sr-only">${rated}</span>`);
    expect(html).toMatch(/<span class="count-up-ghost">\d+<\/span><span>\d+<\/span>/);
    // The animated node also server-renders the final text, so nothing depends on JS.
    expect(html).toContain(`<span class="count-up-ghost">${rated}</span><span>${rated}</span>`);
  });

  test("animates up to the final value once in view, with no layout shift", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    test.skip(testInfo.project.name === "mobile", "the meta line is hidden below 640px");
    test.slow(); // a frame-by-frame scroll through the whole page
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
    const rated = String(ratingSnapshot.contests.length);
    const live = page.locator("#competitive-programming .count-up-stack > span:last-child");
    await scrollThrough(page);
    await page.locator("#competitive-programming").scrollIntoViewIfNeeded();
    // The count starts once the motion chunk has loaded (as slow as the machine is) and takes 1.4s
    // of in-page time after that: wait for the real final state, bounded by the test timeout.
    await expect(live).toHaveText(rated, { timeout: 0 });
    // A frame after the final text, so any shift it caused has been reported.
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBeLessThanOrEqual(0.01);
  });

  test("the stacked ghost keeps the box at its final width", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const widths = await page.evaluate(() => {
      const stack = document.querySelector("#about .count-up-stack") as HTMLElement;
      const ghost = stack.querySelector(".count-up-ghost") as HTMLElement;
      return {
        stack: stack.getBoundingClientRect().width,
        ghost: ghost.getBoundingClientRect().width,
      };
    });
    expect(widths.stack).toBeCloseTo(widths.ghost, 1);
  });
});
