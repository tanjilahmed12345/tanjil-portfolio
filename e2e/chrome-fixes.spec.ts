import { expect, test, type Page } from "@playwright/test";
import { THEME_COLORS } from "../src/lib/theme-script";
import { skipBoot } from "./helpers";

/** Index of a rendered count-up that starts below the fold, or -1. */
const belowFoldCountUp = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".count-up")).findIndex(
      (el) => el.getClientRects().length > 0 && el.getBoundingClientRect().top > innerHeight,
    ),
  );

test.describe("review fixes", () => {
  test("count-up falls back to the final value when the lazy motion chunk fails to load", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "reduced-motion");
    await skipBoot(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Next preloads the `import("motion")` chunk with the page, so it cannot be isolated by URL
    // (hashed names) or by request timing. Identify it by content instead: the only chunk that
    // carries motion's easing code ("cubic-bezier(") is aborted, every time it is requested.
    let aborted = 0;
    await page.route("**/_next/static/chunks/**/*.js", async (route) => {
      const response = await route.fetch();
      if ((await response.text()).includes("cubic-bezier(")) {
        aborted++;
        await route.abort("failed");
      } else {
        await route.fulfill({ response });
      }
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const idx = await belowFoldCountUp(page);
    test.skip(idx < 0, "no visible below-the-fold CountUp at this viewport");
    const count = page.locator(".count-up").nth(idx);
    const live = count.locator(".count-up-stack > span:last-child");
    const final = (await count.locator(".sr-only").textContent())!;
    expect(await live.textContent()).toMatch(/^[^1-9]*0[^1-9]*$/); // armed at zero

    await page.evaluate(
      (i) =>
        document
          .querySelectorAll(".count-up")
          [i]!.scrollIntoView({ block: "center", behavior: "instant" }),
      idx,
    );
    await expect(live).toHaveText(final);
    expect(aborted).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  });

  test("a Tailwind utility beats a component class (components sit in a lower layer)", async ({
    page,
  }) => {
    await skipBoot(page);
    await page.goto("/");
    const result = await page.evaluate(() => {
      const btn = document.querySelector<HTMLElement>(".site-footer .btn.btn-sm")!;
      const before = getComputedStyle(btn);
      const base = { position: before.position, height: before.height };
      btn.classList.add("sr-only"); // utility: position absolute, height 1px
      const after = getComputedStyle(btn);
      const res = { base, position: after.position, height: after.height };
      btn.classList.remove("sr-only");
      return res;
    });
    expect(result.base).toEqual({ position: "relative", height: "36px" }); // .btn / .btn-sm
    expect(result.position).toBe("absolute");
    expect(result.height).toBe("1px");
  });

  test("theme-ready is set with data-hydrated, independent of the toggle", async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-hydrated", "");
    await expect(page.locator("html")).toHaveClass(/theme-ready/);
  });

  test("a theme change in another tab (storage event) is applied with a single theme-color meta", async ({
    page,
  }) => {
    await skipBoot(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-hydrated", "");
    for (const theme of ["light", "dark"] as const) {
      await page.evaluate(
        (t) => window.dispatchEvent(new StorageEvent("storage", { key: "theme", newValue: t })),
        theme,
      );
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
    }
    // Unrelated keys and invalid values are ignored.
    await page.evaluate(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "other", newValue: "light" }));
      window.dispatchEvent(new StorageEvent("storage", { key: "theme", newValue: "purple" }));
    });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("boot: function keys are left alone, other keys skip, and skipping while fading out is a no-op", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "reduced-motion",
      "the boot never arms under reduced motion",
    );
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-hydrated", "");
    test.skip((await html.getAttribute("data-boot")) !== "1", "boot already finished");
    const press = (key: string) =>
      page.evaluate((k) => {
        const e = new KeyboardEvent("keydown", { key: k, cancelable: true, bubbles: true });
        document.dispatchEvent(e);
        return e.defaultPrevented;
      }, key);

    // Wait for the natural exit animation, then press a key: nothing may change.
    await page.waitForFunction(() =>
      document
        .getElementById("boot")
        ?.getAnimations()
        .some((a) => {
          const t = a.effect?.getComputedTiming();
          return (
            (a as CSSAnimation).animationName === "boot-out" &&
            !!t &&
            Number(t.localTime ?? 0) >= Number(t.delay ?? 0)
          );
        }),
    );
    expect(await press("a")).toBe(false);
    await expect(page.locator("#boot")).not.toHaveAttribute("data-leaving", "");
    await expect(html).not.toHaveAttribute("data-boot", "1");

    // Fresh session: F-keys pass through, a letter skips and is consumed.
    await page.evaluate(() => sessionStorage.removeItem("boot-seen"));
    await page.reload();
    await expect(html).toHaveAttribute("data-hydrated", "");
    test.skip((await html.getAttribute("data-boot")) !== "1", "boot already finished");
    expect(await press("F12")).toBe(false);
    await expect(page.locator("#boot")).not.toHaveAttribute("data-leaving", "");
    expect(await press("a")).toBe(true);
    await expect(html).not.toHaveAttribute("data-boot", "1");
  });
  test("active-section lock without scrollend support: holds the target during a long smooth scroll, then releases", async ({
    page,
    isMobile,
  }, testInfo) => {
    test.skip(isMobile, "the index lives in the disclosure menu below 768px");
    test.skip(
      testInfo.project.name === "reduced-motion",
      "instant scroll: no smooth scroll to hold",
    );
    await skipBoot(page);
    await page.addInitScript(() => {
      // Hide scrollend support before any page script runs: no handler property, no events.
      Object.defineProperty(window, "onscrollend", {
        value: undefined,
        configurable: true,
        writable: true,
      });
      window.addEventListener("scrollend", (e) => e.stopImmediatePropagation(), true);
      document.addEventListener("scrollend", (e) => e.stopImmediatePropagation(), true);
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    expect(
      await page.evaluate(() => typeof (window as { onscrollend?: unknown }).onscrollend),
    ).toBe("undefined");

    const nav = page.getByRole("navigation", { name: "Sections", exact: true });
    // Record every aria-current value the nav ever shows.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __seen: string[] }).__seen = seen;
      const read = () => {
        const cur = document.querySelector('nav[aria-label="Sections"] [aria-current="location"]');
        const href = cur?.getAttribute("href") ?? null;
        if (href && seen[seen.length - 1] !== href) seen.push(href);
      };
      new MutationObserver(read).observe(document.querySelector('nav[aria-label="Sections"]')!, {
        attributes: true,
        subtree: true,
        attributeFilter: ["aria-current"],
      });
    });

    // Click and last scroll timestamps on the page clock: the budget below is about how long the
    // lock took to release, which must not include test-runner latency.
    await page.evaluate(() => {
      const w = window as unknown as { __clickAt: number | null; __lastScrollAt: number };
      w.__clickAt = null;
      w.__lastScrollAt = 0;
      document.addEventListener("click", () => (w.__clickAt ??= performance.now()), true);
      window.addEventListener("scroll", () => (w.__lastScrollAt = performance.now()), {
        passive: true,
      });
    });
    const target = nav.locator('a[href="#contact"]');
    await target.click();
    await expect(target).toHaveAttribute("aria-current", "location", { timeout: 500 });
    // Wait for the scroll to actually finish (stable for 400ms, i.e. longer than the lock's 120ms).
    let last = -1;
    let stableSince = Date.now();
    await expect
      .poll(
        async () => {
          const y = await page.evaluate(() => window.scrollY);
          if (y !== last) {
            last = y;
            stableSince = Date.now();
          }
          return Date.now() - stableSince >= 400;
        },
        { intervals: [50], timeout: 8000 },
      )
      .toBe(true);
    expect(last).toBeGreaterThan(1000); // it really was a far-away target
    await expect(target).toHaveAttribute("aria-current", "location");
    await expect(nav.locator('[aria-current="location"]')).toHaveCount(1);
    // Never an intermediate section, not even briefly.
    expect(await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)).toEqual([
      "#contact",
    ]);

    // The lock was released by the position-stable path, well before the 5s ceiling and without
    // any scrollend: a later scroll-position change moves the active link again.
    const { clickAt, lastScrollAt } = await page.evaluate(() => {
      const w = window as unknown as { __clickAt: number; __lastScrollAt: number };
      return { clickAt: w.__clickAt, lastScrollAt: w.__lastScrollAt };
    });
    expect(lastScrollAt - clickAt + 400, "click to stable on the page clock (ms)").toBeLessThan(
      4500,
    );
    await page.evaluate(() => {
      const el = document.getElementById("stack")!;
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 100, behavior: "instant" });
    });
    await expect(nav.locator('a[href="#stack"]')).toHaveAttribute("aria-current", "location", {
      timeout: 1000,
    });
  });

  test("boot: real F5 and F12 key presses do not skip the overlay, a letter does", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "reduced-motion",
      "the boot never arms under reduced motion",
    );
    // The boot dismisses itself on a timer. Pause the page clock so the overlay stays up however
    // slowly the key presses below are delivered on a loaded machine; only a key press may end it.
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-hydrated", "");
    await expect(html).toHaveAttribute("data-boot", "1"); // must be armed: fail, not skip
    await page.evaluate(() => {
      // The overlay's CSS exit animation runs on real time, not the page clock: once it has begun,
      // a key press is deliberately a no-op. Hold it so the key below always meets a live boot.
      document
        .getElementById("boot")
        ?.getAnimations()
        .forEach((anim) => anim.pause());
      const log: boolean[] = [];
      (window as unknown as { __prevented: boolean[] }).__prevented = log;
      window.addEventListener("keydown", (e) => log.push(e.defaultPrevented)); // after the boot's
    });
    await page.keyboard.press("F5");
    await page.keyboard.press("F12");
    expect(
      await page.evaluate(() => (window as unknown as { __prevented: boolean[] }).__prevented),
    ).toEqual([false, false]);
    await expect(page.locator("#boot")).not.toHaveAttribute("data-leaving", "");
    await expect(html).toHaveAttribute("data-boot", "1");
    await expect(page.locator("#main")).toHaveAttribute("inert", "");
    await page.keyboard.press("a");
    await expect(page.locator("#boot")).toHaveAttribute("data-leaving", "");
    await page.clock.runFor(1000); // the 160ms skip fade runs on the paused page clock
    await expect(html).not.toHaveAttribute("data-boot", "1");
  });

  test("cross-tab: a theme change in one page reaches a second page of the same context", async ({
    page,
    context,
  }) => {
    await skipBoot(page);
    await page.goto("/");
    const other = await context.newPage();
    await other.goto("/");
    for (const p of [page, other]) {
      await expect(p.locator("html")).toHaveAttribute("data-hydrated", "");
      await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
    }
    await page.locator(".site-header .theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    // Real storage event, delivered by the browser to the other page.
    await expect(other.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(other.locator('meta[name="theme-color"]')).toHaveCount(1);
    await expect(other.locator('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      THEME_COLORS.light,
    );
    await expect(other.locator(".site-header .theme-toggle")).toHaveAccessibleName(
      "Switch to dark theme",
    );
    await other.locator(".site-header .theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      THEME_COLORS.dark,
    );
    await other.close();
  });
});
