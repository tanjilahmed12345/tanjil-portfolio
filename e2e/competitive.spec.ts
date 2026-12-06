import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { achievements } from "../src/content/achievements";
import { codingProfiles } from "../src/content/coding-profiles";
import { richToPlain } from "../src/lib/rich-text";
import {
  buildSeries,
  formatContestDate,
  nearestPoint,
  projectPoints,
  rankFor,
  ratingStats,
  validateSnapshot,
  yearSummary,
} from "../src/lib/rating";
import { collectErrors, skipBoot } from "./helpers";

const project = () => test.info().project.name;
const snapshot = validateSnapshot(
  JSON.parse(readFileSync("src/content/codeforces-rating.json", "utf8")),
);
const series = buildSeries(snapshot);
const projected = projectPoints(series.points, 1000, 400, 0, series.domain);
const N = series.points.length;
// The page renders the live snapshot (`npm run cf:update` rewrites it), so expectations derive from it.
const stats = ratingStats(series);

const root = (page: Page) => page.locator("#competitive-programming .rg");
const surface = (page: Page) => page.locator("#competitive-programming .rg-surface");

async function toGraph(page: Page) {
  await page
    .locator("#competitive-programming .rg-card")
    .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(page.locator("#competitive-programming .rg-card")).toHaveAttribute(
    "data-revealed",
    "",
  );
  await expect(surface(page)).toBeVisible();
  // let the reveal transition finish so bounding boxes taken one after another agree
  await page
    .locator("#competitive-programming .rg-card")
    .evaluate((el) =>
      Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null))),
    );
}

