import { expect, test, type Page } from "@playwright/test";
import { skipBoot } from "./helpers";

type Spy = Window & {
  __writes?: { frame: number; value: string }[];
  __draws?: number;
};

const project = () => test.info().project.name;

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

/** Counts every canvas paint (one clearRect each). */
async function spyDraws(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as Spy;
    w.__draws = 0;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      w.__draws = (w.__draws ?? 0) + 1;
      return clear.apply(this, args);
    };
  });
}
const draws = (page: Page) => page.evaluate(() => (window as Spy).__draws ?? 0);
const resetDraws = (page: Page) =>
  page.evaluate(() => {
    (window as Spy).__draws = 0;
  });

/**
 * Records every change of the primary CTA's inline `transform`, stamped with the animation frame
 * it happened in. (Blink exposes no per-property setter to hook, so this reads the style
 * attribute mutation records: an unthrottled implementation changes it once per pointer event.)
 */
async function spyMagneticWrites(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as Spy;
    w.__writes = [];
    const el = document.querySelector<HTMLElement>(".hero-cta-primary .magnetic-inner")!;
    const transformOf = (style: string | null) =>
      /(?:^|;)\s*transform:\s*([^;]*)/.exec(style ?? "")?.[1]?.trim() ?? "";
    new MutationObserver((records) => {
      const states = [...records.map((r) => r.oldValue), el.getAttribute("style")].map(transformOf);
      for (let i = 1; i < states.length; i++) {
        if (states[i] !== states[i - 1]) {
          w.__writes!.push({ frame: document.timeline.currentTime as number, value: states[i]! });
        }
      }
    }).observe(el, { attributes: true, attributeFilter: ["style"], attributeOldValue: true });
  });
}
const writes = (page: Page) =>
  page.evaluate(() => (window as Spy).__writes ?? ([] as { frame: number; value: string }[]));
const nextFrames = (page: Page, n = 4) =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let left = count;
        const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    n,
  );

test.describe("magnetic: at most one style write per frame", () => {
  test("a burst of pointer events issues one write; repeating a position issues none", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "fine pointer with motion allowed");
    await page.goto("/");
    await page.waitForTimeout(1200);
    await page.mouse.move(5, 5);
    await spyMagneticWrites(page);
    const box = (await page.locator(".hero-cta-primary").boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    // 40 synthetic moves inside one task, all inside the 24px zone: far more events than frames.
    await page.evaluate(
      ([x, y, w, h]) => {
        for (let i = 0; i < 40; i++) {
          window.dispatchEvent(
            new PointerEvent("pointermove", {
              pointerType: "mouse",
              clientX: x! + w! / 2 + 4 + i * 0.3,
              clientY: y! + h! / 2 + 3 + i * 0.2,
              bubbles: true,
            }),
          );
        }
      },
      [box.x, box.y, box.width, box.height],
    );
    await nextFrames(page, 4);
    const first = await writes(page);
    expect(first).toHaveLength(1);
    expect(first[0]!.value).toMatch(/^translate3d\(/);

    // Same position again: the transform string is unchanged, so no write at all.
    await page.evaluate(
      ([x, y, w, h]) => {
        window.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerType: "mouse",
            clientX: x! + w! / 2 + 4 + 39 * 0.3,
            clientY: y! + h! / 2 + 3 + 39 * 0.2,
            bubbles: true,
          }),
        );
      },
      [box.x, box.y, box.width, box.height],
    );
    await nextFrames(page, 4);
    expect(await writes(page)).toHaveLength(1);

    // A real, fast mouse sweep: never two writes stamped with the same frame.
    await page.mouse.move(cx, cy);
    await page.mouse.move(cx + box.width / 2 + 16, cy + box.height / 2 + 16, { steps: 60 });
    await nextFrames(page, 4);
    const all = await writes(page);
    expect(all.length).toBeGreaterThan(1);
    const perFrame = new Map<number, number>();
    for (const w of all) perFrame.set(w.frame, (perFrame.get(w.frame) ?? 0) + 1);
    expect(Math.max(...perFrame.values())).toBe(1);
  });

  test("touch pointer events do not move the button", async ({ page }) => {
    test.skip(project() !== "desktop", "fine pointer with motion allowed");
    await page.goto("/");
    await page.waitForTimeout(1200);
    await spyMagneticWrites(page);
    const box = (await page.locator(".hero-cta-primary").boundingBox())!;
    await page.evaluate(
      ([x, y, w, h]) => {
        for (let i = 0; i < 5; i++) {
          window.dispatchEvent(
            new PointerEvent("pointermove", {
              pointerType: "touch",
              clientX: x! + w! + 6,
              clientY: y! + h! + 6,
              bubbles: true,
            }),
          );
        }
      },
      [box.x, box.y, box.width, box.height],
    );
    await nextFrames(page, 4);
    expect((await writes(page)).filter((w) => w.value !== "")).toEqual([]);
    expect(
      await page.locator(".hero-cta-primary .magnetic-inner").evaluate((el) => el.style.transform),
    ).toBe("");
  });

  test("leaving the page returns the button to rest in a single write", async ({ page }) => {
    test.skip(project() !== "desktop", "fine pointer with motion allowed");
    await page.goto("/");
    await page.waitForTimeout(1200);
    const box = (await page.locator(".hero-cta-primary").boundingBox())!;
    await page.mouse.move(box.x + box.width + 10, box.y + box.height + 10, { steps: 3 });
    await nextFrames(page, 4);
    await spyMagneticWrites(page);
    await page.evaluate(() => document.documentElement.dispatchEvent(new Event("pointerleave")));
    await nextFrames(page, 2);
    const w = await writes(page);
    expect(w).toHaveLength(1);
    expect(w[0]!.value).toBe("");
  });
});

