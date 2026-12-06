import { expect, test, type Locator, type Page } from "@playwright/test";
import { profile } from "../src/content/profile";
import { collectErrors, skipBoot } from "./helpers";

type W = Window & { __lcp?: { tag: string; inH1: boolean; size: number }[]; __ptr?: number };

const project = () => test.info().project.name;
const panelOf = (page: Page): Locator => page.getByRole("region", { name: "Recent submissions" });

/** Translation of an element's computed transform: [0, 0] for `none`. */
async function translation(loc: Locator): Promise<[number, number]> {
  return loc.evaluate((el) => {
    const t = getComputedStyle(el).transform;
    if (t === "none") return [0, 0] as [number, number];
    const m = new DOMMatrixReadOnly(t);
    return [m.m41, m.m42] as [number, number];
  });
}

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

test.describe("magnetic buttons", () => {
  const targets: [string, string][] = [["View projects", ".hero-cta-primary"]];

  for (const [label, host] of targets) {
    test(`${label}: follows a fine pointer by at most 6px and returns to rest on leave`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "fine pointer with motion allowed");
      await page.goto("/");
      await page.waitForTimeout(1200); // entrance animation finished
      const inner = page.locator(`${host} .magnetic-inner`);
      const box = (await page.locator(host).boundingBox())!;
      expect(await translation(inner)).toEqual([0, 0]);

      // Inside the 24px zone, off-centre to the lower right: a pull toward the pointer.
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.move(box.x + box.width + 14, box.y + box.height + 14, { steps: 4 });
      await page.waitForTimeout(400);
      const [tx, ty] = await translation(inner);
      expect(tx).toBeGreaterThan(0.5);
      expect(ty).toBeGreaterThan(0.5);
      expect(Math.abs(tx)).toBeLessThanOrEqual(6.01);
      expect(Math.abs(ty)).toBeLessThanOrEqual(6.01);

      // Far outside the zone: released, the spring settles back to exactly the rest position.
      await page.mouse.move(box.x + box.width + 400, box.y + box.height + 150, { steps: 4 });
      await page.waitForTimeout(1000);
      expect(await translation(inner)).toEqual([0, 0]);
      expect(await inner.evaluate((el) => (el as HTMLElement).style.transform)).toBe("");
    });
  }

  test("the travel is capped at 6px even for a far corner of the zone", async ({ page }) => {
    test.skip(project() !== "desktop", "fine pointer with motion allowed");
    await page.goto("/");
    await page.waitForTimeout(1200);
    const inner = page.locator(".hero-cta-primary .magnetic-inner");
    const box = (await page.locator(".hero-cta-primary").boundingBox())!;
    await page.mouse.move(box.x - 20, box.y - 20);
    await page.mouse.move(box.x - 22, box.y - 22, { steps: 3 });
    await page.waitForTimeout(400);
    const [tx, ty] = await translation(inner);
    expect(tx).toBeLessThan(0);
    expect(ty).toBeLessThan(0);
    expect(Math.max(Math.abs(tx), Math.abs(ty))).toBeLessThanOrEqual(6.01);
  });

  test("the header résumé link is a plain link: no magnetic wrapper", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("header .magnetic")).toHaveCount(0);
    await expect(page.locator("header a.resume-link")).toHaveCount(1);
  });

  test("keyboard focus never moves the button", async ({ page }) => {
    test.skip(project() !== "desktop", "fine pointer with motion allowed");
    await page.goto("/");
    await page.getByRole("link", { name: /View projects/ }).focus();
    await page.waitForTimeout(300);
    expect(await translation(page.locator(".hero-cta-primary .magnetic-inner"))).toEqual([0, 0]);
  });

  for (const [label, host] of targets) {
    test(`${label}: absent under reduced motion and on a coarse-pointer device`, async ({
      page,
    }) => {
      test.skip(project() === "desktop", "the motion-allowed project is covered above");
      await page.goto("/");
      await page.waitForTimeout(1200);
      const target = page.locator(host);
      await expect(target).toBeVisible();
      const inner = page.locator(`${host} .magnetic-inner`);
      const box = (await target.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.move(box.x + box.width + 12, box.y + box.height + 12, { steps: 4 });
      await page.waitForTimeout(400);
      expect(await translation(inner)).toEqual([0, 0]);
    });
  }
});

