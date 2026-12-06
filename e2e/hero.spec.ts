import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { profile } from "../src/content/profile";
import { projects } from "../src/content/projects";
import { collectErrors, skipBoot } from "./helpers";

type Spy = Window & { __raf?: number; __draws?: number; __cls?: number; __ptr?: number };

const HEADER_CELLS = ["#", "Problem", "Lang", "Type", "Verdict"];
const panelOf = (page: Page): Locator => page.getByRole("region", { name: "Recent submissions" });
const canvasOf = (page: Page): Locator => page.locator("canvas.hero-canvas");

/** Text of every row, newest first, e.g. "#06ESMO BD GroupTypeScriptClientRunning". */
async function rowTexts(page: Page): Promise<string[]> {
  return panelOf(page)
    .locator("ol > li")
    .evaluateAll((els) => els.map((el) => (el.textContent ?? "").trim()));
}

async function step(page: Page, ms: number): Promise<void> {
  await page.clock.fastForward(ms);
  await page.waitForTimeout(40);
}

/** Counts requestAnimationFrame calls and clearRect calls (one per canvas paint). */
async function spyFrames(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as Spy;
    w.__raf = 0;
    w.__draws = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      w.__raf = (w.__raf ?? 0) + 1;
      return raf(cb);
    };
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      w.__draws = (w.__draws ?? 0) + 1;
      return clear.apply(this, args);
    };
  });
}

const rafCount = (page: Page) => page.evaluate(() => (window as Spy).__raf ?? 0);

async function shiftScore(page: Page): Promise<number> {
  return page.evaluate(() => (window as Spy).__cls ?? 0);
}

/** Opaque-ish blue-dominant pixels: the hot colour the pointer paints (grey dots never match). */
async function hotPixels(page: Page): Promise<number> {
  return canvasOf(page).evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return -1;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if ((data[i + 3] as number) > 60 && (data[i + 2] as number) - (data[i] as number) > 60) n++;
    }
    return n;
  });
}

/** Red channel of the most opaque pixel: the dot grey of the current theme. */
async function dotRed(page: Page): Promise<number> {
  return canvasOf(page).evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return -1;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let best = 0;
    let red = -1;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] as number;
      if (a > best) {
        best = a;
        red = data[i] as number;
      }
    }
    return red;
  });
}

const project = () => test.info().project.name;

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

test.describe("server-rendered hero (JavaScript disabled)", () => {
  test.use({ javaScriptEnabled: false });

  test("copy, five linked rows, accepted verdicts and the résumé link are in the HTML", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(profile.name);
    await expect(page.locator("h1")).toHaveCSS("opacity", "1");
    // The last word is lower-cased in the DOM (see Hero.tsx); the exact-casing check is in
    // hero-extras.spec.ts ("tagline, sub-line and availability equal the data").
    await expect(page.locator(".hero-lead")).toHaveText(profile.heroTagline, { ignoreCase: true });
    await expect(page.locator(".hero-sub")).toHaveText(profile.heroSubline);
    await expect(page.locator(".hero-chip")).toHaveText(profile.availability);

    const rows = panelOf(page).locator("ol > li");
    await expect(rows).toHaveCount(5);
    const first = projects.slice(0, 5).reverse(); // newest (#05) on top
    const links = panelOf(page).locator("ol a.sub-name");
    await expect(links).toHaveText(first.map((p) => p.name));
    for (const [i, p] of first.entries()) {
      await expect(links.nth(i)).toHaveAttribute("href", `#project-${p.slug}`);
    }
    const verdicts = panelOf(page).locator("ol .verdict");
    await expect(verdicts).toHaveText(Array(5).fill("Accepted"));

    const resume = page.locator("#hero").getByRole("link", { name: /résumé/i });
    await expect(resume).toHaveAttribute("href", profile.resume);
    await expect(resume).toHaveAttribute("download", "");
    await expect(page.getByRole("button", { name: "Pause animation" })).toBeHidden();
  });

  test("the raw HTML contains the same facts", async ({ page }) => {
    const html = await (await page.request.get("/")).text();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    for (const p of projects.slice(0, 5)) {
      expect(html).toContain(`href="#project-${p.slug}"`);
      expect(html).toContain(p.name);
    }
    expect(html).toContain(profile.availability);
    expect(html).toContain(profile.resume);
    expect(html.match(/data-verdict="accepted"/g)?.length).toBeGreaterThanOrEqual(5);
  });
});

