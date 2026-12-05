import type { Locator, Page } from "@playwright/test";

/** Suppress the intro boot overlay (T3) for every page load in this context. */
export async function skipBoot(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("boot-seen", "1");
    } catch {
      /* storage blocked: the boot treats that as seen */
    }
  });
}

/**
 * Collect `pageerror` and `console.error` events. Call `errors()` at the end of a test and
 * assert it is empty (spec 8, rule d).
 */
export function collectErrors(page: Page): () => string[] {
  const seen: string[] = [];
  page.on("pageerror", (err) => seen.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") seen.push(`console.error: ${msg.text()}`);
  });
  return () => [...seen];
}

/** Times captured inside the page (ms on the page's own `performance.now()` clock). */
export interface PageTimeline {
  /** When each watched <html> attribute appeared / disappeared, or null if it has not (yet). */
  attributes: Record<string, { on: number | null; off: number | null }>;
  /** The intro overlay's own exit animation start (the boot's start marker), or null. */
  bootStart: number | null;
  /** The first keydown or click the page received. */
  input: number | null;
}

/**
 * Record, inside the page, when watched <html> attributes appear and disappear, when the intro
 * overlay's own animation started, and when the first key or click arrived. Assertions about "how
 * long did X take" then compare in-page clock deltas, which do not move when the test runner, the
 * browser process or the server are starved by parallel workers (wall-clock budgets measured from
 * Playwright's side do). Call before `page.goto`.
 */
export async function recordTimeline(page: Page, attributeNames: string[]): Promise<void> {
  await page.addInitScript((names: string[]) => {
    const rec: PageTimeline = { attributes: {}, bootStart: null, input: null };
    for (const n of names) rec.attributes[n] = { on: null, off: null };
    (window as unknown as { __timeline: PageTimeline }).__timeline = rec;
    const sync = () => {
      const root = document.documentElement;
      if (!root) return;
      for (const n of names) {
        const entry = rec.attributes[n]!;
        const has = root.hasAttribute(n);
        if (has && entry.on === null) entry.on = performance.now();
        else if (!has && entry.on !== null && entry.off === null) entry.off = performance.now();
      }
    };
    new MutationObserver(sync).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: names,
    });
    sync();
    let frames = 0;
    const findStart = () => {
      const anim = document
        .getElementById("boot")
        ?.getAnimations()
        .find((a) => (a as CSSAnimation).animationName === "boot-out");
      if (anim && anim.startTime !== null) rec.bootStart = Number(anim.startTime);
      else if (++frames < 600) requestAnimationFrame(findStart);
    };
    requestAnimationFrame(findStart);
    for (const type of ["keydown", "click"])
      document.addEventListener(
        type,
        () => {
          rec.input ??= performance.now();
        },
        true,
      );
  }, attributeNames);
}

/** Wait (condition-driven, generous timeout) until `attribute` has been removed, then return the timeline. */
export async function timelineAfterRemoval(page: Page, attribute: string): Promise<PageTimeline> {
  await page.waitForFunction(
    (name) =>
      (window as unknown as { __timeline: PageTimeline }).__timeline.attributes[name]?.off != null,
    attribute,
    { timeout: 20_000 },
  );
  return readTimeline(page);
}

/** Wait until `attribute` has appeared, then return the timeline. */
export async function timelineAfterAppearance(
  page: Page,
  attribute: string,
): Promise<PageTimeline> {
  await page.waitForFunction(
    (name) =>
      (window as unknown as { __timeline: PageTimeline }).__timeline.attributes[name]?.on != null,
    attribute,
    { timeout: 20_000 },
  );
  return readTimeline(page);
}

export function readTimeline(page: Page): Promise<PageTimeline> {
  return page.evaluate(() => (window as unknown as { __timeline: PageTimeline }).__timeline);
}

/**
 * Click a link and return `scrollX/scrollY` as the page saw them at the instant of the click event
 * (a capturing listener, so it runs before the app's own handler). Playwright may scroll a target
 * again between hover and click (a moving or partly covered row, an edge), so a position read
 * before `click()` is not the position the dialog was opened from; this one is.
 */
export async function clickRecordingScroll(
  page: Page,
  target: Locator,
): Promise<{ x: number; y: number }> {
  await page.evaluate(() => {
    const w = window as unknown as { __clickScroll: { x: number; y: number } | null };
    w.__clickScroll = null;
    document.addEventListener(
      "click",
      () => {
        w.__clickScroll ??= { x: window.scrollX, y: window.scrollY };
      },
      { capture: true, once: true },
    );
  });
  await target.click();
  const at = await page.evaluate(
    () => (window as unknown as { __clickScroll: { x: number; y: number } | null }).__clickScroll,
  );
  if (!at) throw new Error("the click never reached the page");
  return at;
}