test.describe("header résumé link", () => {
  const cases: [number, boolean][] = [
    [320, false],
    [390, false],
    [767, false],
    [768, true],
    [1280, true],
  ];
  for (const [width, shown] of cases) {
    test(`${width}px: ${shown ? "visible" : "not visible"}`, async ({ page }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly");
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      const link = page.locator("header a.resume-link");
      await expect(link).toHaveCount(1);
      if (shown) {
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute("href", profile.resume);
      } else {
        await expect(link).toBeHidden();
        await expect(link).toHaveCSS("display", "none");
      }
    });
  }
});

test.describe("scroll cue", () => {
  const cases: [number, number, boolean][] = [
    [1280, 800, true],
    [1024, 736, true],
    [1440, 900, true],
    [1920, 1080, true],
    [1280, 1400, true], // taller than the hero's 62.5rem cap
    [1023, 800, false],
    [1280, 735, false],
    [1024, 735, false],
    [390, 844, false],
    [320, 640, false],
  ];
  for (const [width, height, shown] of cases) {
    test(`${width}x${height}: ${shown ? "visible, inside the first viewport" : "hidden"}`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly");
      await page.setViewportSize({ width, height });
      await page.goto("/");
      await page.waitForTimeout(1000);
      const cue = page.locator(".hero-cue");
      await expect(cue).toHaveCount(1);
      if (!shown) {
        await expect(cue).toBeHidden();
        return;
      }
      await expect(cue).toBeVisible();
      await expect(cue).toHaveAttribute("href", "#about");
      const box = (await cue.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      // In the first view: no scrolling needed to see it.
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      // And it clears everything else in the hero.
      for (const sel of [".hero-panel", ".hero-copy", ".hero-head", ".sub-panel"]) {
        const other = (await page.locator(sel).first().boundingBox())!;
        const apart =
          box.x + box.width <= other.x ||
          other.x + other.width <= box.x ||
          box.y + box.height <= other.y ||
          other.y + other.height <= box.y;
        expect(apart, `cue overlaps ${sel}`).toBe(true);
      }
    });
  }

  test("has a natural accessible name and jumps to #about", async ({ page }) => {
    test.skip(project() !== "desktop", "needs the wide, tall viewport");
    await page.goto("/");
    const cue = page.getByRole("link", { name: "Scroll to About", exact: true });
    await expect(cue).toBeVisible();
    await cue.click();
    await expect.poll(() => new URL(page.url()).hash).toBe("#about");
  });
});