test.describe("submissions panel", () => {
  test("cycles every project in data order, never more than 5 rows, no layout shift", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      const w = window as Spy;
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[]) {
          if (!entry.hadRecentInput) w.__cls = (w.__cls ?? 0) + entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.clock.install();
    await page.goto("/");
    await expect(panelOf(page)).toBeVisible();
    await page.waitForTimeout(400);
    // install() leaves the fake clock running in real time, so a slow CPU-starved moment between
    // two samples could let a whole Running phase (900ms) pass unseen. Freeze it: from here only
    // step() moves time, so every sample sees the row exactly one 500ms step after the last.
    await page.clock.pauseAt(new Date(Date.now() + 50));
    const before = await panelOf(page).boundingBox();

    const expected = Array.from(
      { length: 12 },
      (_, i) => projects[(5 + i) % projects.length]!.name,
    );
    const seen: string[] = [];
    let maxRows = 0;
    let acceptedAfterRunning = 0;
    const initial = (await rowTexts(page))[0] ?? "";
    let top = projects.find((p) => initial.includes(p.name))?.name ?? "";
    expect(top).toBe(projects[4]!.name);
    let topWasRunning = false;
    for (let i = 0; i < 140 && seen.length < expected.length; i++) {
      await step(page, 500);
      const rows = await rowTexts(page);
      maxRows = Math.max(maxRows, rows.length);
      const head = rows[0] ?? "";
      const name = projects.find((p) => head.includes(p.name))?.name ?? "";
      const running = head.endsWith("Running");
      if (name !== top) {
        top = name;
        seen.push(name);
        expect(running, "a new row starts as Running").toBe(true);
      } else if (topWasRunning && head.endsWith("Accepted")) {
        acceptedAfterRunning++;
      }
      topWasRunning = running;
    }
    expect(seen).toEqual(expected);
    expect(acceptedAfterRunning).toBeGreaterThanOrEqual(11);
    expect(maxRows).toBeLessThanOrEqual(5);

    const after = await panelOf(page).boundingBox();
    expect(Math.abs((after?.height ?? 0) - (before?.height ?? -1))).toBeLessThan(0.01);
    expect(await shiftScore(page)).toBeLessThanOrEqual(0.01);
    expect(errors()).toEqual([]);
  });

  const conditions: [string, (page: Page) => Promise<void>][] = [
    ["pointer over the panel", (page) => panelOf(page).hover()],
    [
      "focus inside the panel",
      async (page) => {
        await panelOf(page).locator("a.sub-name").first().focus();
      },
    ],
    [
      "Pause animation pressed",
      async (page) => {
        const button = page.getByRole("button", { name: "Pause animation" });
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        await page.mouse.move(5, 5); // so hover is not what holds it
      },
    ],
    [
      "tab hidden",
      (page) =>
        page.evaluate(() => {
          Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
          document.dispatchEvent(new Event("visibilitychange"));
        }),
    ],
    [
      "panel scrolled out of view",
      async (page) => {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(300);
      },
    ],
  ];
  for (const [label, apply] of conditions) {
    test(`no row changes in 6s while paused: ${label}`, async ({ page }) => {
      test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
      await page.clock.install();
      await page.goto("/");
      await expect(panelOf(page)).toBeVisible();
      await page.waitForTimeout(400);
      await apply(page);
      await page.waitForTimeout(150);
      const frozen = await rowTexts(page);
      for (let i = 0; i < 6; i++) await step(page, 1000);
      expect(await rowTexts(page)).toEqual(frozen);
    });
  }

  test("the pause button toggles aria-pressed and the cycle resumes", async ({ page }) => {
    test.skip(project() !== "desktop", "motion behaviour is asserted once, on desktop");
    await page.clock.install();
    await page.goto("/");
    await page.waitForTimeout(400);
    const button = page.getByRole("button", { name: "Pause animation" });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await page.mouse.move(5, 5);
    const start = await rowTexts(page);
    for (let i = 0; i < 10; i++) await step(page, 500);
    expect(await rowTexts(page)).not.toEqual(start);
  });

  test("is a labelled region, not live, with no runtime, memory or score columns", async ({
    page,
  }) => {
    await page.goto("/");
    const panel = panelOf(page);
    await expect(panel).toBeVisible();
    await expect(panel.locator("[aria-live]")).toHaveCount(0);
    expect(await panel.getAttribute("aria-live")).toBeNull();
    await expect(panel.locator(".sub-cols > span")).toHaveText(HEADER_CELLS);
    if (project() !== "reduced-motion") {
      await expect(panel.getByRole("button", { name: "Pause animation" })).toHaveText(
        "Pause animation",
      );
    }
    const text = await panel.evaluate((el) => el.textContent ?? "");
    expect(text).not.toMatch(/\b\d+(\.\d+)?\s?(ms|KB|MB|GB)\b/i);
    expect(text).not.toMatch(/runtime|memory|score/i);
  });

  test("the whole row is a link to the project hash", async ({ page }) => {
    test.skip(project() !== "desktop", "pointer interaction");
    await page.goto("/");
    await page.waitForTimeout(300);
    // Click the Lang cell (not the name): only the stretched link can receive it.
    const cell = await panelOf(page).locator("ol > li").nth(1).locator(".sub-lang").boundingBox();
    await page.mouse.click(cell!.x + 10, cell!.y + cell!.height / 2);
    expect(new URL(page.url()).hash).toBe(`#project-${projects[3]!.slug}`);
  });

  test("the first row is reachable by keyboard and shows a focus ring", async ({ page }) => {
    test.skip(project() !== "desktop", "keyboard interaction");
    await page.goto("/");
    const link = panelOf(page).locator("a.sub-name").first();
    await link.focus();
    await expect(link).toBeFocused();
    const outline = await link.evaluate((el) => getComputedStyle(el, "::after").outlineStyle);
    expect(outline).toBe("solid");
  });
});