test.describe("scroll cue clears the CTAs and the proof strip", () => {
  for (const [width, height] of [
    [1024, 736],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ] as const) {
    test(`${width}x${height}`, async ({ page }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly");
      await page.setViewportSize({ width, height });
      await page.goto("/");
      await page.waitForTimeout(1200);
      const cue = (await page.locator(".hero-cue").boundingBox())!;
      expect(cue.y).toBeGreaterThanOrEqual(0);
      expect(cue.y + cue.height).toBeLessThanOrEqual(height);
      const boxes = await page
        .locator(".hero-ctas a, .hero-proof, .hero-proof li, .hero-lead, .hero-sub, h1")
        .evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            return { n: el.className || el.tagName, x: r.x, y: r.y, w: r.width, h: r.height };
          }),
        );
      expect(boxes.length).toBeGreaterThanOrEqual(5);
      for (const o of boxes) {
        const apart =
          cue.x + cue.width <= o.x ||
          o.x + o.w <= cue.x ||
          cue.y + cue.height <= o.y ||
          o.y + o.h <= cue.y;
        expect(apart, `cue overlaps ${o.n}`).toBe(true);
      }
    });
  }
});

test.describe("theme toggle repaints the field exactly once", () => {
  test("static frame (reduced motion)", async ({ page }) => {
    test.skip(project() !== "reduced-motion", "reduced-motion project only");
    await spyDraws(page);
    await page.goto("/");
    await expect(page.locator("canvas.hero-canvas")).toHaveAttribute("data-ready", "1");
    await page.waitForTimeout(500);
    await resetDraws(page);
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await page.waitForTimeout(600);
    expect(await draws(page)).toBe(1);
    await resetDraws(page);
    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await page.waitForTimeout(600);
    expect(await draws(page)).toBe(1);
  });

  test("animated field scrolled out of view (loop stopped)", async ({ page }) => {
    test.skip(project() !== "desktop", "desktop geometry");
    await spyDraws(page);
    await page.goto("/");
    await expect(page.locator("canvas.hero-canvas")).toHaveAttribute("data-ready", "1");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(800);
    const before = await draws(page);
    await page.waitForTimeout(400);
    expect(await draws(page)).toBe(before); // loop really is stopped
    await resetDraws(page);
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await page.waitForTimeout(600);
    expect(await draws(page)).toBe(1);
  });
});