test.describe("submissions panel pause and focus", () => {
  // Plain page.evaluate (no element resolution): these are polled hundreds of times on a paused
  // fake clock, where locator-based evaluation can stall under heavy parallel load.
  const rowTexts = (page: Page): Promise<string[]> =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('[aria-label="Recent submissions"] ol > li'), (el) =>
        (el.textContent ?? "").trim(),
      ),
    );
  const head = async (page: Page) => (await rowTexts(page))[0] ?? "";
  const now = (page: Page) => page.evaluate(() => Date.now());

  /** Advance fake time in 50ms steps until a new row appears (Running); resolves its timestamp. */
  async function untilPush(page: Page, limitMs: number): Promise<number | null> {
    let prev = await head(page);
    for (let i = 0; i < limitMs / 50; i++) {
      await page.clock.runFor(50);
      await page.waitForTimeout(15);
      const cur = await head(page);
      if (cur !== prev && cur.endsWith("Running")) return now(page);
      prev = cur;
    }
    return null;
  }

  test("Tab to a row link then Shift+Tab to Pause: the panel is not left frozen", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    await page.clock.install();
    await page.goto("/");
    await expect(panelOf(page)).toBeVisible();
    await page.waitForTimeout(400);
    await page.mouse.move(5, 5);
    const button = page.getByRole("button", { name: "Pause animation" });
    const link = panelOf(page).locator("a.sub-name").first();

    // A focused row link holds the panel still.
    await link.focus();
    await page.waitForTimeout(100);
    const frozen = await rowTexts(page);
    for (let i = 0; i < 6; i++) {
      await page.clock.runFor(1000);
      await page.waitForTimeout(40);
    }
    expect(await rowTexts(page)).toEqual(frozen);

    // Shift+Tab lands on the Pause button, which is not pressed: the cycle must run again.
    await page.keyboard.press("Shift+Tab");
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    for (let i = 0; i < 8; i++) {
      await page.clock.runFor(500);
      await page.waitForTimeout(40);
    }
    expect(await rowTexts(page)).not.toEqual(frozen);
  });

  test("a project dialog opened from a row freezes the panel; closing returns to the same project and cycling resumes", async ({
    page,
  }) => {
    test.slow(); // long fake-clock walk: three times the default timeout under parallel load
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    await page.clock.install();
    await page.goto("/");
    await expect(panelOf(page)).toBeVisible();
    // Time now moves only when `runFor` says so, so the cadence check below is exact.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 5000)));
    await page.waitForTimeout(400);
    await page.mouse.move(5, 5);
    // Let a few rows arrive first, so the opener is not an original row.
    await page.clock.runFor(6000);
    await page.waitForTimeout(100);

    const row = panelOf(page).locator("a.sub-name").nth(2);
    await row.scrollIntoViewIfNeeded();
    const name = (await row.textContent())!.trim();
    await row.click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("h3")).toHaveText(name);
    // Neither hover nor focus may be what holds the rows: only the open modal.
    await page.mouse.move(5, 5);
    await expect(page.locator("html")).toHaveAttribute("data-project-dialog-open", "");
    const frozen = await rowTexts(page);
    for (let i = 0; i < 3; i++) {
      await page.clock.runFor(3000); // each step alone is longer than a 2600ms cycle
      await page.waitForTimeout(40);
    }
    expect(await rowTexts(page)).toEqual(frozen);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-project-dialog-open");
    await expect(row).toBeFocused();
    expect((await row.textContent())!.trim()).toBe(name);
    expect(await rowTexts(page)).toEqual(frozen);

    // Hand control back to the Pause button (a focused row link would hold the panel on its own).
    const pause = page.getByRole("button", { name: "Pause animation" });
    await pause.focus();
    await expect(pause).toBeFocused();
    await page.mouse.move(5, 5);
    const first = await untilPush(page, 6000);
    expect(first).not.toBeNull();
    expect(await rowTexts(page)).not.toEqual(frozen);
    // One interval, not two: the next row is a normal 2600ms later.
    const second = await untilPush(page, 6000);
    expect(second).not.toBeNull();
    expect(Math.abs(second! - first! - 2600)).toBeLessThanOrEqual(200);
  });

  test("after pause then resume the next row arrives on schedule, not early or late", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    await page.clock.install();
    await page.goto("/");
    await expect(panelOf(page)).toBeVisible();
    // Time now moves only when `runFor` says so. Left running, real time keeps passing between the
    // steps below (as much as the machine is loaded) and skews the schedule that is measured.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 5000)));
    await page.waitForTimeout(400);
    await page.mouse.move(5, 5);
    const button = page.getByRole("button", { name: "Pause animation" });

    const pushedAt = await untilPush(page, 6000);
    expect(pushedAt).not.toBeNull();
    await page.waitForTimeout(100);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    const pausedAt = await now(page);
    await page.mouse.move(5, 5);

    // Held for far longer than a cycle: nothing may move, and no time may be "owed" on resume.
    const frozen = await rowTexts(page);
    for (let i = 0; i < 8; i++) {
      await page.clock.runFor(1000);
      await page.waitForTimeout(40);
    }
    expect(await rowTexts(page)).toEqual(frozen);

    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await page.mouse.move(5, 5);
    const resumedAt = await now(page);
    const elapsedBeforePause = pausedAt - pushedAt!;
    const expectedWait = 2600 - elapsedBeforePause;
    expect(expectedWait).toBeGreaterThan(500); // paused early in the cycle

    const nextAt = await untilPush(page, 6000);
    expect(nextAt).not.toBeNull();
    // Double speed would land about 1300ms early, a restarted full interval about
    // elapsedBeforePause late; both are far outside this window.
    expect(Math.abs(nextAt! - resumedAt - expectedWait)).toBeLessThanOrEqual(300);
    // And the cadence afterwards is the normal 2600ms.
    const after = await untilPush(page, 6000);
    expect(Math.abs(after! - nextAt! - 2600)).toBeLessThanOrEqual(200);
  });
});