test.describe("reduced motion", () => {
  test("static five rows, no timers, no rAF, canvas painted once", async ({ page }) => {
    test.skip(project() !== "reduced-motion", "reduced-motion project only");
    const errors = collectErrors(page);
    await spyFrames(page);
    await page.clock.install();
    await page.goto("/");
    await expect(canvasOf(page)).toHaveAttribute("data-ready", "1");
    await page.waitForTimeout(400);
    const rows = await rowTexts(page);
    expect(rows).toHaveLength(5);
    await expect(panelOf(page).locator("ol .verdict")).toHaveText(Array(5).fill("Accepted"));
    await expect(page.getByRole("button", { name: "Pause animation" })).toBeHidden();

    await page.evaluate(() => {
      (window as Spy).__raf = 0;
    });
    await page.waitForTimeout(500);
    expect(await rafCount(page)).toBe(0);
    for (let i = 0; i < 6; i++) await step(page, 1000);
    expect(await rowTexts(page)).toEqual(rows);
    expect(await page.evaluate(() => (window as Spy).__draws)).toBe(1);
    expect(errors()).toEqual([]);
  });
});

test.describe("canvas field", () => {
  test("is aria-hidden and sized to the hero", async ({ page }) => {
    test.skip(project() !== "desktop", "desktop geometry");
    await page.goto("/");
    const canvas = canvasOf(page);
    await expect(canvas).toHaveAttribute("aria-hidden", "true");
    await expect(canvas).toHaveAttribute("data-ready", "1");
    const [c, h] = await Promise.all([canvas.boundingBox(), page.locator("#hero").boundingBox()]);
    expect(c && h).toBeTruthy();
    expect(Math.abs(c!.width - h!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(c!.height - h!.height)).toBeLessThanOrEqual(1);
    expect(await canvas.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  });

  test("pointer movement over the hero changes the canvas pixels", async ({ page }) => {
    test.skip(project() !== "desktop", "fine pointer only");
    await page.goto("/");
    await expect(canvasOf(page)).toHaveAttribute("data-ready", "1");
    await page.waitForTimeout(300);
    expect(await hotPixels(page)).toBe(0);
    const hash = () =>
      canvasOf(page).evaluate((c: HTMLCanvasElement) => {
        const s = c.toDataURL();
        let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
        return h;
      });
    const before = await hash();
    await page.mouse.move(700, 650);
    await page.mouse.move(900, 640, { steps: 12 });
    await page.waitForTimeout(500);
    expect(await hash()).not.toBe(before);
    expect(await hotPixels(page)).toBeGreaterThan(20);
  });

  test("stops drawing once the hero is scrolled out of view", async ({ page }) => {
    test.skip(project() !== "desktop", "desktop geometry");
    await spyFrames(page);
    await page.goto("/");
    await expect(canvasOf(page)).toHaveAttribute("data-ready", "1");
    await page.evaluate(() =>
      window.scrollTo(0, document.getElementById("hero")!.offsetHeight + 40),
    );
    await page.waitForTimeout(2200); // lets count-ups and the observer settle
    await page.evaluate(() => {
      (window as Spy).__raf = 0;
    });
    await page.waitForTimeout(500);
    expect(await rafCount(page)).toBeLessThanOrEqual(2);
  });

  test("redraws with the new colours when the theme changes", async ({ page }) => {
    test.skip(project() !== "desktop", "desktop geometry");
    await page.goto("/");
    await expect(canvasOf(page)).toHaveAttribute("data-ready", "1");
    await page.waitForTimeout(300);
    const dark = await dotRed(page);
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await page.waitForTimeout(400);
    const light = await dotRed(page);
    expect(dark).toBeGreaterThan(125); // rgb(138 138 148)
    expect(light).toBeLessThan(115); // rgb(102 102 111)
  });

  test("a missing 2D context removes the canvas and nothing breaks", async ({ page }) => {
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await expect(panelOf(page)).toBeVisible();
    await expect(canvasOf(page)).toHaveCount(0, { timeout: 5000 });
    expect(errors()).toEqual([]);
  });

  test("mobile: no overflow, at most 60 particles, no pointer listeners on the hero", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "mobile project only");
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      const w = window as Spy;
      w.__ptr = 0;
      const add = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, ...rest) {
        if (/^pointer(move|enter|over)$/.test(type) && this instanceof HTMLElement) {
          if (this.hasAttribute("data-hero")) w.__ptr = (w.__ptr ?? 0) + 1;
        }
        return add.call(this, type, ...(rest as [EventListenerOrEventListenerObject]));
      };
    });
    await page.goto("/");
    await expect(canvasOf(page)).toHaveAttribute("data-ready", "1");
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const particles = Number(await canvasOf(page).getAttribute("data-particles"));
    expect(particles).toBeGreaterThan(0);
    expect(particles).toBeLessThanOrEqual(60);
    expect(await page.evaluate(() => (window as Spy).__ptr)).toBe(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors()).toEqual([]);
  });

  test("desktop: the hero does listen for the pointer (control for the mobile check)", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "fine pointer only");
    await page.addInitScript(() => {
      const w = window as Spy;
      w.__ptr = 0;
      const add = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, ...rest) {
        if (
          type === "pointermove" &&
          this instanceof HTMLElement &&
          this.hasAttribute("data-hero")
        ) {
          w.__ptr = (w.__ptr ?? 0) + 1;
        }
        return add.call(this, type, ...(rest as [EventListenerOrEventListenerObject]));
      };
    });
    await page.goto("/");
    await expect(canvasOf(page)).toHaveAttribute("data-ready", "1");
    expect(await page.evaluate(() => (window as Spy).__ptr)).toBeGreaterThanOrEqual(1);
  });
});

test.describe("hero accessibility", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`axe: no serious or critical violations (${theme})`, async ({ page }) => {
      if (project() === "reduced-motion")
        test.skip(theme === "light", "covered by the other projects");
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await expect(canvasOf(page)).toHaveAttribute("data-ready", "1");
      await page.waitForTimeout(2200); // entrance animations finished: contrast is measured at rest
      // A rotating row fades in from opacity 0 (sub-in), and axe samples whatever opacity it finds,
      // so measure the resting state: pause the panel, then let any in-flight fade finish.
      // (Reduced motion never rotates and hides the control, so there is nothing to pause.)
      if (project() !== "reduced-motion") {
        await page.locator("[data-sub-pause]").click();
        await expect(page.locator("[data-sub-pause]")).toHaveAttribute("aria-pressed", "true");
        await page.waitForTimeout(900);
      }
      const results = await new AxeBuilder({ page }).analyze();
      const bad = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(
        bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
    });
  }

  test("the h1 is the only h1 and the hero is labelled by it", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("#hero")).toHaveAttribute("aria-labelledby", "hero-title");
    await expect(page.locator("#hero-title")).toHaveText(profile.name);
  });
});