/** Moves the mouse to a fraction of the plot width and waits for the tooltip to settle. */
async function hoverAt(page: Page, fraction: number) {
  const box = (await surface(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2);
  return box;
}

test.describe("competitive: server-rendered content (JS disabled)", () => {
  test.use({ javaScriptEnabled: false });

  test("graph text alternative, stats, year table, attribution and a fully drawn line", async ({
    page,
  }) => {
    await page.goto("/");
    const svg = page.locator("#competitive-programming svg.rg-svg");
    await expect(svg).toHaveAttribute("role", "img");
    const title = (await svg.locator("title").textContent()) ?? "";
    expect(title).toContain(`${stats.contests} contests`);
    expect(title).toContain(String(stats.first));
    expect(title).toContain(String(stats.max));
    await expect(page.locator(".rg-peak-pill")).toHaveText(`Peak ${stats.max}`);
    await expect(page.locator(".rg-stat-value")).toHaveText(
      [stats.current, stats.max, stats.contests, stats.first].map(String),
    );

    const table = page.locator("#competitive-programming table.rg-table");
    await expect(table.locator("caption")).toHaveText("Rating by year");
    await expect(table.locator("thead th")).toHaveText([
      "Year",
      "Contests",
      "Start",
      "End",
      "Peak",
    ]);
    const counts = await table
      .locator("tbody tr td:nth-child(2)")
      .evaluateAll((els) => els.map((el) => Number(el.textContent)));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(stats.contests);
    expect(counts).toEqual(yearSummary(series.points).map((r) => r.contests));

    const note = page.locator(".rg-note");
    await expect(note).toContainText("Data: Codeforces API, snapshot");
    await expect(note.locator("a")).toHaveAttribute(
      "href",
      "https://codeforces.com/profile/tanjil-ahmed",
    );
    expect(await page.locator(".rg-reveal").evaluate((e) => getComputedStyle(e).clipPath)).toBe(
      "none",
    );
    await expect(surface(page)).toBeHidden();
  });
});

test.describe("competitive: achievements, profiles, bands", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("8 achievement cards keep their marks; links only on #1, #2 and #8", async ({ page }) => {
    const items = page.locator("#competitive-programming .ach-item");
    await expect(items).toHaveCount(8);
    for (const [i, a] of achievements.entries()) {
      await expect(items.nth(i).locator(".ach-text")).toHaveText(richToPlain(a.text));
      const marks = a.text.filter((s) => typeof s !== "string").length;
      await expect(
        items.nth(i).locator(".ach-text .mark-figure, .ach-text .mark-title"),
      ).toHaveCount(marks);
    }
    const links = page.locator("#competitive-programming .ach-card[href]");
    await expect(links).toHaveCount(3);
    expect(await links.evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual([
      "https://codeforces.com/profile/tanjil-ahmed",
      "https://www.codechef.com/users/tanjilvai",
      "https://lightoj.com/user/ahmedtanjil1",
    ]);
    expect(await links.evaluateAll((els) => els.map((el) => el.getAttribute("rel")))).toEqual(
      Array(3).fill("noopener noreferrer"),
    );
    await expect(items.nth(2).locator("a")).toHaveCount(0);
  });

  test("exactly 4 profile links with icons, no empty anchors", async ({ page }) => {
    const chips = page.locator("#competitive-programming a.prof-chip");
    await expect(chips).toHaveCount(4);
    await expect(chips.locator(".prof-name")).toHaveText([
      "GitHub",
      "Codeforces",
      "CodeChef",
      "LightOJ",
    ]);
    await expect(chips.locator("img")).toHaveCount(4);
    expect(await chips.evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual(
      codingProfiles.filter((p) => p.link).map((p) => p.link),
    );
    await expect(page.locator("#competitive-programming a[href='']")).toHaveCount(0);
    await expect(page.locator("#competitive-programming a[href='#']")).toHaveCount(0);
  });

  test("rank bands are exactly Newbie, Pupil, Specialist, Expert, with text labels", async ({
    page,
  }) => {
    await expect(page.locator(".rg-band-label")).toHaveText([
      "Newbie",
      "Pupil",
      "Specialist",
      "Expert",
    ]);
    expect(
      await page
        .locator("svg.rg-svg rect.rg-band")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-band"))),
    ).toEqual(["newbie", "pupil", "specialist", "expert"]);
  });

  test("peak marker sits on the projected maximum point (within 2px)", async ({ page }) => {
    await toGraph(page);
    const plot = (await page.locator("#competitive-programming .rg-static").boundingBox())!;
    const ring = (await page.locator(".rg-peak-ring").boundingBox())!;
    const peak = projected[series.peakIndex]!;
    expect(
      Math.abs(ring.x + ring.width / 2 - (plot.x + (peak.x / 1000) * plot.width)),
    ).toBeLessThan(2);
    expect(
      Math.abs(ring.y + ring.height / 2 - (plot.y + (peak.y / 400) * plot.height)),
    ).toBeLessThan(2);
  });

  test("line draws on scroll with motion; fully drawn under reduced motion", async ({ page }) => {
    // the visible fraction of the line is the x-scale of the clip rect (see competitive-extra for
    // the pixel proof at several widths)
    const reveal = () =>
      page.locator(".rg-reveal").evaluate((g) => {
        const cs = getComputedStyle(g);
        if (cs.clipPath === "none") return 1;
        // the clip rect's right edge (x + width, set by the island) over the plot width
        const rect = document.querySelector(".rg-reveal-rect")!;
        const right = Number(rect.getAttribute("x")) + Number(rect.getAttribute("width"));
        return Math.max(0, Math.min(1, right / 1000));
      });
    if (project() === "reduced-motion") {
      expect(await reveal()).toBe(1);
      return;
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(reveal).toBeLessThan(0.05);
    await toGraph(page);
    await expect.poll(reveal).toBe(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(reveal).toBeLessThan(0.05);
  });

  test("no horizontal overflow and a readable year table at 390px", async ({ page }) => {
    test.skip(project() !== "mobile", "mobile only");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const table = page.locator("table.rg-table");
    await table.scrollIntoViewIfNeeded();
    expect(
      await table.evaluate((el) => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth),
    ).toBe(true);
  });
});

test.describe("competitive: scrub, touch and keyboard", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[]) {
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
  });

  test("pointer scrub shows the nearest contest and stays inside the plot", async ({ page }) => {
    test.skip(project() === "mobile", "pointer is covered by the touch test on mobile");
    const errors = collectErrors(page);
    await toGraph(page);
    await expect(root(page)).not.toHaveAttribute("data-active", "");
    for (const fraction of [0.002, 0.3, 0.77, 0.998]) {
      const box = await hoverAt(page, fraction);
      const hit = nearestPoint(projected, fraction * 1000)!;
      const c = series.points[hit.i]!;
      await expect(root(page)).toHaveAttribute("data-index", String(hit.i + 1));
      const tip = page.locator(".rg-tip");
      await expect(tip.locator(".rg-tip-name")).toHaveText(c.contestName);
      await expect(tip.locator(".rg-tip-meta")).toHaveText(
        `${formatContestDate(c.t)} · rank ${c.rank}`,
      );
      await expect(tip.locator(".rg-tip-band")).toHaveText(rankFor(c.rating).label);
      if (c.oldRating > 0) {
        await expect(tip.locator(".rg-tip-change")).toContainText(`${c.oldRating} → ${c.rating}`);
      }
      const t = (await tip.boundingBox())!;
      expect(t.x).toBeGreaterThanOrEqual(box.x - 1);
      expect(t.x + t.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(t.y).toBeGreaterThanOrEqual(box.y - 1);
      expect(t.y + t.height).toBeLessThanOrEqual(box.y + box.height + 1);
    }
    await page.mouse.move(2, 2);
    await expect(root(page)).not.toHaveAttribute("data-active", "");
    expect(
      await page.evaluate(() => (window as unknown as { __cls: number }).__cls),
    ).toBeLessThanOrEqual(0.01);
    expect(errors()).toEqual([]);
  });

  test("touch: tap selects a contest and the tooltip persists until a tap outside", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "touch only");
    await toGraph(page);
    const box = (await surface(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.5);
    const hit = nearestPoint(projected, 400)!;
    await expect(root(page)).toHaveAttribute("data-index", String(hit.i + 1));
    await expect(root(page)).toHaveAttribute("data-active", "");
    await page.touchscreen.tap(box.x + box.width * 0.8, box.y + box.height * 0.5);
    await expect(root(page)).toHaveAttribute(
      "data-index",
      String(nearestPoint(projected, 800)!.i + 1),
    );
    // 390px: the readout is docked in the strip under the plot, inside the card (not floating)
    const tip = (await page.locator(".rg-tip").boundingBox())!;
    const card = (await page.locator("#competitive-programming .rg-card").boundingBox())!;
    expect(tip.x).toBeGreaterThanOrEqual(card.x);
    expect(tip.x + tip.width).toBeLessThanOrEqual(card.x + card.width);
    expect(tip.y).toBeGreaterThanOrEqual(box.y + box.height - 1);
    expect(tip.y + tip.height).toBeLessThanOrEqual(card.y + card.height + 1);
    await page.touchscreen.tap(8, 8);
    await expect(root(page)).not.toHaveAttribute("data-active", "");
    expect(
      await page.evaluate(() => (window as unknown as { __cls: number }).__cls),
    ).toBeLessThanOrEqual(0.01);
  });

  test("touch: a horizontal drag scrubs while the surface keeps pan-y", async ({ page }) => {
    test.skip(project() !== "mobile", "touch only");
    await toGraph(page);
    expect(await surface(page).evaluate((e) => getComputedStyle(e).touchAction)).toBe("pan-y");
    const box = (await surface(page).boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const y = box.y + box.height / 2;
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", fraction: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: box.x + box.width * fraction, y }],
      });
    await touch("touchStart", 0.2);
    for (const f of [0.3, 0.45, 0.6]) await touch("touchMove", f);
    await touch("touchEnd", 0.6);
    const hit = nearestPoint(projected, 600)!;
    await expect.poll(async () => root(page).getAttribute("data-index")).toBe(String(hit.i + 1));
  });

  test("keyboard: slider semantics, keys, valuetext and Escape", async ({ page }) => {
    const errors = collectErrors(page);
    await toGraph(page);
    const slider = surface(page);
    await expect(slider).toHaveAttribute("role", "slider");
    await expect(slider).toHaveAttribute("aria-valuemin", "1");
    await expect(slider).toHaveAttribute("aria-valuemax", String(N));
    await slider.focus();
    await expect(root(page)).toHaveAttribute("data-active", "");
    const now = () => slider.getAttribute("aria-valuenow").then(Number);
    await page.keyboard.press("Home");
    expect(await now()).toBe(1);
    await page.keyboard.press("ArrowRight");
    expect(await now()).toBe(2);
    await page.keyboard.press("PageUp");
    expect(await now()).toBe(12);
    await page.keyboard.press("PageDown");
    expect(await now()).toBe(2);
    await page.keyboard.press("ArrowLeft");
    expect(await now()).toBe(1);
    await page.keyboard.press("ArrowLeft");
    expect(await now()).toBe(1);
    await page.keyboard.press("End");
    expect(await now()).toBe(N);
    await page.keyboard.press("ArrowLeft");
    const c = series.points[N - 2]!;
    const text = (await slider.getAttribute("aria-valuetext")) ?? "";
    expect(text).toContain(c.contestName);
    expect(text).toContain(`rating ${c.oldRating} to ${c.rating}`);
    await expect(page.locator(".rg-tip-name")).toHaveText(c.contestName);
    await page.keyboard.press("Escape");
    await expect(root(page)).not.toHaveAttribute("data-active", "");
    expect(errors()).toEqual([]);
  });

  test("axe: zero serious or critical with the slider focused (dark and light)", async ({
    page,
  }) => {
    await toGraph(page);
    await surface(page).focus();
    await page.keyboard.press("ArrowLeft");
    for (const theme of ["dark", "light"]) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      await page.waitForTimeout(700); // let theme colour transitions settle before axe samples colours
      const results = await new AxeBuilder({ page })
        .include("#competitive-programming")
        .include("#publications")
        .include("#education")
        .analyze();
      expect(
        results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
        theme,
      ).toEqual([]);
    }
  });
});