test.describe("rows never overlap", () => {
  test("at rest the viewport clips and the five rows have equal height", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(1600);
    const viewport = panelOf(page).locator(".sub-viewport");
    await expect(viewport).toHaveCSS("overflow", "hidden");
    const rows = await panelOf(page)
      .locator("ol > li .sub-row")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { top: r.top, height: r.height };
        }),
      );
    expect(rows).toHaveLength(5);
    const h = rows[0]!.height;
    expect(h).toBeGreaterThan(30);
    rows.forEach((r, i) => {
      expect(Math.abs(r.height - h)).toBeLessThan(0.01);
      expect(Math.abs(r.top - rows[0]!.top - i * h)).toBeLessThan(0.5);
    });
    const vp = (await viewport.boundingBox())!;
    expect(Math.abs(vp.height - 5 * h)).toBeLessThan(0.5);
  });

  test("during live transitions no two rows ever overlap and each stays inside its slot", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    await page.goto("/");
    await page.waitForTimeout(1200);
    // Park the pointer away from the panel, then sample every frame across 3 pushes.
    await page.mouse.move(5, 5);
    const result = await page.evaluate(
      () =>
        new Promise<{ frames: number; pushes: number; bad: string[] }>((resolve) => {
          const panel = document.querySelector('[aria-label="Recent submissions"]')!;
          const vp = panel.querySelector(".sub-viewport")!;
          const firstTop = () => panel.querySelector("ol > li .sub-row")!.textContent;
          let last = firstTop();
          let pushes = 0;
          let frames = 0;
          const bad: string[] = [];
          const t0 = performance.now();
          const tick = () => {
            frames++;
            const rows = Array.from(panel.querySelectorAll(".sub-row")).map((el) =>
              el.getBoundingClientRect(),
            );
            const sorted = rows.slice().sort((a, b) => a.top - b.top);
            for (let i = 1; i < sorted.length; i++) {
              if (sorted[i]!.top < sorted[i - 1]!.bottom - 0.6) {
                bad.push(`overlap ${sorted[i - 1]!.bottom - sorted[i]!.top}px at frame ${frames}`);
              }
            }
            for (const r of rows) {
              if (Math.abs(r.height - rows[0]!.height) > 0.01) bad.push("uneven row height");
            }
            const v = vp.getBoundingClientRect();
            const visible = rows.filter((r) => r.bottom > v.top + 0.5 && r.top < v.bottom - 0.5);
            if (visible.length > 6) bad.push(`${visible.length} rows intersect the viewport`);
            const now = firstTop();
            if (now !== last) {
              pushes++;
              last = now;
            }
            if (pushes >= 3 && performance.now() - t0 > 600)
              return resolve({ frames, pushes, bad });
            if (performance.now() - t0 > 15000) return resolve({ frames, pushes, bad });
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
    );
    expect(result.pushes).toBeGreaterThanOrEqual(3);
    expect(result.frames).toBeGreaterThan(60);
    expect(result.bad).toEqual([]);
  });
});

test.describe("hero is the LCP and renders before hydration", () => {
  test("the h1 (or its text) is the last largest-contentful-paint candidate", async ({ page }) => {
    test.skip(project() !== "desktop", "one measurement is enough");
    await page.addInitScript(() => {
      const w = window as W;
      w.__lcp = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as {
          element: Element | null;
          size: number;
        }[]) {
          w.__lcp!.push({
            tag: e.element?.tagName ?? "?",
            inH1: !!e.element?.closest("h1"),
            size: e.size,
          });
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await page.goto("/");
    await page.waitForTimeout(2500);
    const entries = await page.evaluate(() => (window as W).__lcp ?? []);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[entries.length - 1]).toMatchObject({ inH1: true });
  });

  test("with every script blocked (JS on, never hydrated) the h1 is visible and opaque", async ({
    page,
  }) => {
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("h1")).toHaveText(profile.name);
    await page.waitForTimeout(1500);
    const state = await page.evaluate(() => {
      const lines = Array.from(document.querySelectorAll("h1 .hero-line-in"));
      return {
        opacity: getComputedStyle(document.querySelector("h1")!).opacity,
        hydrated: document.documentElement.hasAttribute("data-hydrated"),
        lines: lines.map((el) => {
          const r = el.getBoundingClientRect();
          return { opacity: getComputedStyle(el).opacity, top: r.top, bottom: r.bottom };
        }),
      };
    });
    expect(state.hydrated).toBe(false);
    expect(state.opacity).toBe("1");
    expect(state.lines.length).toBeGreaterThan(0);
    for (const l of state.lines) {
      expect(l.opacity).toBe("1");
      expect(l.top).toBeGreaterThanOrEqual(0);
    }
  });
});

test.describe("no horizontal overflow", () => {
  for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
    test(`${width}px`, async ({ page }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly");
      const errors = collectErrors(page);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await page.waitForTimeout(1800); // entrance transforms finished
      const { overflow, panelRight, heroRight } = await page.evaluate(() => {
        const de = document.documentElement;
        const panel = document.querySelector(".sub-panel")!.getBoundingClientRect();
        const hero = document.getElementById("hero")!.getBoundingClientRect();
        return {
          overflow: de.scrollWidth - de.clientWidth,
          panelRight: panel.right,
          heroRight: hero.right,
        };
      });
      expect(overflow).toBeLessThanOrEqual(0);
      expect(panelRight).toBeLessThanOrEqual(width + 0.5);
      expect(heroRight).toBeLessThanOrEqual(width + 0.5);
      expect(errors()).toEqual([]);
    });
  }
});

test.describe("content parity with src/content/profile.ts", () => {
  test("tagline, sub-line and availability equal the data exactly", async ({ page }) => {
    await page.goto("/");
    const dom = await page.evaluate(() => ({
      tagline: document.querySelector(".hero-lead")!.textContent,
      sub: document.querySelector(".hero-sub")!.textContent,
      chip: document.querySelector(".hero-chip")!.textContent,
    }));
    // The highlighted last word is lower-cased in the DOM (so it is read as a word, not spelled);
    // the rest of the string is compared exactly and that word case-insensitively.
    expect(dom.tagline.toLowerCase()).toBe(profile.heroTagline.toLowerCase());
    expect(dom.tagline.replace(/\bweb$/, "")).toBe(profile.heroTagline.replace(/\bWEB$/, ""));
    expect(profile.heroTagline).toMatch(/\bWEB$/);
    expect(dom.sub).toBe(profile.heroSubline);
    expect(dom.chip).toBe(profile.availability);
  });

  test("the tagline reads sensibly to assistive technology: one run, the last word in lower case", async ({
    page,
  }) => {
    await page.goto("/");
    const lead = page.locator(".hero-lead");
    await expect(lead).toHaveText("I build scalable products for the web");
    expect(await lead.evaluate((el) => (el as HTMLElement).innerText)).toBe(
      "I build scalable products for the web",
    );
    // The highlighted word is a span inside the same paragraph, not a separate node read out of
    // order, it is not hidden from assistive technology, and nothing is upper-case any more.
    await expect(lead.locator("span")).toHaveText("web");
    await expect(lead.locator("[aria-hidden]")).toHaveCount(0);
    await expect(lead).not.toHaveAttribute("aria-hidden", "true");
    await expect(lead.locator("span")).toHaveCSS("text-transform", "none");
    await expect(page.getByRole("heading", { level: 1, name: profile.name })).toHaveCount(1);
  });
});

test.describe("cycle timing", () => {
  test("a new row every 2600ms, Accepted 900ms after it appears", async ({ page }) => {
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    // Deterministic: every timer runs on a paused fake clock and the page is flushed after
    // each 25ms step, so React effects re-arm at the same fake instant they would on a real
    // clock. Nothing here depends on wall-clock time or machine load.
    const STEP = 25;
    await page.clock.install();
    await page.goto("/");
    await expect(panelOf(page)).toBeVisible();
    await page.mouse.move(5, 5);
    // `install` alone keeps the fake clock ticking with real time; pausing it makes time move
    // only when `runFor` says so.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
    const flush = () =>
      page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            let n = 0;
            const hop = () => {
              const ch = new MessageChannel();
              ch.port1.onmessage = () => {
                ch.port1.close();
                if (++n < 4) hop();
                else resolve((window as W & { __log?: unknown[] }).__log?.length ?? 0);
              };
              ch.port2.postMessage(null);
            };
            hop();
          }),
      );
    await flush();
    // Record the fake-clock time of every change of the newest row's text.
    await page.evaluate(() => {
      const w = window as W & { __log?: { t: number; text: string }[] };
      const first = () =>
        (
          document.querySelector('[aria-label="Recent submissions"] ol > li')?.textContent ?? ""
        ).trim();
      w.__log = [];
      let last = first();
      new MutationObserver(() => {
        const text = first();
        if (text !== last) {
          w.__log!.push({ t: Date.now(), text });
          last = text;
        }
      }).observe(document.querySelector('[aria-label="Recent submissions"] ol')!, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
    let seen = 0;
    for (let i = 0; i < 600 && seen < 9; i++) {
      await page.clock.runFor(STEP);
      seen = await flush();
    }
    const log = await page.evaluate(
      () => (window as W & { __log?: { t: number; text: string }[] }).__log ?? [],
    );
    const pushes = log.filter((e) => e.text.endsWith("Running")).map((e) => e.t);
    const accepts = log.filter((e) => e.text.endsWith("Accepted")).map((e) => e.t);
    expect(pushes.length).toBeGreaterThanOrEqual(4);
    expect(accepts.length).toBeGreaterThanOrEqual(4);
    // Pairing: each push is followed by its own accept before the next push.
    for (let i = 0; i < 4; i++) {
      expect(accepts[i]!).toBeGreaterThan(pushes[i]!);
      if (pushes[i + 1] !== undefined) expect(pushes[i + 1]!).toBeGreaterThan(accepts[i]!);
    }
    // Quantised to one step, so one step of tolerance is exact, not a load allowance.
    for (let i = 1; i < pushes.length; i++) {
      expect(Math.abs(pushes[i]! - pushes[i - 1]! - 2600)).toBeLessThanOrEqual(STEP);
    }
    for (const [i, a] of accepts.slice(0, 4).entries()) {
      expect(Math.abs(a - pushes[i]! - 900)).toBeLessThanOrEqual(STEP);
    }
  });
});

test.describe("reduced motion canvas", () => {
  test("a theme change repaints the single static frame in the new colours, no pointer listeners", async ({
    page,
  }) => {
    test.skip(project() !== "reduced-motion", "reduced-motion project only");
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      const w = window as W;
      w.__ptr = 0;
      const add = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, ...rest) {
        if (
          /^pointer/.test(type) &&
          this instanceof HTMLElement &&
          this.hasAttribute("data-hero")
        ) {
          w.__ptr = (w.__ptr ?? 0) + 1;
        }
        return add.call(this, type, ...(rest as [EventListenerOrEventListenerObject]));
      };
    });
    await page.goto("/");
    const canvas = page.locator("canvas.hero-canvas");
    await expect(canvas).toHaveAttribute("data-ready", "1");
    const red = () =>
      canvas.evaluate((c: HTMLCanvasElement) => {
        const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
        let best = 0;
        let r = -1;
        for (let i = 0; i < data.length; i += 4) {
          if ((data[i + 3] as number) > best) {
            best = data[i + 3] as number;
            r = data[i] as number;
          }
        }
        return r;
      });
    const dark = await red();
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await page.waitForTimeout(400);
    const light = await red();
    expect(dark).toBeGreaterThan(125);
    expect(light).toBeLessThan(115);
    expect(await page.evaluate(() => (window as W).__ptr)).toBe(0);
    expect(errors()).toEqual([]);
  });
});
