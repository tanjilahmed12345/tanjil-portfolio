import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { achievements } from "../src/content/achievements";
import { activities } from "../src/content/activities";
import { codingProfiles } from "../src/content/coding-profiles";
import { education } from "../src/content/education";
import { profile } from "../src/content/profile";
import { publications } from "../src/content/publications";
import { SECTIONS } from "../src/content/sections";
import {
  bandsInDomain,
  buildSeries,
  formatContestDate,
  nearestPoint,
  projectPoints,
  rankFor,
  ratingStats,
  validateSnapshot,
  yearSummary,
  yearTicks,
} from "../src/lib/rating";
import { richToPlain } from "../src/lib/rich-text";
import { collectErrors, skipBoot } from "./helpers";

const project = () => test.info().project.name;
/** Card width (px) under which the readout docks under the plot: 25rem in globals.css (@container rg). */
const DOCK_AT = 400;
const snapshot = validateSnapshot(
  JSON.parse(readFileSync("src/content/codeforces-rating.json", "utf8")),
);
const series = buildSeries(snapshot);
const N = series.points.length;
const W = 1000;
const H = 400;
const projected = projectPoints(series.points, W, H, 0, series.domain);
const [D0, D1] = series.domain;
const stats = ratingStats(series);
const years = yearSummary(series.points);

const root = (page: Page) => page.locator("#competitive-programming .rg");
const surface = (page: Page) => page.locator("#competitive-programming .rg-surface");
const plotBox = async (page: Page) =>
  (await page.locator("#competitive-programming .rg-static").boundingBox())!;

async function toGraph(page: Page) {
  const card = page.locator("#competitive-programming .rg-card");
  await card.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(card).toHaveAttribute("data-revealed", "");
  await expect(surface(page)).toBeVisible();
  // let the reveal transition finish so bounding boxes are final
  await card.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null))),
  );
}

/** Scrolls so the top of the graph box sits at `frac` of the viewport height (instant). */
async function scrollGraphTop(page: Page, frac: number) {
  await page.evaluate((f) => {
    const el = document.querySelector("#competitive-programming .rg")!;
    window.scrollTo({
      top: window.scrollY + el.getBoundingClientRect().top - f * window.innerHeight,
      behavior: "instant",
    });
  }, frac);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/**
 * Reveal state: `p` is the island's progress (--rg-p on the clip rect), `scale` the visible fraction the clip rect really has
 * (1 when the line is not clipped, i.e. reduced motion), plus the graph box position.
 */
async function drawState(page: Page) {
  return page.evaluate(() => {
    const rg = document.querySelector("#competitive-programming .rg")!;
    const g = document.querySelector("#competitive-programming .rg-reveal")!;
    const rect = document.querySelector("#competitive-programming .rg-reveal-rect")!;
    const clipped = getComputedStyle(g).clipPath !== "none";
    // the clip rect's right edge (x + width, set by the island) over the plot width
    const right = Number(rect.getAttribute("x")) + Number(rect.getAttribute("width"));
    const scale = clipped ? Math.max(0, Math.min(1, right / 1000)) : 1;
    const raw = (rect as SVGElement).style.getPropertyValue("--rg-p").trim();
    const box = rg.getBoundingClientRect();
    return {
      p: raw === "" ? NaN : Number(raw),
      scale,
      clipped,
      top: box.top,
      bottom: box.bottom,
      vh: window.innerHeight,
    };
  });
}

/**
 * Waits for the real settled state after a load or reload: the card's rise transition has finished
 * and what the island shows (revealed flag, graph position, scroll, progress) has not changed for
 * 20 consecutive frames, so the last measurement is one taken after the rise. Counted in frames,
 * not milliseconds, so a loaded machine only takes longer.
 */
async function graphSettled(page: Page) {
  await page.evaluate(async () => {
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const rg = document.querySelector("#competitive-programming .rg")!;
    const rect = document.querySelector("#competitive-programming .rg-reveal-rect") as SVGElement;
    const riser = rg.closest("[data-reveal]")!;
    const signature = () =>
      [
        riser.hasAttribute("data-revealed"),
        Math.round(rg.getBoundingClientRect().top * 10),
        Math.round(window.scrollY),
        rect.style.getPropertyValue("--rg-p"),
      ].join("|");
    let last = "";
    let stable = 0;
    for (let i = 0; i < 3000 && stable < 20; i++) {
      await frame();
      const rising = riser.getAnimations().some((a) => a.playState !== "finished");
      const now = signature();
      if (!rising && now === last) stable++;
      else stable = 0;
      last = now;
    }
    if (stable < 20) throw new Error("the graph never settled");
  });
}

async function walkTo(page: Page, from: number, to: number) {
  const d = to - from;
  const key = d >= 0 ? "PageUp" : "PageDown";
  const small = d >= 0 ? "ArrowRight" : "ArrowLeft";
  const abs = Math.abs(d);
  for (let i = 0; i < Math.floor(abs / 10); i++) await page.keyboard.press(key);
  for (let i = 0; i < abs % 10; i++) await page.keyboard.press(small);
}

const minIdx = series.points.findIndex((p) => p.rating === series.min);
const SAMPLE = [
  ...new Set([
    0,
    N - 1,
    minIdx,
    series.peakIndex,
    ...Array.from({ length: 24 }, (_, k) => Math.round((k * (N - 1)) / 23)),
  ]),
].sort((a, b) => a - b);

test.describe("competitive extra: graph correctness against the data", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("sample of contests: tooltip, valuetext and marker match buildSeries/projection", async ({
    page,
  }) => {
    expect(SAMPLE.length).toBeGreaterThanOrEqual(24);
    await toGraph(page);
    await surface(page).focus();
    await page.keyboard.press("Home");
    let at = 0;
    for (const target of SAMPLE) {
      await walkTo(page, at, target);
      at = target;
      const got = await page.evaluate(() => {
        const q = (s: string) => document.querySelector(s)!;
        const dot = q("#competitive-programming .rg-dot").getBoundingClientRect();
        const cross = q("#competitive-programming .rg-cross").getBoundingClientRect();
        const s = q("#competitive-programming .rg-surface");
        return {
          name: q(".rg-tip-name").textContent,
          meta: q(".rg-tip-meta").textContent,
          band: q(".rg-tip-band").textContent,
          change: q(".rg-tip-change").textContent,
          now: s.getAttribute("aria-valuenow"),
          text: s.getAttribute("aria-valuetext"),
          dot: { x: dot.left + dot.width / 2, y: dot.top + dot.height / 2 },
          crossX: cross.left + cross.width / 2,
        };
      });
      const c = series.points[target]!;
      const label = `contest #${target + 1} ${c.contestName}`;
      expect(got.now, label).toBe(String(target + 1));
      expect(got.name, label).toBe(c.contestName);
      expect(got.meta, label).toBe(`${formatContestDate(c.t)} · rank ${c.rank}`);
      expect(got.band, label).toBe(rankFor(c.rating).label);
      if (c.oldRating > 0) {
        expect(got.change, label).toContain(`${c.oldRating} → ${c.rating}`);
        expect(got.change, label).toContain(String(Math.abs(c.delta)));
      } else {
        expect(got.change, label).toContain(`→ ${c.rating}`);
      }
      expect(got.text, label).toContain(c.contestName);
      expect(got.text, label).toContain(formatContestDate(c.t));
      expect(got.text, label).toContain(String(c.rating));
      const box = await plotBox(page);
      const pt = projected[target]!;
      const ex = box.x + (pt.x / W) * box.width;
      const ey = box.y + (pt.y / H) * box.height;
      expect(Math.abs(got.dot.x - ex), `${label} marker x`).toBeLessThan(2);
      expect(Math.abs(got.dot.y - ey), `${label} marker y`).toBeLessThan(2);
      expect(Math.abs(got.crossX - ex), `${label} crosshair x`).toBeLessThan(2);
    }
  });

  test("tooltip shows every contest name in full (no visual truncation)", async ({ page }) => {
    await toGraph(page);
    await surface(page).focus();
    await page.keyboard.press("Home");
    const clipped: string[] = [];
    for (let i = 0; i < N; i++) {
      const r = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>("#competitive-programming .rg-tip-name")!;
        return { clipped: el.scrollWidth > el.clientWidth + 1, text: el.textContent };
      });
      if (r.clipped) clipped.push(`#${i + 1} ${r.text}`);
      await page.keyboard.press("ArrowRight");
    }
    expect(clipped, `${clipped.length} of ${N} names clipped`).toEqual([]);
  });

  test("path, axes, bands, ticks and year labels sit where the data says", async ({ page }) => {
    await toGraph(page);
    const d = (await page.locator(".rg-line").getAttribute("d"))!;
    const pairs = [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    expect(pairs).toHaveLength(N);
    expect(d.match(/[ML]/g)).toHaveLength(N);
    pairs.forEach(([x, y], i) => {
      expect(Math.abs(x! - projected[i]!.x)).toBeLessThan(0.01);
      expect(Math.abs(y! - projected[i]!.y)).toBeLessThan(0.01);
    });
    expect(pairs[0]![0]).toBe(0);
    expect(pairs[N - 1]![0]).toBe(W);
    expect(Math.max(...pairs.map((p) => p[1]!))).toBeCloseTo(projected[minIdx]!.y, 1);
    expect(Math.min(...pairs.map((p) => p[1]!))).toBeCloseTo(projected[series.peakIndex]!.y, 1);
    // the draw-on-scroll reveal is a clip over line and area, not a dash pattern on the line
    await expect(page.locator(".rg-line")).not.toHaveAttribute("pathLength", /.*/);
    await expect(page.locator("clipPath#rg-reveal-clip rect.rg-reveal-rect")).toHaveCount(1);
    expect(await page.locator(".rg-reveal .rg-line, .rg-reveal .rg-area").count()).toBe(2);

    const box = await plotBox(page);
    const yPx = (v: number) => box.y + (1 - (v - D0) / (D1 - D0)) * box.height;
    // threshold guides at 1200 / 1400 / 1600
    const guides = await page
      .locator("svg.rg-svg line.rg-guide")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    expect(guides).toHaveLength(3);
    [1200, 1400, 1600].forEach((v, i) => {
      expect(Math.abs(guides[i]! - yPx(v)), `guide ${v}`).toBeLessThan(1.5);
    });
    // band rectangles
    const bands = bandsInDomain(series.domain);
    const rects = await page.locator("svg.rg-svg rect.rg-band").evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { id: e.getAttribute("data-band"), top: r.top, bottom: r.bottom };
      }),
    );
    expect(rects.map((r) => r.id)).toEqual(bands.map((b) => b.id));
    bands.forEach((b, i) => {
      expect(Math.abs(rects[i]!.top - yPx(b.to)), `${b.id} top`).toBeLessThan(1.5);
      expect(Math.abs(rects[i]!.bottom - yPx(b.from)), `${b.id} bottom`).toBeLessThan(1.5);
    });
    // band labels centred in their band
    const labels = await page.locator(".rg-band-label").evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { text: e.textContent!.trim(), y: r.top + r.height / 2 };
      }),
    );
    expect(labels.map((l) => l.text)).toEqual(bands.map((b) => b.label));
    bands.forEach((b, i) => {
      expect(Math.abs(labels[i]!.y - yPx((b.from + b.to) / 2)), b.label).toBeLessThan(2);
    });
    // y-axis ticks
    const want: number[] = [];
    for (let v = Math.ceil(D0 / 200) * 200; v <= D1; v += 200) want.push(v);
    const ticks = await page.locator(".rg-ylabel").evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { v: Number(e.textContent), y: r.top + r.height / 2, right: r.right };
      }),
    );
    expect(ticks.map((t) => t.v)).toEqual(want);
    for (const t of ticks) {
      expect(Math.abs(t.y - yPx(t.v)), `y tick ${t.v}`).toBeLessThan(1.5);
      expect(t.right).toBeLessThanOrEqual(box.x + 0.5);
    }
    // x-axis year labels at 1 Jan UTC
    const first = projected[0]!;
    const last = projected[N - 1]!;
    const xs = await page.locator(".rg-xlabel").evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { year: Number(e.textContent), x: r.left + r.width / 2 };
      }),
    );
    const wantYears = yearTicks(first.t, last.t);
    expect(xs.map((x) => x.year)).toEqual(wantYears.map((t) => t.year));
    wantYears.forEach((t, i) => {
      const ex = box.x + ((t.t - first.t) / (last.t - first.t)) * box.width;
      expect(Math.abs(xs[i]!.x - ex), `x tick ${t.year}`).toBeLessThan(1.5);
    });
  });

  test("stat row, Rating-by-year rows, title and description equal the computed values", async ({
    page,
  }) => {
    await expect(page.locator(".rg-stat dt")).toHaveText([
      "Current rating",
      "Max rating",
      "Rated contests",
      "First rating",
    ]);
    await expect(page.locator(".rg-stat-value")).toHaveText(
      [stats.current, stats.max, stats.contests, stats.first].map(String),
    );
    await expect(page.locator(".rg-stat-rank")).toHaveText(stats.currentRank);
    await expect(page.locator(".rg-card-range")).toHaveText(`${stats.first} → ${stats.current}`);

    const table = page.locator("#competitive-programming table.rg-table");
    await expect(table.locator("caption")).toHaveText("Rating by year");
    await expect(table.locator("thead th[scope=col]")).toHaveCount(5);
    await expect(table.locator("tbody th[scope=row]")).toHaveCount(years.length);
    const rows = await table
      .locator("tbody tr")
      .evaluateAll((trs) =>
        trs.map((tr) => [...tr.children].map((c) => Number(c.textContent!.trim()))),
      );
    expect(rows).toEqual(years.map((y) => [y.year, y.contests, y.start, y.end, y.peak]));
    expect(rows.reduce((a, r) => a + r[1]!, 0)).toBe(N);
    expect(Math.max(...rows.map((r) => r[4]!))).toBe(series.max);
    // each year's end is the next year's start (continuity of the series)
    for (let i = 1; i < rows.length; i++) expect(rows[i]![2]).toBe(rows[i - 1]![3]);

    const svg = page.locator("svg.rg-svg");
    expect(await svg.locator("title").textContent()).toBe(
      `Codeforces rating history: ${N} contests, ${stats.first} to ${stats.current}, peak ${stats.max}`,
    );
    const desc = (await svg.locator("desc").textContent()) ?? "";
    expect(desc).toContain(formatContestDate(series.points[0]!.t));
    expect(desc).toContain(formatContestDate(series.points[N - 1]!.t));
    expect(desc).toContain("Newbie, Pupil, Specialist, Expert");
    await expect(svg).toHaveAttribute("aria-labelledby", "rg-title rg-desc");
    await expect(page.getByRole("img", { name: /247 contests/ })).toHaveCount(1);
    await expect(page.locator(".rg-note time")).toHaveAttribute("datetime", snapshot.fetchedAt);
  });
});

test.describe("competitive extra: slider semantics and keyboard", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("every key updates aria-valuenow and aria-valuetext; Esc hides; focus ring; not a trap", async ({
    page,
  }) => {
    test.skip(project() === "mobile", "keyboard semantics are covered on the desktop projects");
    await toGraph(page);
    const slider = surface(page);
    await expect(slider).toHaveAttribute("aria-valuemin", "1");
    await expect(slider).toHaveAttribute("aria-valuemax", "247");
    await expect(slider).toHaveAttribute("aria-valuenow", "247");
    await expect(slider).toHaveAttribute("aria-orientation", "horizontal");
    await expect(slider).toHaveAttribute("aria-label", "Browse contests");

    // Tab from the section heading lands on the slider and shows a visible focus ring.
    const before = await slider.evaluate((e) => getComputedStyle(e).outlineStyle);
    expect(before).toBe("none");
    await page.locator("#competitive-programming-title").focus();
    await page.keyboard.press("Tab");
    await expect(slider).toBeFocused();
    const ring = await slider.evaluate((e) => {
      const cs = getComputedStyle(e);
      return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), color: cs.outlineColor };
    });
    expect(ring.style).not.toBe("none");
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.color).not.toBe("rgba(0, 0, 0, 0)");

    const expectAt = async (idx: number, label: string) => {
      const c = series.points[idx - 1]!;
      await expect(slider, label).toHaveAttribute("aria-valuenow", String(idx));
      const text = (await slider.getAttribute("aria-valuetext")) ?? "";
      expect(text, label).toContain(c.contestName);
      expect(text, label).toContain(formatContestDate(c.t));
      expect(text, label).toContain(
        c.oldRating > 0 ? `rating ${c.oldRating} to ${c.rating}` : `${c.rating}`,
      );
      await expect(page.locator(".rg-tip-name"), label).toHaveText(c.contestName);
    };
    await expectAt(N, "on focus");
    const press = async (key: string, idx: number) => {
      await page.keyboard.press(key);
      await expectAt(idx, key);
    };
    await press("Home", 1);
    await press("ArrowLeft", 1); // clamps at the first contest
    await press("PageDown", 1);
    await press("ArrowRight", 2);
    await press("ArrowUp", 3);
    await press("PageUp", 13);
    await press("PageUp", 23);
    await press("ArrowDown", 22);
    await press("PageDown", 12);
    await press("End", N);
    await press("ArrowRight", N); // clamps at the last contest
    await press("PageUp", N);
    await press("PageDown", N - 10);
    await press("p", series.peakIndex + 1);

    await page.keyboard.press("Escape");
    await expect(root(page)).not.toHaveAttribute("data-active", "");
    // Floating readout: faded out. Docked strip: stays put (opacity 1), the contest text is hidden
    // and the hint is showing again.
    await expect
      .poll(() =>
        page.locator(".rg-tip").evaluate((e) => {
          const cs = getComputedStyle(e);
          const vis = (sel: string) => getComputedStyle(e.querySelector(sel)!).visibility;
          return cs.getPropertyValue("--rg-dock").trim() === "1"
            ? `docked opacity ${cs.opacity} body ${vis(".rg-tip-body")} hint ${vis(".rg-tip-hint")}`
            : `floating opacity ${cs.opacity}`;
        }),
      )
      .toMatch(/^(docked opacity 1 body hidden hint visible|floating opacity 0)$/);
    await expect(slider).toBeFocused();
    await page.keyboard.press("ArrowLeft"); // keys still work after Esc and show the tooltip again
    await expect(root(page)).toHaveAttribute("data-active", "");

    // not a keyboard trap, in either direction
    await page.keyboard.press("Tab");
    await expect(slider).not.toBeFocused();
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
    await page.keyboard.press("Shift+Tab");
    await expect(slider).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(slider).not.toBeFocused();
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
  });
});

test.describe("competitive extra: pointer and touch", () => {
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

  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`mouse: tooltip is clamped inside the plot at both edges (${w}px)`, async ({ page }) => {
      test.skip(project() === "mobile", "touch version below");
      await page.setViewportSize({ width: w, height: h });
      await toGraph(page);
      const box = await plotBox(page);
      for (const f of [0, 0.01, 0.1, 0.5, 0.9, 0.99, 0.9999]) {
        await page.mouse.move(box.x + box.width * f, box.y + box.height / 2);
        const idx = nearestPoint(projected, f * W)!.i;
        await expect(root(page)).toHaveAttribute("data-index", String(idx + 1));
        const t = (await page.locator(".rg-tip").boundingBox())!;
        if (w >= 640) {
          // floating readout: clamped inside the plot
          expect(t.x, `${w}px f=${f} left`).toBeGreaterThanOrEqual(box.x - 0.5);
          expect(t.x + t.width, `${w}px f=${f} right`).toBeLessThanOrEqual(box.x + box.width + 0.5);
          expect(t.y, `${w}px f=${f} top`).toBeGreaterThanOrEqual(box.y - 0.5);
          expect(t.y + t.height, `${w}px f=${f} bottom`).toBeLessThanOrEqual(
            box.y + box.height + 0.5,
          );
        } else {
          // docked strip: under the plot, inside the card
          const card = (await page.locator("#competitive-programming .rg-card").boundingBox())!;
          expect(t.y, `${w}px f=${f} under plot`).toBeGreaterThanOrEqual(box.y + box.height - 0.5);
          expect(t.x, `${w}px f=${f} card left`).toBeGreaterThanOrEqual(card.x - 0.5);
          expect(t.x + t.width, `${w}px f=${f} card right`).toBeLessThanOrEqual(
            card.x + card.width + 0.5,
          );
        }
      }
    });
  }

  test("mouse: marker follows the pointer onto distinct, well separated contests", async ({
    page,
  }) => {
    test.skip(project() === "mobile", "touch version below");
    await toGraph(page);
    const box = await plotBox(page);
    // contests whose neighbours are >= 3 plot px away resolve to exactly one pointer position
    const px = (i: number) => (projected[i]!.x / W) * box.width;
    const isolated = projected
      .map((_, i) => i)
      .filter(
        (i) => (i === 0 || px(i) - px(i - 1) >= 3) && (i === N - 1 || px(i + 1) - px(i) >= 3),
      );
    expect(isolated.length).toBeGreaterThan(10);
    const picks = isolated.filter((_, k) => k % Math.ceil(isolated.length / 24) === 0);
    for (const i of picks) {
      await page.mouse.move(
        box.x + Math.min(Math.max(px(i), 0.5), box.width - 0.5),
        box.y + box.height / 2,
      );
      await expect(root(page)).toHaveAttribute("data-index", String(i + 1));
      await expect(page.locator(".rg-tip-name")).toHaveText(series.points[i]!.contestName);
    }
  });

  test("mouse sweep causes no layout shift and does not move neighbours", async ({ page }) => {
    test.skip(project() === "mobile", "touch version below");
    await toGraph(page);
    const rect = () =>
      page.evaluate(() => {
        const r = document
          .querySelector("#competitive-programming .rg-card")!
          .getBoundingClientRect();
        return [r.top, r.height, document.documentElement.scrollHeight];
      });
    const before = await rect();
    const box = await plotBox(page);
    for (let k = 0; k <= 60; k++) {
      await page.mouse.move(
        box.x + (box.width * k) / 60,
        box.y + (box.height * ((k * 7) % 10)) / 10,
      );
    }
    expect(await rect()).toEqual(before);
    expect(
      await page.evaluate(() => (window as unknown as { __cls: number }).__cls),
    ).toBeLessThanOrEqual(0.01);
  });

  test("touch: tap at both edges clamps the tooltip; drag scrubs without scrolling; no layout shift", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "touch only");
    await toGraph(page);
    const box = await plotBox(page);
    for (const f of [0.005, 0.995]) {
      await page.touchscreen.tap(box.x + box.width * f, box.y + box.height * 0.5);
      await expect(root(page)).toHaveAttribute(
        "data-index",
        String(nearestPoint(projected, f * W)!.i + 1),
      );
      // 390px: docked strip under the plot, inside the card (the floating clamp is covered at 1440)
      const t = (await page.locator(".rg-tip").boundingBox())!;
      const card = (await page.locator("#competitive-programming .rg-card").boundingBox())!;
      expect(t.y).toBeGreaterThanOrEqual(box.y + box.height - 0.5);
      expect(t.x).toBeGreaterThanOrEqual(card.x - 0.5);
      expect(t.x + t.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    }

    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
    const y0 = box.y + box.height / 2;
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await touch("touchStart", box.x + box.width * 0.15, y0);
    for (const f of [0.25, 0.4, 0.55, 0.7, 0.85]) {
      await touch("touchMove", box.x + box.width * f, y0 + 2);
      const idx = nearestPoint(projected, f * W)!.i + 1;
      await expect.poll(() => root(page).getAttribute("data-index")).toBe(String(idx));
    }
    await touch("touchEnd", 0, 0);
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollBefore)).toBeLessThan(4);
    expect(
      await page.evaluate(() => (window as unknown as { __cls: number }).__cls),
    ).toBeLessThanOrEqual(0.01);
  });

  test("touch: a vertical swipe that starts on the plot still scrolls the page", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "touch only");
    await toGraph(page);
    const box = await plotBox(page);
    const cdp = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2;
    const y = box.y + box.height - 10;
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let k = 1; k <= 12; k++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + k, y: y - k * 14 }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect
      .poll(async () => (await page.evaluate(() => window.scrollY)) - scrollBefore, {
        message: "page scrolled down by the swipe",
      })
      .toBeGreaterThan(60);
  });
});

/**
 * Fraction of the plot width that shows line pixels: the right-most column holding the line colour,
 * over the plot width, from a screenshot of the plot (markers hidden). 0 when no line pixel shows.
 */
async function lineExtent(page: Page): Promise<number> {
  const box = await plotBox(page);
  const shot = await page.screenshot({ clip: box });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const line = getComputedStyle(document.querySelector(".rg-line")!)
      .stroke.match(/\d+/g)!
      .map(Number);
    let max = -1;
    for (let x = 0; x < c.width; x++) {
      for (let y = 0; y < c.height; y++) {
        const i = (y * c.width + x) * 4;
        const diff =
          Math.abs(d[i]! - line[0]!) +
          Math.abs(d[i + 1]! - line[1]!) +
          Math.abs(d[i + 2]! - line[2]!);
        if (diff < 60) {
          max = x;
          break;
        }
      }
    }
    return (max + 1) / c.width;
  }, shot.toString("base64"));
}

test.describe("competitive extra: draw on scroll", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  // The page container caps the plot (about 510px at 1280, 660px at 2400), so the wider plots are
  // made by widening the card in place; the point is the plot width, not the viewport.
  for (const [vw, plotW, label] of [
    [320, 0, "narrow (~290px plot)"],
    [2400, 840, "840px plot"],
    [2400, 1650, "wide (1600px+ plot)"],
  ] as const) {
    test(`the visible fraction of the line equals the progress at ${label}`, async ({ page }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      await page.setViewportSize({ width: vw, height: 1500 });
      await page.goto("/");
      await toGraph(page);
      if (plotW > 0) {
        await page.evaluate((target) => {
          const card = document.querySelector<HTMLElement>("#competitive-programming .rg-card")!;
          const plot = document.querySelector("#competitive-programming .rg-static")!;
          const extra = card.getBoundingClientRect().width - plot.getBoundingClientRect().width;
          card.style.position = "relative";
          card.style.left = `${24 - card.getBoundingClientRect().left}px`;
          card.style.width = `${target + extra}px`;
          card.style.maxWidth = "none";
          card.style.zIndex = "5";
        }, plotW);
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
      }
      const width = (await plotBox(page)).width;
      test
        .info()
        .annotations.push({ type: `plot at ${vw}px`, description: `${Math.round(width)}px` });
      if (plotW === 0) expect(width).toBeLessThan(340);
      else expect(Math.abs(width - plotW)).toBeLessThan(2);
      // hide markers (their accent pixels are not the line) and drive the clip rect directly, with the
      // whole plot on screen, so the pixels can be read for every progress value
      await page.addStyleTag({
        content: ".rg-peak, .rg-latest, .rg-drop, .rg-surface { visibility: hidden !important; }",
      });
      const setP = (v: number) =>
        page.evaluate(async (p) => {
          // the island's own write: x, width (right edge at p of the plot, 8 units of overshoot)
          const rect = document.querySelector("#competitive-programming .rg-reveal-rect")!;
          rect.setAttribute("x", "-8");
          rect.setAttribute("width", p <= 0 ? "0" : String(p * 1000 + (p >= 1 ? 16 : 8)));
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        }, v);
      const seen: number[] = [];
      for (const p of [0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
        await setP(p);
        const got = await lineExtent(page);
        expect(
          Math.abs(got - p),
          `p=${p} visible ${got.toFixed(3)} at ${Math.round(width)}px`,
        ).toBeLessThan(0.02);
        seen.push(got);
      }
      seen.forEach((v, k) => k > 0 && expect(v).toBeGreaterThanOrEqual(seen[k - 1]! - 0.005));
      await setP(0);
      expect(await lineExtent(page)).toBeLessThan(0.01);
    });
  }

  for (const [w, h] of [
    [390, 844],
    [1280, 800],
    [1440, 900],
    [390, 480],
  ] as const) {
    test(`progress tracks scroll, is monotonic both ways, and is complete once the plot is visible (${w}x${h})`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await expect(surface(page)).toBeAttached();
      const fracs = [0.99, 0.95, 0.9, 0.85, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.02];
      const down: number[] = [];
      const states: Awaited<ReturnType<typeof drawState>>[] = [];
      for (const f of fracs) {
        await scrollGraphTop(page, f);
        const s = await drawState(page);
        states.push(s);
        expect(s.clipped).toBe(true);
        // the clip really has the progress as its x-scale
        expect(Math.abs(s.scale - s.p), `top at ${f}`).toBeLessThan(0.002);
        // the whole graph box is on screen => the line is complete (any viewport size)
        if (s.bottom <= s.vh) expect(s.p, `bottom ${s.bottom} <= ${s.vh} (top at ${f})`).toBe(1);
        // not yet on screen => nothing drawn
        if (s.top >= s.vh) expect(s.p, `top at ${f}`).toBe(0);
        down.push(s.p);
      }
      expect(down[0]).toBeLessThan(0.05);
      expect(down.at(-1)).toBe(1);
      expect(down.some((v) => v > 0.1 && v < 0.9)).toBe(true); // it does animate in between
      down.forEach((v, i) => i > 0 && expect(v).toBeGreaterThanOrEqual(down[i - 1]! - 1e-9));
      const up: number[] = [];
      for (const f of [...fracs].reverse()) {
        await scrollGraphTop(page, f);
        up.push((await drawState(page)).p);
      }
      up.forEach((v, i) => i > 0 && expect(v).toBeLessThanOrEqual(up[i - 1]! + 1e-9));
      expect(up.at(-1)).toBeLessThan(0.05);
    });
  }

  test("on a 390x844 phone the line is complete as soon as the graph is fully in the viewport", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "phone viewport project");
    await page.goto("/");
    await expect(surface(page)).toBeAttached();
    await scrollGraphTop(page, 0.6);
    const s = await drawState(page);
    expect(s.bottom).toBeLessThanOrEqual(s.vh);
    expect(s.p).toBe(1);
    expect(s.scale).toBeCloseTo(1, 3);
  });

  test("a reload mid-page leaves no stale progress (no scroll needed to correct it)", async ({
    page,
  }) => {
    test.skip(project() === "reduced-motion", "reduced motion is covered separately");
    await page.goto("/#competitive-programming");
    await expect(surface(page)).toBeVisible();
    for (const f of [0.3, 0.6, 0.78, 0.88]) {
      await page.goto("/");
      await expect(surface(page)).toBeAttached();
      await scrollGraphTop(page, f);
      await page.reload();
      await expect(surface(page)).toBeVisible();
      await graphSettled(page);
      const settled = await drawState(page);
      // force a fresh measurement; it must not differ from what the page already shows
      await page.evaluate(() => {
        window.dispatchEvent(new Event("resize"));
        return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const fresh = await drawState(page);
      expect(Math.abs(settled.p - fresh.p), `reload at ${f}`).toBeLessThan(0.001);
      if (fresh.bottom <= fresh.vh) expect(fresh.p).toBe(1);
      if (fresh.top >= fresh.vh) expect(fresh.p).toBe(0);
      expect(Math.abs(fresh.scale - fresh.p)).toBeLessThan(0.002);
    }
  });

  test("a layout shift above the graph (no scroll event) re-measures the progress", async ({
    page,
  }) => {
    test.skip(project() === "reduced-motion", "reduced motion is covered separately");
    await page.goto("/");
    await expect(surface(page)).toBeAttached();
    await scrollGraphTop(page, 0.8);
    const before = await drawState(page);
    expect(before.p).toBeGreaterThan(0);
    expect(before.p).toBeLessThan(1);
    // shrink the content above the graph (scroll anchoring off so the scroll offset stays put):
    // the graph moves up with no scroll or resize event, only a layout change
    await page.evaluate(() => {
      document.documentElement.style.overflowAnchor = "none";
      document.body.style.overflowAnchor = "none";
      document.querySelector<HTMLElement>("#competitive-programming-title")!.style.display = "none";
    });
    await expect
      .poll(async () => {
        const s = await drawState(page);
        return Math.abs(s.scale - s.p) < 0.002 && s.p !== before.p;
      })
      .toBe(true);
    const after = await drawState(page);
    // top moved up without any scroll, so more of the line is drawn
    expect(after.top).toBeLessThan(before.top);
    expect(after.p).toBeGreaterThan(before.p);
  });

  test("nothing is measured while the graph is off screen; it runs again once it is near", async ({
    page,
  }) => {
    test.skip(project() === "reduced-motion", "reduced motion is covered separately");
    await page.goto("/");
    await expect(surface(page)).toBeAttached();
    await page.evaluate(() => {
      const el = document.querySelector("#competitive-programming .rg")!;
      const w = window as unknown as { __rgCalls: number };
      w.__rgCalls = 0;
      const orig = el.getBoundingClientRect.bind(el);
      el.getBoundingClientRect = () => {
        w.__rgCalls += 1;
        return orig();
      };
      window.scrollTo({ top: 0, behavior: "instant" });
    });
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const calls = () => page.evaluate(() => (window as unknown as { __rgCalls: number }).__rgCalls);
    await page.evaluate(() => {
      (window as unknown as { __rgCalls: number }).__rgCalls = 0;
    });
    for (let k = 0; k < 8; k++) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), k * 40);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    }
    expect(await calls(), "graph is far below the fold: no per-frame work").toBe(0);
    await scrollGraphTop(page, 0.7);
    await scrollGraphTop(page, 0.6);
    expect(await calls()).toBeGreaterThan(0);
  });

  test("reduced motion: fully drawn at every scroll position, markers visible", async ({
    page,
  }) => {
    test.skip(project() !== "reduced-motion", "reduced-motion project only");
    await page.goto("/");
    await expect(surface(page)).toBeAttached();
    for (const f of [0.95, 0.6, 0.2]) {
      await scrollGraphTop(page, f);
      const s = await drawState(page);
      expect(s.clipped).toBe(false);
      expect(s.scale).toBe(1);
    }
    await scrollGraphTop(page, 0.95);
    expect(await page.locator(".rg-peak").evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
    expect(await page.locator(".rg-area").evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  });

  test("the peak ring appears exactly when the reveal reaches the peak", async ({ page }) => {
    test.skip(project() !== "desktop", "viewport project run once");
    await page.goto("/");
    await toGraph(page);
    const peakFrac = projected[series.peakIndex]!.x / W;
    // scroll through the range: the ring must switch on exactly when the clip scale reaches the peak
    let firstOn = Number.NaN;
    let lastOff = Number.NaN;
    for (let f = 0.95; f >= 0.2; f -= 0.01) {
      await scrollGraphTop(page, f);
      const s = await drawState(page);
      const on = await page.evaluate(() =>
        document.querySelector("#competitive-programming .rg")!.hasAttribute("data-peak"),
      );
      if (on && Number.isNaN(firstOn)) firstOn = s.scale;
      if (!on) lastOff = s.scale;
    }
    expect(lastOff).toBeLessThan(peakFrac);
    expect(firstOn).toBeGreaterThanOrEqual(peakFrac - 1e-6);
    expect(firstOn - peakFrac).toBeLessThan(0.08); // within one scroll step of the peak
  });
});

test.describe("competitive extra: no-JS rendering", () => {
  test.use({ javaScriptEnabled: false });

  test("graph, stats, table, achievements, profiles, publications, education, activities", async ({
    page,
  }) => {
    await page.goto("/");
    const visible = async (sel: string, count: number) => {
      const loc = page.locator(sel);
      await expect(loc, sel).toHaveCount(count);
      for (let i = 0; i < count; i++) {
        const ok = await loc.nth(i).evaluate((el) => {
          const r = el.getBoundingClientRect();
          for (let n: Element | null = el; n; n = n.parentElement) {
            const cs = getComputedStyle(n);
            if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 1)
              return `hidden by <${n.tagName.toLowerCase()} class="${n.className}">`;
          }
          return r.width > 0 && r.height > 0 ? "ok" : "zero size";
        });
        expect(ok, `${sel} #${i}`).toBe("ok");
      }
    };
    await visible("#competitive-programming svg.rg-svg", 1);
    await visible("#competitive-programming .rg-stat", 4);
    await visible("#competitive-programming table.rg-table", 1);
    await visible("#competitive-programming .rg-table tbody tr", years.length);
    await visible("#competitive-programming .rg-note", 1);
    await visible("#competitive-programming .ach-item", 8);
    await visible("#competitive-programming a.prof-chip", 4);
    await visible("#publications .pub-item", 2);
    await visible("#education .edu-item", 3);
    await visible("#education .lead-card", 4);
    await expect(page.locator("#competitive-programming .rg-surface")).toBeHidden();
    // line fully drawn, peak marker and band labels shown
    expect(await page.locator(".rg-reveal").evaluate((e) => getComputedStyle(e).clipPath)).toBe(
      "none",
    );
    expect(await page.locator(".rg-peak").evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
    await expect(page.locator(".rg-band-label")).toHaveText([
      "Newbie",
      "Pupil",
      "Specialist",
      "Expert",
    ]);
    await expect(page.locator(".ach-text")).toHaveText(
      achievements.map((a) => richToPlain(a.text)),
    );
    await expect(page.locator("#education .lead-desc")).toHaveText(
      activities.map((a) => a.description),
    );
    await expect(page.locator("#publications .pub-title-text")).toHaveText(
      publications.map((p) => p.title),
    );
  });
});

test.describe("competitive extra: content parity", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("achievement segments, marks, numbering and link cards equal the content module", async ({
    page,
  }) => {
    const items = page.locator("#competitive-programming .ach-item");
    await expect(items).toHaveCount(achievements.length);
    for (const [i, a] of achievements.entries()) {
      const dom = await items
        .nth(i)
        .locator(".ach-text")
        .evaluate((p) =>
          [...p.childNodes]
            .filter((n) => n.nodeType !== 8)
            .map((n) => ({
              text: n.textContent,
              kind:
                n.nodeType === 3
                  ? null
                  : `${(n as Element).tagName.toLowerCase()}.${(n as Element).className.split(" ")[0] ?? ""}`,
            })),
        );
      const want = a.text.map((s) =>
        typeof s === "string"
          ? { text: s, kind: null }
          : {
              text: s.text,
              kind: s.mark === "strong" ? "strong." : `span.mark-${s.mark}`,
            },
      );
      expect(dom, `achievement ${i + 1}`).toEqual(want);
      await expect(items.nth(i).locator(".ach-index")).toHaveText(String(i + 1).padStart(2, "0"));
      const anchors = items.nth(i).locator("a");
      if (a.link) {
        await expect(anchors).toHaveCount(1);
        await expect(anchors).toHaveAttribute("href", a.link);
        await expect(anchors).toHaveAttribute("rel", "noopener noreferrer");
        await expect(anchors).toHaveAttribute("target", "_blank");
        await expect(items.nth(i).locator(".ach-host")).toContainText(
          new URL(a.link).hostname.replace(/^www\./, ""),
        );
      } else {
        await expect(anchors).toHaveCount(0);
      }
    }
    expect(achievements.map((a, i) => (a.link ? i : -1)).filter((i) => i >= 0)).toEqual([0, 1, 7]);
  });

  test("4 profile links, right hrefs, rel, icons that load, hidden profiles absent", async ({
    page,
  }) => {
    const shown = codingProfiles.filter((p) => p.link);
    const chips = page.locator("#competitive-programming a.prof-chip");
    await expect(chips).toHaveCount(4);
    expect(shown.map((p) => p.name)).toEqual(["GitHub", "Codeforces", "CodeChef", "LightOJ"]);
    for (const [i, p] of shown.entries()) {
      await expect(chips.nth(i)).toHaveAttribute("href", p.link);
      await expect(chips.nth(i)).toHaveAttribute("rel", "noopener noreferrer");
      await expect(chips.nth(i)).toHaveAttribute("target", "_blank");
      await expect(chips.nth(i).locator(".prof-name")).toHaveText(p.name);
      await expect(chips.nth(i).locator("img")).toHaveAttribute("src", p.icon);
      await chips.nth(i).scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          chips
            .nth(i)
            .locator("img")
            .evaluate((im) => (im as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);
    }
    for (const p of codingProfiles.filter((x) => !x.link)) {
      await expect(
        page.locator("#competitive-programming").getByText(p.name, { exact: true }),
      ).toHaveCount(0);
    }
  });

  test("publications: exact author strings, order, owner marked once, venue, IEEE links", async ({
    page,
  }) => {
    const rows = page.locator("#publications a.pub-row");
    await expect(rows).toHaveCount(publications.length);
    for (const [i, pub] of publications.entries()) {
      const got = await rows.nth(i).evaluate((a) => ({
        authors: a.querySelector(".pub-authors")!.textContent,
        marks: [...a.querySelectorAll(".pub-authors strong")].map((s) => s.textContent),
        title: a.querySelector(".pub-title-text")!.textContent,
        venue: a.querySelector(".pub-venue")!.textContent,
        href: a.getAttribute("href"),
        target: a.getAttribute("target"),
        rel: a.getAttribute("rel"),
      }));
      expect(got.authors).toBe(pub.authors);
      expect(got.marks).toEqual([profile.name]);
      expect(got.title).toBe(pub.title);
      expect(got.venue).toBe(pub.venue);
      expect(got.href).toBe(pub.link);
      expect(new URL(got.href!).hostname).toBe("ieeexplore.ieee.org");
      expect(got.target).toBe("_blank");
      expect(got.rel).toBe("noopener noreferrer");
      await expect(rows.nth(i)).toContainText("IEEE Xplore");
    }
  });

  test("education and activities: exact strings in order", async ({ page }) => {
    const edu = await page.locator("#education .edu-item").evaluateAll((els) =>
      els.map((e) => ({
        institute: e.querySelector(".edu-institute")!.textContent,
        degree: e.querySelector(".edu-degree")!.textContent,
        location: e.querySelector(".edu-location")!.textContent,
        year: [
          e.querySelector(".edu-dates")?.textContent,
          e.querySelector(".edu-note")?.textContent,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    );
    expect(edu).toEqual(
      education.map((e) => ({
        institute: e.institute,
        degree: e.degree,
        location: e.location,
        year: e.year,
      })),
    );
    const act = await page.locator("#education .lead-card").evaluateAll((els) =>
      els.map((e) => ({
        role: e.querySelector(".lead-role")!.textContent,
        organization: e.querySelector(".lead-org")!.textContent,
        duration: e.querySelector(".lead-duration")!.textContent,
        description: e.querySelector(".lead-desc")!.textContent,
      })),
    );
    expect(act).toEqual(
      activities.map((a) => ({
        role: a.role,
        organization: a.organization,
        duration: a.duration,
        description: a.description,
      })),
    );
  });
});

test.describe("competitive extra: responsive and a11y structure", () => {
  test("no horizontal overflow and a readable year table at 320, 360, 390, 768", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "viewport is set explicitly; run once");
    await skipBoot(page);
    for (const w of [320, 360, 390, 768]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto("/");
      await expect(surface(page)).toBeAttached();
      const r = await page.evaluate(() => {
        const sections = ["competitive-programming", "publications", "education"];
        const offenders: string[] = [];
        for (const id of sections) {
          for (const el of document.querySelectorAll(`#${id} *`)) {
            if (el.closest("svg") || el.closest(".rg-table-scroll")) continue;
            const b = el.getBoundingClientRect();
            if (b.width > 0 && (b.right > window.innerWidth + 1 || b.left < -1))
              offenders.push(
                `${id} <${el.tagName.toLowerCase()} class="${el.className}"> ${Math.round(b.left)}..${Math.round(b.right)}`,
              );
          }
        }
        const scroller = document.querySelector(".rg-table-scroll")!;
        const s = scroller.getBoundingClientRect();
        const clipped = [...scroller.querySelectorAll("th, td")]
          .filter((c) => {
            const b = c.getBoundingClientRect();
            return b.right > s.right + 0.5 || b.left < s.left - 0.5;
          })
          .map((c) => c.textContent);
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          offenders: offenders.slice(0, 5),
          tableScrolls: scroller.scrollWidth - scroller.clientWidth,
          clipped,
          // every plot label stays inside the card
          labels: [...document.querySelectorAll(".rg-band-label, .rg-ylabel, .rg-xlabel")]
            .filter((e) => {
              const c = document.querySelector(".rg-card")!.getBoundingClientRect();
              const b = e.getBoundingClientRect();
              return b.right > c.right + 0.5 || b.left < c.left - 0.5;
            })
            .map((e) => e.textContent),
        };
      });
      expect(r.docOverflow, `${w}px doc overflow`).toBeLessThanOrEqual(0);
      expect(r.offenders, `${w}px offenders`).toEqual([]);
      test.info().annotations.push({
        type: `table at ${w}px`,
        description: `scroll overflow ${r.tableScrolls}px`,
      });
      // the table fits at every width (a sideways scroller is not reachable by keyboard)
      expect(r.tableScrolls, `${w}px table needs scrolling`).toBeLessThanOrEqual(0);
      expect(r.clipped, `${w}px clipped cells`).toEqual([]);
      expect(r.labels, `${w}px labels outside the card`).toEqual([]);
    }
  });

  test("heading order: one h2 per section with h3s (and h4s) beneath, no skipped levels", async ({
    page,
  }) => {
    await skipBoot(page);
    await page.goto("/");
    const all = await page.evaluate(() =>
      [...document.querySelectorAll("main h1, main h2, main h3, main h4, main h5")].map((h) => ({
        level: Number(h.tagName[1]),
        text: h.textContent!.trim(),
        section: h.closest("section")?.id ?? "",
      })),
    );
    expect(all.filter((h) => h.level === 1)).toHaveLength(1);
    all.forEach((h, i) => {
      if (i > 0)
        expect(
          h.level - all[i - 1]!.level,
          `${h.text} follows ${all[i - 1]!.text}`,
        ).toBeLessThanOrEqual(1);
    });
    for (const id of ["competitive-programming", "publications", "education"]) {
      const hs = all.filter((h) => h.section === id);
      expect(
        hs.filter((h) => h.level === 2),
        id,
      ).toHaveLength(1);
      expect(hs[0]!.level).toBe(2);
      expect(hs.filter((h) => h.level === 3).length, id).toBeGreaterThan(0);
    }
    const e = all
      .filter((h) => h.section === "competitive-programming")
      .map((h) => `h${h.level} ${h.text}`);
    expect(e).toEqual([
      "h2 Competitive programming",
      "h3 Codeforces rating",
      "h3 Achievements",
      "h3 Profiles",
    ]);
    const g = all.filter((h) => h.section === "education").map((h) => h.level);
    expect(g).toEqual([2, 3, 4, 4, 4, 3, 4, 4, 4, 4]);
    expect(all.filter((h) => h.section === "publications").map((h) => h.level)).toEqual([2, 3, 3]);
  });

  for (const theme of ["dark", "light"] as const) {
    test(`axe: zero serious/critical with a pointer-opened tooltip and a focused slider (${theme})`, async ({
      page,
    }) => {
      await skipBoot(page);
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await toGraph(page);
      const box = await plotBox(page);
      await surface(page).focus();
      if (project() === "mobile") {
        await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5);
      } else {
        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      }
      await expect(root(page)).toHaveAttribute("data-active", "");
      await page.waitForTimeout(700); // theme colour transitions must settle before axe samples colours
      const results = await new AxeBuilder({ page })
        .include("#competitive-programming")
        .include("#publications")
        .include("#education")
        .analyze();
      expect(
        results.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
      ).toEqual([]);
    });
  }
});

test.describe("competitive extra: regression with the chrome and stack", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  for (const [id, letter] of [
    ["competitive-programming", "E"],
    ["publications", "F"],
    ["education", "G"],
  ] as const) {
    test(`header indicator follows section ${letter} (${id})`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/#${id}`);
      await expect(page.locator(`#${id}`)).toHaveAttribute("data-active", "");
      const meta = SECTIONS.find((s) => s.id === id)!;
      if (project() === "mobile") {
        await expect(page.locator(".active-label")).toContainText(letter);
      } else {
        const nav = page.getByRole("navigation", { name: "Sections", exact: true });
        await expect(nav.locator(`a[href="#${id}"]`)).toHaveAttribute("aria-current", "location");
        await expect(nav.locator(`a[href="#${id}"]`)).toHaveAccessibleName(
          `${letter} ${meta.label}`,
        );
        await expect(nav.locator('a[aria-current="location"]')).toHaveCount(1);
      }
      await expect(page.locator(`#${id}-title`)).toHaveText(meta.title);
      expect(errors()).toEqual([]);
    });
  }

  test("Stack: the C results panel links to section E and lands on it", async ({ page }) => {
    await page.goto("/");
    const chip = page.locator('button[data-skill="c"]');
    await chip.scrollIntoViewIfNeeded();
    await chip.click();
    const link = page.locator("#stack a.stack-panel-link");
    await expect(link).toHaveAttribute("href", "#competitive-programming");
    await link.click();
    await expect(page.locator("#competitive-programming")).toHaveAttribute("data-active", "");
    await expect
      .poll(async () => {
        const h = await page.locator("#competitive-programming-title").boundingBox();
        const header = await page.locator(".site-header").boundingBox();
        return h !== null && header !== null && h.y >= header.height - 1 && h.y < 400;
      })
      .toBe(true);
    expect(new URL(page.url()).hash).toBe("#competitive-programming");
  });
});

/* ------------------------------------------------------------------------------------------ */
/* Round 2 probes: draw tracking at five viewports, tooltip geometry for all contests, peak pill, */
/* markup nesting of sections F and G.                                                           */
/* ------------------------------------------------------------------------------------------ */

const firstFrac = projected[0]!.x / W;
const lastFrac = projected[N - 1]!.x / W;
const peakFrac2 = projected[series.peakIndex]!.x / W;

async function trackState(page: Page) {
  return page.evaluate(() => {
    const q = (s: string) =>
      document.querySelector<HTMLElement | SVGElement>(`#competitive-programming ${s}`)!;
    const rg = q(".rg");
    const plot = q(".rg-static").getBoundingClientRect();
    const clipRect = q(".rg-reveal-rect");
    const clipOn = getComputedStyle(q(".rg-reveal")).clipPath !== "none";
    const right = Number(clipRect.getAttribute("x")) + Number(clipRect.getAttribute("width"));
    const scale = clipOn ? Math.max(0, Math.min(1, right / 1000)) : 1;
    const box = rg.getBoundingClientRect();
    const vh = window.innerHeight;
    const ring = q(".rg-peak-ring").getBoundingClientRect();
    const dots = document.querySelectorAll("#competitive-programming .rg-latest");
    const raw = clipRect.style.getPropertyValue("--rg-p").trim();
    return {
      p: raw === "" ? Number.NaN : Number(raw),
      clipped: getComputedStyle(q(".rg-reveal")).clipPath !== "none",
      clipFrac: scale,
      plotLeft: plot.left,
      plotW: plot.width,
      plotTop: plot.top,
      plotBottom: plot.bottom,
      boxTop: box.top,
      boxBottom: box.bottom,
      vh,
      visible: Math.max(0, Math.min(box.bottom, vh) - Math.max(box.top, 0)) / box.height,
      ringX: (ring.left + ring.width / 2 - plot.left) / plot.width,
      ringOpacity: Number(getComputedStyle(q(".rg-peak")).opacity),
      dotOpacity: dots.length ? Number(getComputedStyle(dots[0]!).opacity) : 0,
      hasDot: dots.length > 0,
    };
  });
}

/** Two animation frames, but never hang (frames can pause while a touch is held). */
async function settle2(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((res) => {
        const t = setTimeout(res, 120);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            clearTimeout(t);
            res();
          }),
        );
      }),
  );
}

async function settleTransitions(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished.catch(() => null)),
    ),
  );
}

test.describe("competitive extra: round 2 draw tracking probes", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(project() !== "desktop", "viewport is set explicitly; run once");
    await skipBoot(page);
  });

  for (const [vw, vh] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1440, 900],
    [2560, 1440],
  ] as const) {
    test(`small-step scroll: painted line tracks progress, completes exactly, never early, markers never ahead (${vw}x${vh})`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: vw, height: vh });
      await page.goto("/");
      await expect(surface(page)).toBeAttached();
      await page.addStyleTag({
        content: ".rg-peak, .rg-latest, .rg-drop, .rg-surface { visibility: hidden !important; }",
      });
      // start with the graph clearly below the fold, then step up the page by small amounts
      await scrollGraphTop(page, 1.25);
      const step = Math.max(10, Math.round(vh / 45));
      const down: Awaited<ReturnType<typeof trackState>>[] = [];
      let pixelChecks = 0;
      let firstFull = Number.NaN;
      for (let k = 0; k < 400; k++) {
        const s = await trackState(page);
        down.push(s);
        expect(s.clipped, "clip mechanism active").toBe(true);
        const tag = `(${vw}x${vh}) boxTop=${s.boxTop.toFixed(0)} p=${s.p}`;
        expect(Math.abs(s.clipFrac - s.p), `clip rect vs --rg-p ${tag}`).toBeLessThan(0.02);
        if (s.boxBottom <= s.vh)
          expect(s.clipFrac, `complete when box fully in view ${tag}`).toBeGreaterThanOrEqual(
            1 - 1e-3,
          );
        if (s.plotBottom <= s.vh)
          expect(s.clipFrac, `line complete when plot fully in view ${tag}`).toBeGreaterThanOrEqual(
            lastFrac - 0.02,
          );
        if (s.visible < 0.3)
          expect(s.clipFrac, `not complete while <30% visible ${tag}`).toBeLessThan(lastFrac);
        if (s.boxTop >= s.vh) expect(s.p, `nothing drawn below the fold ${tag}`).toBe(0);
        if (s.ringOpacity > 0)
          expect(s.clipFrac, `peak ring ahead of line ${tag}`).toBeGreaterThanOrEqual(
            peakFrac2 - 0.003,
          );
        if (s.hasDot && s.dotOpacity > 0)
          expect(s.clipFrac, `end dot ahead of line ${tag}`).toBeGreaterThanOrEqual(
            lastFrac - 0.003,
          );
        if (Number.isNaN(firstFull) && s.clipFrac >= lastFrac - 1e-3)
          firstFull = s.vh - s.boxBottom;
        // pixels: only when the whole plot is on screen, every few steps
        if (s.plotTop >= 0 && s.plotBottom <= s.vh && k % 3 === 0 && s.p > 0.02) {
          const painted = await lineExtent(page);
          const expected = s.p < firstFrac ? 0 : Math.min(s.p, lastFrac);
          expect(
            Math.abs(painted - expected),
            `painted ${painted.toFixed(3)} vs expected ${expected.toFixed(3)} ${tag}`,
          ).toBeLessThan(0.02);
          pixelChecks++;
        }
        if (s.boxTop <= 0.02 * s.vh) break;
        await page.evaluate((d) => window.scrollBy({ top: d, behavior: "instant" }), step);
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
      }
      test.info().annotations.push({
        type: `first complete at ${vw}x${vh}`,
        description: `box bottom ${(-firstFull).toFixed(0)}px past viewport bottom; ${pixelChecks} pixel checks; ${down.length} steps`,
      });
      expect(down[0]!.clipFrac).toBeLessThan(0.02);
      expect(down.at(-1)!.clipFrac).toBeGreaterThanOrEqual(1 - 1e-3);
      expect(pixelChecks, "pixel sampling happened").toBeGreaterThan(2);
      expect(
        down.some((s) => s.clipFrac > 0.1 && s.clipFrac < 0.9),
        "animates in between",
      ).toBe(true);
      down.forEach((s, i) => i > 0 && expect(s.p).toBeGreaterThanOrEqual(down[i - 1]!.p - 1e-9));

      // back up: the line un-draws in step with the scroll; the ring and end dot follow it back
      const up: Awaited<ReturnType<typeof trackState>>[] = [];
      for (let k = 0; k < 400; k++) {
        await page.evaluate((d) => window.scrollBy({ top: d, behavior: "instant" }), -step);
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        if (k % 3 === 0) await settleTransitions(page);
        const s = await trackState(page);
        up.push(s);
        const tag = `(up ${vw}x${vh}) boxTop=${s.boxTop.toFixed(0)} p=${s.p}`;
        expect(Math.abs(s.clipFrac - s.p), `clip rect vs --rg-p ${tag}`).toBeLessThan(0.02);
        if (s.boxBottom <= s.vh)
          expect(s.clipFrac, `complete ${tag}`).toBeGreaterThanOrEqual(1 - 1e-3);
        if (s.visible < 0.3)
          expect(s.clipFrac, `not complete while <30% visible ${tag}`).toBeLessThan(lastFrac);
        if (k % 3 === 0 && s.clipFrac < peakFrac2 - 0.003)
          expect(s.ringOpacity, `peak ring left behind ${tag}`).toBe(0);
        if (k % 3 === 0 && s.hasDot && s.clipFrac < lastFrac - 0.003)
          expect(s.dotOpacity, `end dot left behind ${tag}`).toBe(0);
        if (s.boxTop >= s.vh * 1.1) break;
      }
      up.forEach((s, i) => i > 0 && expect(s.p).toBeLessThanOrEqual(up[i - 1]!.p + 1e-9));
      expect(up.at(-1)!.p, "un-drawn again once the graph is back below the fold").toBe(0);
    });
  }
});

interface TipRow {
  i: number;
  name: string;
  lines: number;
  tipH: number;
  outside: string;
  clipped: string;
  dotCovered: boolean;
  docked: boolean;
}

/**
 * Reads the readout geometry for the currently shown contest. Floating readout (wide card): it must
 * lie inside the plot. Docked strip (card under 400px): it must lie under the plot and inside the
 * card; the marker check is the same in both modes.
 */
const readTip = () => {
  const q = (s: string) => document.querySelector<HTMLElement>(`#competitive-programming ${s}`)!;
  const plot = q(".rg-surface").getBoundingClientRect();
  const tip = q(".rg-tip").getBoundingClientRect();
  const dot = q(".rg-dot").getBoundingClientRect();
  const nameEl = q(".rg-tip-name");
  const lh = parseFloat(getComputedStyle(nameEl).lineHeight);
  const card = q(".rg-card").getBoundingClientRect();
  const docked = getComputedStyle(q(".rg-tip")).getPropertyValue("--rg-dock").trim() === "1";
  const outside: string[] = [];
  if (docked) {
    if (tip.top < plot.bottom - 0.5)
      outside.push(`strip overlaps plot ${(plot.bottom - tip.top).toFixed(1)}`);
    if (tip.left < card.left - 0.5) outside.push("strip left of card");
    if (tip.right > card.right + 0.5) outside.push("strip right of card");
    if (tip.bottom > card.bottom + 0.5) outside.push("strip below card");
  } else {
    if (tip.left < plot.left - 0.5) outside.push(`left ${(plot.left - tip.left).toFixed(1)}`);
    if (tip.right > plot.right + 0.5) outside.push(`right ${(tip.right - plot.right).toFixed(1)}`);
    if (tip.top < plot.top - 0.5) outside.push(`top ${(plot.top - tip.top).toFixed(1)}`);
    if (tip.bottom > plot.bottom + 0.5)
      outside.push(`bottom ${(tip.bottom - plot.bottom).toFixed(1)}`);
  }
  const clipped: string[] = [];
  for (const p of q(".rg-tip").querySelectorAll<HTMLElement>("p")) {
    const r = p.getBoundingClientRect();
    if (p.scrollWidth > p.clientWidth + 1)
      clipped.push(`${p.className} scrollWidth ${p.scrollWidth}>${p.clientWidth}`);
    if (p.scrollHeight > p.clientHeight + 1) clipped.push(`${p.className} scrollHeight`);
    if (
      r.left < tip.left - 0.5 ||
      r.right > tip.right + 0.5 ||
      r.bottom > tip.bottom + 0.5 ||
      r.top < tip.top - 0.5
    )
      clipped.push(`${p.className} outside tip box`);
  }
  const cx = dot.left + dot.width / 2;
  const cy = dot.top + dot.height / 2;
  const dotCovered = cx >= tip.left && cx <= tip.right && cy >= tip.top && cy <= tip.bottom;
  return {
    name: nameEl.textContent ?? "",
    lines: Math.round(nameEl.getBoundingClientRect().height / lh),
    tipH: tip.height,
    outside: outside.join(", "),
    clipped: clipped.join(", "),
    dotCovered,
    docked,
  };
};

test.describe("competitive extra: round 2 tooltip geometry for all contests", () => {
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
  });

  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [640, 900],
    [725, 900],
    [726, 900],
    [740, 900],
    [767, 900],
    [768, 1024],
    [1024, 768],
    [1440, 900],
  ] as const) {
    test(`keyboard/mouse path, all ${N} contests at ${w}px: inside the plot, full name, marker not covered, no layout shift`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await toGraph(page);
      await surface(page).focus();
      await page.keyboard.press("Home");
      const rows: TipRow[] = [];
      for (let i = 0; i < N; i++) {
        const r = await page.evaluate(readTip);
        rows.push({ i: i + 1, ...r });
        await page.keyboard.press("ArrowRight");
      }
      const bad = (f: (r: TipRow) => boolean) => rows.filter(f).map((r) => `#${r.i}`);
      const outside = bad((r) => r.outside !== "");
      const clipped = bad((r) => r.clipped !== "");
      const covered = bad((r) => r.dotCovered);
      const heights = [...new Set(rows.map((r) => Math.round(r.tipH)))].sort((a, b) => a - b);
      const byLines = [1, 2, 3, 4].map(
        (n) => `${n}-line: ${rows.filter((r) => r.lines === n).length}`,
      );
      test.info().annotations.push({
        type: `tooltip ${w}px`,
        description: `outside ${outside.length}, clipped ${clipped.length}, marker covered ${covered.length}; heights ${heights.join("/")}; ${byLines.join(", ")}`,
      });
      expect(
        outside,
        `${outside.length}/${N} outside plot at ${w}px, e.g. ${rows.find((r) => r.outside)?.outside}`,
      ).toEqual([]);
      expect(
        clipped,
        `${clipped.length}/${N} clipped at ${w}px, e.g. ${rows.find((r) => r.clipped)?.clipped}`,
      ).toEqual([]);
      expect
        .soft(covered, `${covered.length}/${N} marker centres under the tooltip at ${w}px`)
        .toEqual([]);
      expect(
        rows.every((r) => r.lines <= 3),
        "names wrap to at most three lines",
      ).toBe(true);
      if (rows.every((r) => r.docked)) {
        // docked strip: one fixed height whatever the name length
        expect(heights, `docked strip heights at ${w}px`).toHaveLength(1);
      }
      expect(
        await page.evaluate(() => (window as unknown as { __cls: number }).__cls),
      ).toBeLessThanOrEqual(0.01);
    });
  }

  for (const [w, h] of [
    [390, 844],
    [640, 900],
    [768, 1024],
    [1024, 768],
    [1440, 900],
  ] as const) {
    test(`mouse at the contest x positions, ${w}px: tooltip never covers the scrubbed marker`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await toGraph(page);
      const box = await plotBox(page);
      const covered: string[] = [];
      const outside: string[] = [];
      for (let i = 0; i < N; i++) {
        // pointer on the contest's own marker
        await page.mouse.move(
          box.x + Math.min(Math.max((projected[i]!.x / W) * box.width, 0.5), box.width - 0.5),
          box.y + (projected[i]!.y / H) * box.height,
        );
        await settle2(page);
        await expect
          .poll(() => root(page).evaluate((e) => e.hasAttribute("data-active")), {
            message: `tooltip active for contest #${i + 1}`,
          })
          .toBe(true);
        const r = await page.evaluate(readTip);
        if (r.dotCovered) covered.push(`#${i + 1}`);
        if (r.outside) outside.push(`#${i + 1}`);
      }
      test.info().annotations.push({
        type: `mouse ${w}`,
        description: `marker covered ${covered.length}/${N}, outside ${outside.length}`,
      });
      expect(outside, `${outside.length}/${N} outside the plot`).toEqual([]);
      expect(covered, `${covered.length}/${N} marker centres under the tooltip`).toEqual([]);
    });
  }

  for (const [w, h] of [
    [390, 844],
    [768, 1024],
    [1024, 768],
  ] as const) {
    test(`touch path, all ${N} contests at ${w}px, finger at 90% plot height: inside the plot, full name, marker not covered`, async ({
      page,
    }) => {
      test.skip(project() !== "mobile", "touch project");
      test.setTimeout(180_000);
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await toGraph(page);
      const box = await plotBox(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x, y }],
        });
      const rows: TipRow[] = [];
      for (let i = 0; i < N; i++) {
        const x = box.x + Math.min(Math.max((projected[i]!.x / W) * box.width, 1), box.width - 1);
        // a constant finger height (a vertical finger move would pan the page and hide the tooltip)
        const y = box.y + box.height * 0.9;
        if (i === 0) await touch("touchStart", x, y);
        else await touch("touchMove", x, y);
        await settle2(page);
        await expect
          .poll(() => root(page).evaluate((e) => e.hasAttribute("data-active")), {
            message: `tooltip active for contest #${i + 1}`,
          })
          .toBe(true);
        const r = await page.evaluate(readTip);
        rows.push({ i: i + 1, ...r });
      }
      await touch("touchEnd", 0, 0);
      const outside = rows.filter((r) => r.outside);
      const clipped = rows.filter((r) => r.clipped);
      const covered = rows.filter((r) => r.dotCovered);
      test.info().annotations.push({
        type: `touch ${w}`,
        description: `outside ${outside.length}, clipped ${clipped.length}, marker covered ${covered.length} of ${N}`,
      });
      expect(
        outside.length,
        `touch: ${outside.length}/${N} outside plot, e.g. ${outside[0]?.outside}`,
      ).toBe(0);
      expect(clipped.length, `touch: ${clipped.length}/${N} clipped`).toBe(0);
      expect(
        covered.length,
        `touch: ${covered.length}/${N} marker centres under the tooltip, first #${covered[0]?.i}`,
      ).toBe(0);
      expect(
        await page.evaluate(() => (window as unknown as { __cls: number }).__cls),
      ).toBeLessThanOrEqual(0.01);
    });
  }
});

test.describe("competitive extra: round 2 peak pill and markup", () => {
  for (const w of [320, 360, 390, 768]) {
    test(`the Peak pill stays inside the card and the viewport (${w}px)`, async ({ page }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      await skipBoot(page);
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto("/");
      await toGraph(page);
      const g = await page.evaluate(() => {
        const q = (s: string) => document.querySelector(`#competitive-programming ${s}`)!;
        const pill = q(".rg-peak-pill").getBoundingClientRect();
        const card = q(".rg-card").getBoundingClientRect();
        const plot = q(".rg-static").getBoundingClientRect();
        return {
          pill: [pill.left, pill.right, pill.top],
          card: [card.left, card.right, card.top],
          plot: [plot.left, plot.right],
          vw: innerWidth,
        };
      });
      expect(g.pill[0]!, "pill left vs card").toBeGreaterThanOrEqual(g.card[0]! - 0.5);
      expect(g.pill[1]!, "pill right vs card").toBeLessThanOrEqual(g.card[1]! + 0.5);
      expect(g.pill[0]!).toBeGreaterThanOrEqual(0);
      expect(g.pill[1]!).toBeLessThanOrEqual(g.vw);
      expect(g.pill[2]!, "pill top vs card").toBeGreaterThanOrEqual(g.card[2]! - 0.5);
    });
  }

  test("SSR HTML of sections F and G: no block element inside span/p/phrasing, no p in p", async ({
    request,
  }) => {
    const html = await (await request.get("/")).text();
    const VOID = new Set([
      "area",
      "base",
      "br",
      "col",
      "embed",
      "hr",
      "img",
      "input",
      "link",
      "meta",
      "source",
      "track",
      "wbr",
    ]);
    const BLOCK = new Set([
      "div",
      "p",
      "ul",
      "ol",
      "li",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "section",
      "article",
      "table",
      "dl",
      "blockquote",
      "figure",
      "header",
      "footer",
      "nav",
      "main",
      "aside",
      "form",
      "pre",
    ]);
    const PHRASING_PARENT = new Set([
      "span",
      "p",
      "strong",
      "em",
      "b",
      "i",
      "small",
      "code",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "button",
    ]);
    const problems: string[] = [];
    for (const id of ["publications", "education"]) {
      const start = html.indexOf(`id="${id}"`);
      expect(start, `#${id} in SSR HTML`).toBeGreaterThan(-1);
      const open = html.lastIndexOf("<section", start);
      const end = html.indexOf("</section>", start);
      const chunk = html.slice(open, end + 10);
      const stack: string[] = [];
      for (const m of chunk.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g)) {
        const [, close, rawTag, selfClose] = m;
        const tag = rawTag!.toLowerCase();
        if (close) {
          const at = stack.lastIndexOf(tag);
          if (at === -1) problems.push(`#${id}: stray </${tag}>`);
          else {
            if (at !== stack.length - 1)
              problems.push(`#${id}: </${tag}> closes over ${stack.slice(at + 1).join(">")}`);
            stack.length = at;
          }
          continue;
        }
        if (BLOCK.has(tag)) {
          const bad = stack.filter((t) => PHRASING_PARENT.has(t));
          if (bad.length) problems.push(`#${id}: <${tag}> inside <${bad.join("> <")}>`);
        }
        if (!VOID.has(tag) && !selfClose) stack.push(tag);
      }
      expect(stack, `#${id} balanced`).toEqual([]);
    }
    expect(problems).toEqual([]);
  });

  test("publication links open IEEE pages, mark the owner, and keep a clean accessible name", async ({
    page,
  }) => {
    await skipBoot(page);
    await page.goto("/");
    const rows = page.locator("#publications a.pub-row");
    await expect(rows).toHaveCount(publications.length);
    for (const [i, pub] of publications.entries()) {
      const a = rows.nth(i);
      await expect(a).toHaveAttribute("href", pub.link);
      await expect(a).toHaveAttribute("target", "_blank");
      await expect(a).toHaveAttribute("rel", /noopener/);
      expect(pub.link).toMatch(/^https:\/\/ieeexplore\.ieee\.org\//);
      await expect(a.locator("strong.pub-me")).toHaveText(profile.name);
      await expect(a.locator(".pub-authors")).toHaveText(pub.authors);
      expect(await a.evaluate((el) => el.querySelectorAll("div, p, h3").length)).toBeGreaterThan(0);
      // the anchor's own accessible name reads title + hint, not the index digits
      const href = await a.getAttribute("href");
      const popup = page.waitForEvent("popup", { timeout: 3000 }).catch(() => null);
      await page.route(`${new URL(pub.link).origin}/**`, (route) =>
        route.fulfill({ status: 200, body: "ok" }),
      );
      await a.click();
      const p = await popup;
      expect(p, `link ${i + 1} opens a new tab`).not.toBeNull();
      expect(p!.url()).toBe(href);
      await p!.close();
      await page.unroute(`${new URL(pub.link).origin}/**`);
    }
  });
});

/* ---------------------------------------------------------------------------------------------
 * Round 3: the docked readout (card under 400px) and the floating tooltip (wider)
 * ------------------------------------------------------------------------------------------- */

interface ModeState {
  wrapW: number;
  docked: boolean;
  position: string;
  display: string;
  opacity: number;
  bodyVis: string;
  hintVis: string;
  hintDisplay: string;
  hintText: string;
  inlineTransform: string;
  active: boolean;
  index: string | null;
  name: string;
  tipTop: number;
  tipBottom: number;
  tipLeft: number;
  tipRight: number;
  plotTop: number;
  plotBottom: number;
  plotLeft: number;
  plotRight: number;
  cardLeft: number;
  cardRight: number;
  cardBottom: number;
  cardH: number;
  tipH: number;
  belowTop: number;
  scrollH: number;
  dotCovered: boolean;
}

const modeState = (page: Page): Promise<ModeState> =>
  page.evaluate(() => {
    const q = (s: string) => document.querySelector<HTMLElement>(`#competitive-programming ${s}`)!;
    const wrap = q(".rg-wrap");
    const tip = q(".rg-tip");
    const cs = getComputedStyle(tip);
    const hint = q(".rg-tip-hint");
    const t = tip.getBoundingClientRect();
    const p = q(".rg-surface").getBoundingClientRect();
    const c = q(".rg-card").getBoundingClientRect();
    const d = q(".rg-dot").getBoundingClientRect();
    const cx = d.left + d.width / 2;
    const cy = d.top + d.height / 2;
    return {
      wrapW: wrap.getBoundingClientRect().width,
      docked: cs.getPropertyValue("--rg-dock").trim() === "1",
      position: cs.position,
      display: cs.display,
      opacity: Number(cs.opacity),
      bodyVis: getComputedStyle(q(".rg-tip-body")).visibility,
      hintVis: getComputedStyle(hint).visibility,
      hintDisplay: getComputedStyle(hint).display,
      hintText: hint.innerText.trim(),
      inlineTransform: tip.style.transform,
      active: wrap.hasAttribute("data-active"),
      index: q(".rg").getAttribute("data-index"),
      name: q(".rg-tip-name").textContent ?? "",
      tipTop: t.top,
      tipBottom: t.bottom,
      tipLeft: t.left,
      tipRight: t.right,
      plotTop: p.top,
      plotBottom: p.bottom,
      plotLeft: p.left,
      plotRight: p.right,
      cardLeft: c.left,
      cardRight: c.right,
      cardBottom: c.bottom,
      cardH: c.height,
      tipH: t.height,
      belowTop: window.scrollY + q(".rg-years-wrap").getBoundingClientRect().top,
      scrollH: document.documentElement.scrollHeight,
      dotCovered: cx >= t.left && cx <= t.right && cy >= t.top && cy <= t.bottom,
    };
  });

/** A strip is "shown" when docked and painted; the floating tooltip when floating and painted. */
const stripShown = (m: ModeState) => m.docked && m.display !== "none" && m.opacity === 1;
const floatShown = (m: ModeState) => !m.docked && m.display !== "none" && m.opacity === 1;

/** Checks that the readout state matches the mode the container query chose. */
function expectConsistent(m: ModeState, label: string) {
  expect(
    m.docked,
    `${label}: mode follows the ${DOCK_AT}px container (wrap ${m.wrapW.toFixed(2)})`,
  ).toBe(m.wrapW < DOCK_AT);
  expect(m.position, `${label}: position`).toBe(m.docked ? "relative" : "absolute");
  if (m.active) {
    expect(
      Number(stripShown(m)) + Number(floatShown(m)),
      `${label}: exactly one of strip/floating shown`,
    ).toBe(1);
    expect(m.dotCovered, `${label}: marker not covered`).toBe(false);
    if (m.docked) {
      expect(m.bodyVis, `${label}: strip body visible`).toBe("visible");
      expect(m.hintVis, `${label}: hint hidden while scrubbing`).toBe("hidden");
      expect(m.inlineTransform, `${label}: no stale transform on the strip`).toBe("");
      expect(m.tipTop, `${label}: strip under the plot`).toBeGreaterThanOrEqual(m.plotBottom - 0.5);
      expect(m.tipLeft).toBeGreaterThanOrEqual(m.cardLeft - 0.5);
      expect(m.tipRight).toBeLessThanOrEqual(m.cardRight + 0.5);
      expect(m.tipBottom).toBeLessThanOrEqual(m.cardBottom + 0.5);
    } else {
      expect(m.inlineTransform, `${label}: floating transform set`).not.toBe("");
      expect(m.tipLeft, `${label}: floating inside plot (left)`).toBeGreaterThanOrEqual(
        m.plotLeft - 0.5,
      );
      expect(m.tipRight).toBeLessThanOrEqual(m.plotRight + 0.5);
      expect(m.tipTop).toBeGreaterThanOrEqual(m.plotTop - 0.5);
      expect(m.tipBottom).toBeLessThanOrEqual(m.plotBottom + 0.5);
    }
  } else {
    expect(floatShown(m), `${label}: no floating tooltip while idle`).toBe(false);
    if (m.docked) {
      expect(m.hintVis, `${label}: idle strip shows the hint`).toBe("visible");
      expect(m.bodyVis, `${label}: idle strip hides the body`).toBe("hidden");
    }
  }
}

const settled = async (page: Page) => {
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished.catch(() => null)),
    ),
  );
};

const raf2 = (page: Page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

test.describe("competitive extra: round 3 docked readout and the 400px container boundary", () => {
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
  });
  const cls = (page: Page) => page.evaluate(() => (window as unknown as { __cls: number }).__cls);

  for (const [w, h] of [
    [320, 568],
    [390, 844],
  ] as const) {
    test(`docked strip has one height for 1, 2 and 3 line names and across idle, scrub, Esc (${w}px)`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await toGraph(page);
      await expect(root(page)).not.toHaveAttribute("data-active", "");
      const idle = await modeState(page);
      expect(idle.docked, "docked at this width").toBe(true);
      expectConsistent(idle, "idle");
      const same = (m: ModeState, label: string) => {
        expect(m.tipH, `${label}: strip height`).toBeCloseTo(idle.tipH, 1);
        expect(m.cardH, `${label}: card height`).toBeCloseTo(idle.cardH, 1);
        expect(m.belowTop, `${label}: element below the card`).toBeCloseTo(idle.belowTop, 1);
        expect(m.scrollH, `${label}: document height`).toBe(idle.scrollH);
      };
      await surface(page).focus();
      await page.keyboard.press("Home");
      const linesSeen = new Map<number, number>();
      for (let i = 0; i < N; i++) {
        const m = await modeState(page);
        const lines = await page.evaluate(() => {
          const e = document.querySelector<HTMLElement>("#competitive-programming .rg-tip-name")!;
          const r = document.createRange();
          r.selectNodeContents(e);
          return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size;
        });
        linesSeen.set(lines, (linesSeen.get(lines) ?? 0) + 1);
        expect(m.name).toBe(series.points[i]!.contestName);
        same(m, `contest #${i + 1} (${lines} lines)`);
        await page.keyboard.press("ArrowRight");
      }
      // a 3-line name (synthetic when the data has none at this width) must not move anything either
      const synthetic = await page.evaluate(() => {
        const e = document.querySelector<HTMLElement>("#competitive-programming .rg-tip-name")!;
        const textLines = () => {
          const r = document.createRange();
          r.selectNodeContents(e);
          return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size;
        };
        let text = "Codeforces Round";
        e.textContent = text;
        while (textLines() < 3) {
          text += " Division Educational Beta";
          e.textContent = text;
        }
        return textLines();
      });
      expect(synthetic).toBe(3);
      await raf2(page);
      same(await modeState(page), "synthetic 3-line name");
      await page.keyboard.press("Home");
      await page.keyboard.press("Escape");
      await expect(root(page)).not.toHaveAttribute("data-active", "");
      await raf2(page);
      const after = await modeState(page);
      expectConsistent(after, "after Esc");
      same(after, "after Esc");
      test.info().annotations.push({
        type: `name lines at ${w}px`,
        description: [...linesSeen.entries()]
          .sort()
          .map(([k, v]) => `${k}-line: ${v}`)
          .join(", "),
      });
      expect(linesSeen.has(1) || linesSeen.has(2), "real data has short names too").toBe(true);
      expect(await cls(page), "layout-shift sum").toBeLessThanOrEqual(0.01);
    });
  }

  test("the 400px container boundary: scan every viewport width, exactly one readout mode, no stale tooltip when resizing across it", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "viewport is set explicitly; run once");
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1700, height: 900 });
    await page.goto("/");
    await toGraph(page);
    const widthAt = async (vw: number) => {
      await page.setViewportSize({ width: vw, height: 900 });
      await settled(page);
      const m = await modeState(page);
      return { vw, wrap: m.wrapW, docked: m.docked };
    };
    const scan: { vw: number; wrap: number; docked: boolean }[] = [];
    for (let vw = 320; vw <= 1700; vw += 20) scan.push(await widthAt(vw));
    // the mode must follow the container width exactly, wherever the layout puts the card
    for (const s of scan)
      expect(s.docked, `${s.vw}px (wrap ${s.wrap.toFixed(1)})`).toBe(s.wrap < DOCK_AT);
    const crossings: [number, number][] = [];
    for (let i = 1; i < scan.length; i++) {
      if (scan[i]!.docked !== scan[i - 1]!.docked) crossings.push([scan[i - 1]!.vw, scan[i]!.vw]);
    }
    test.info().annotations.push({
      type: "boundary crossings (viewport px)",
      description:
        crossings.map(([a, b]) => `${a}..${b}`).join("; ") +
        ` | wrap widths: ${scan
          .filter((s, i) => i % 6 === 0)
          .map((s) => `${s.vw}:${Math.round(s.wrap)}`)
          .join(" ")}`,
    });
    expect(
      crossings.length,
      `the card crosses ${DOCK_AT}px somewhere between 320 and 1700`,
    ).toBeGreaterThan(0);

    for (const [a, b] of crossings) {
      // refine to the exact viewport pixel
      let lo = a;
      let hi = b;
      const dockedLo = scan.find((s) => s.vw === a)!.docked;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if ((await widthAt(mid)).docked === dockedLo) lo = mid;
        else hi = mid;
      }
      const under = dockedLo ? lo : hi; // viewport width whose card is just under DOCK_AT
      const over = dockedLo ? hi : lo;
      const mu = await (async () => (await widthAt(under), modeState(page)))();
      const mo = await (async () => (await widthAt(over), modeState(page)))();
      test.info().annotations.push({
        type: `boundary ${under} / ${over}`,
        description: `wrap ${mu.wrapW.toFixed(2)} (docked) / ${mo.wrapW.toFixed(2)} (floating)`,
      });
      expect(mu.wrapW).toBeLessThan(DOCK_AT);
      expect(mo.wrapW).toBeGreaterThanOrEqual(DOCK_AT);
      expect(mu.wrapW, "just under").toBeGreaterThan(DOCK_AT - 40);
      expect(mo.wrapW, "just over").toBeLessThan(DOCK_AT + 40);

      for (const via of ["keyboard", "mouse"] as const) {
        for (const start of [under, over]) {
          await widthAt(start);
          const startM = await modeState(page);
          if (via === "keyboard") {
            await surface(page).focus();
            await page.keyboard.press("Home");
            for (let k = 0; k < 7; k++) await page.keyboard.press("PageUp");
          } else {
            // keyboard focus from the previous round would (rightly) keep the readout open
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
            await page.mouse.move(2, 2);
            const box = (await surface(page).boundingBox())!;
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
          }
          await expect(root(page)).toHaveAttribute("data-active", "");
          await settled(page);
          const before = await modeState(page);
          expectConsistent(before, `${via} ${start}px before resize`);
          // cross the boundary mid-scrub, then back
          for (const to of [start === under ? over : under, start]) {
            await page.setViewportSize({ width: to, height: 900 });
            await settled(page);
            await settled(page);
            const m = await modeState(page);
            const label = `${via} ${start}->${to}px (wrap ${m.wrapW.toFixed(2)})`;
            if (via === "keyboard") {
              expect(m.active, `${label}: still active (focused)`).toBe(true);
              expect(m.index, `${label}: same contest`).toBe(before.index);
              expect(m.name).toBe(before.name);
            }
            expectConsistent(m, label);
          }
          // the readout still works after the round trip
          if (via === "keyboard") {
            await page.keyboard.press("ArrowLeft");
            expectConsistent(await modeState(page), `${via} ${start}px after round trip`);
            await page.keyboard.press("Escape");
            await settled(page);
            expectConsistent(await modeState(page), `${via} ${start}px after Esc`);
          } else {
            await page.mouse.move(2, 2);
            await expect(root(page)).not.toHaveAttribute("data-active", "");
            await settled(page); // the fade-out transition must finish before the state is read
            expectConsistent(await modeState(page), `${via} ${start}px after leave`);
          }
          expect(startM.wrapW).toBeGreaterThan(0);
        }
      }
    }
    expect(await cls(page), "layout-shift sum").toBeLessThanOrEqual(0.05);
  });

  test("hint text matches the input type, shows until the first scrub and returns after Esc", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await toGraph(page);
    const touch = project() === "mobile";
    const idle = await modeState(page);
    expect(idle.docked).toBe(true);
    expect(idle.hintText).toBe(touch ? "Drag across the graph" : "Hover or use arrow keys");
    const other = await page.evaluate(
      (cls) => {
        const e = document.querySelector<HTMLElement>(`#competitive-programming ${cls}`)!;
        return getComputedStyle(e).display;
      },
      touch ? ".rg-hint-fine" : ".rg-hint-touch",
    );
    expect(other, "the other hint is not rendered").toBe("none");
    expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(touch);
    // not a control: no role, no tabindex, not focusable, hidden from assistive tech
    const dead = await page.locator("#competitive-programming .rg-tip").evaluate((e) => ({
      ariaHidden: e.getAttribute("aria-hidden"),
      focusable: e.querySelectorAll("a, button, input, [tabindex], [role]").length,
      cursor: getComputedStyle(e).cursor,
      pe: getComputedStyle(e).pointerEvents,
    }));
    expect(dead).toEqual({ ariaHidden: "true", focusable: 0, cursor: "auto", pe: "none" });
    // first scrub: input type dependent
    const box = (await surface(page).boundingBox())!;
    if (touch) await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5);
    else await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(root(page)).toHaveAttribute("data-active", "");
    const active = await modeState(page);
    expect(active.hintVis).toBe("hidden");
    expect(active.bodyVis).toBe("visible");
    // back to the hint
    if (touch) await page.touchscreen.tap(8, 8);
    else await page.mouse.move(2, 2);
    await expect(root(page)).not.toHaveAttribute("data-active", "");
    const back = await modeState(page);
    expect(back.hintVis).toBe("visible");
    expect(back.bodyVis).toBe("hidden");
    expect(back.tipH).toBeCloseTo(idle.tipH, 1);
    // a wide card shows no hint at all (the floating tooltip only appears while scrubbing)
    await page.setViewportSize({ width: 1280, height: 800 });
    await raf2(page);
    const wide = await modeState(page);
    expect(wide.docked).toBe(false);
    expect(wide.hintDisplay).toBe("none");
    expect(floatShown(wide)).toBe(false);
  });

  for (const [w, h] of [
    [390, 844],
    [1280, 800],
  ] as const) {
    test(`aria-valuetext and the visible readout agree for sampled contests (${w}px)`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await toGraph(page);
      await surface(page).focus();
      await page.keyboard.press("Home");
      let at = 0;
      for (const target of SAMPLE) {
        await walkTo(page, at, target);
        at = target;
        await settleTransitions(page);
        const r = await page.evaluate(() => {
          const q = (s: string) =>
            document.querySelector<HTMLElement>(`#competitive-programming ${s}`)!;
          const tip = q(".rg-tip");
          return {
            text: q(".rg-surface").getAttribute("aria-valuetext") ?? "",
            name: q(".rg-tip-name").textContent ?? "",
            meta: q(".rg-tip-meta").textContent ?? "",
            change: q(".rg-tip-change").textContent ?? "",
            tipOpacity: getComputedStyle(tip).opacity,
            bodyVis: getComputedStyle(q(".rg-tip-body")).visibility,
          };
        });
        const date = r.meta.split(" · ")[0];
        const m = /^(\d+) → (\d+)/.exec(r.change);
        const u = /^Unrated → (\d+)/.exec(r.change);
        const range = m
          ? `rating ${m[1]} to ${m[2]}`
          : u
            ? `first rated contest, rating ${u[1]}`
            : "?";
        expect(r.text, `contest #${target + 1}`).toBe(`${r.name}, ${date}, ${range}`);
        expect(r.tipOpacity).toBe("1");
        expect(r.bodyVis).toBe("visible");
      }
    });
  }

  test("with JS disabled there is no strip, no hint, no dead control, and the line is complete", async ({
    browser,
  }) => {
    for (const [w, h] of [
      [320, 568],
      [390, 844],
      [1280, 800],
    ] as const) {
      const ctx = await browser.newContext({
        javaScriptEnabled: false,
        viewport: { width: w, height: h },
        baseURL: `http://127.0.0.1:3100`,
      });
      const page = await ctx.newPage();
      await page.goto("/");
      const r = await page.evaluate(() => {
        const q = (s: string) =>
          document.querySelector<HTMLElement>(`#competitive-programming ${s}`)!;
        const wrap = q(".rg-wrap");
        const rg = q(".rg");
        const tip = q(".rg-tip");
        return {
          tipDisplay: getComputedStyle(tip).display,
          tipBox: tip.getBoundingClientRect().height,
          hintBoxes: q(".rg-tip-hint").getClientRects().length,
          surface: getComputedStyle(q(".rg-surface")).display,
          sliders: document.querySelectorAll("#competitive-programming [role=slider]").length,
          tabbableInGraph: [...wrap.querySelectorAll("[tabindex]")].filter(
            (e) => getComputedStyle(e).display !== "none",
          ).length,
          reserved: wrap.getBoundingClientRect().height - rg.getBoundingClientRect().height,
          clip: getComputedStyle(q(".rg-reveal")).clipPath,
          peak: getComputedStyle(q(".rg-peak")).opacity,
          drop: getComputedStyle(q(".rg-drop")).opacity,
          latest: document.querySelector("#competitive-programming .rg-latest")
            ? getComputedStyle(q(".rg-latest")).opacity
            : "1",
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(r, `${w}px`).toEqual({
        tipDisplay: "none",
        tipBox: 0,
        hintBoxes: 0,
        surface: "none",
        sliders: 1, // present in markup, but not rendered (display none): see tabbableInGraph
        tabbableInGraph: 0,
        reserved: 0,
        clip: "none",
        peak: "1",
        drop: r.drop,
        latest: "1",
        overflow: r.overflow,
      });
      expect(r.overflow, `${w}px horizontal overflow`).toBeLessThanOrEqual(0);
      expect(Number(r.drop), `${w}px drop lines visible`).toBeGreaterThan(0);
      await ctx.close();
    }
  });

  test("reduced motion: the line is complete and the readout works (docked and floating)", async ({
    page,
  }) => {
    test.skip(project() !== "reduced-motion", "reduced-motion project only");
    for (const [w, h] of [
      [1280, 800],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await scrollGraphTop(page, 0.95); // before the graph is on screen: would be un-drawn with motion
      const s = await drawState(page);
      expect(s.clipped, `${w}px clip`).toBe(false);
      await toGraph(page);
      await page.addStyleTag({
        content: ".rg-peak, .rg-latest, .rg-drop, .rg-surface { visibility: hidden !important; }",
      });
      expect(await lineExtent(page), `${w}px painted line extent`).toBeGreaterThan(0.98);
      await page.addStyleTag({ content: ".rg-surface { visibility: visible !important; }" });
      await surface(page).focus();
      await page.keyboard.press("Home");
      await page.keyboard.press("PageUp");
      const c = series.points[10]!;
      await expect(page.locator(".rg-tip-name")).toHaveText(c.contestName);
      const m = await modeState(page);
      expect(m.docked).toBe(w < 480); // 390: docked strip; 1280: floating tooltip
      expectConsistent(m, `reduced motion ${w}px keyboard`);
      const box = (await surface(page).boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5);
      await expect(root(page)).toHaveAttribute(
        "data-index",
        String(nearestPoint(projected, 700)!.i + 1),
      );
      expectConsistent(await modeState(page), `reduced motion ${w}px mouse`);
    }
  });

  for (const [w, h] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    test(`clip rect: at full progress it overshoots both ends (no cut caps, pixel-identical to unclipped); at progress 0 nothing shows (${w}px)`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await toGraph(page);
      await page.addStyleTag({
        content: ".rg-peak, .rg-latest, .rg-drop, .rg-surface { visibility: hidden !important; }",
      });
      await expect.poll(() => drawState(page).then((s) => s.p)).toBe(1);
      const attrs = await page.evaluate(() => {
        const r = document.querySelector("#competitive-programming .rg-reveal-rect")!;
        const line = document.querySelector<SVGGraphicsElement>(
          "#competitive-programming .rg-line",
        )!;
        const bb = line.getBBox();
        return {
          x: Number(r.getAttribute("x")),
          width: Number(r.getAttribute("width")),
          min: bb.x,
          max: bb.x + bb.width,
        };
      });
      expect(attrs.x, "left edge of the clip is left of the path").toBeLessThan(attrs.min);
      expect(attrs.x + attrs.width, "right edge of the clip is right of the path").toBeGreaterThan(
        attrs.max,
      );
      expect(attrs.x).toBe(-8);
      expect(attrs.width).toBe(1016);
      // pixels: count line-coloured pixels in a region wider than the plot, clipped vs unclipped
      const count = async () => {
        const b = await plotBox(page);
        const shot = await page.screenshot({
          clip: { x: b.x - 12, y: b.y - 8, width: b.width + 24, height: b.height + 16 },
        });
        return page.evaluate(async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext("2d")!;
          g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data;
          const line = getComputedStyle(document.querySelector(".rg-line")!)
            .stroke.match(/\d+/g)!
            .map(Number);
          let n = 0;
          for (let i = 0; i < d.length; i += 4) {
            const diff =
              Math.abs(d[i]! - line[0]!) +
              Math.abs(d[i + 1]! - line[1]!) +
              Math.abs(d[i + 2]! - line[2]!);
            if (diff < 60) n += 1;
          }
          return n;
        }, shot.toString("base64"));
      };
      const clipped = await count();
      await page.addStyleTag({ content: ".rg-reveal { clip-path: none !important; }" });
      const unclipped = await count();
      expect(clipped, "line pixels present").toBeGreaterThan(100);
      expect(clipped, `clipped ${clipped} vs unclipped ${unclipped} line pixels`).toBe(unclipped);
      // progress 0: the island writes width 0 (real scroll), and no line pixel is painted
      await page.evaluate(() => {
        for (const s of document.querySelectorAll("style")) {
          if (s.textContent?.includes("clip-path: none !important")) s.remove();
        }
      });
      await scrollGraphTop(page, 1.3);
      const zero = await page.evaluate(() => {
        const r = document.querySelector("#competitive-programming .rg-reveal-rect")!;
        return {
          width: r.getAttribute("width"),
          p: (r as SVGElement).style.getPropertyValue("--rg-p"),
        };
      });
      expect(zero).toEqual({ width: "0", p: "0.0000" });
      await page
        .locator("#competitive-programming .rg-card")
        .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect.poll(() => drawState(page).then((d) => d.p)).toBe(1);
      await page.evaluate(() => {
        document
          .querySelector("#competitive-programming .rg-reveal-rect")!
          .setAttribute("width", "0");
      });
      await raf2(page);
      const atZero = await count();
      // baseline: the same region with the whole reveal group (line and area) removed
      await page.addStyleTag({ content: ".rg-reveal { visibility: hidden !important; }" });
      const baseline = await count();
      expect(
        atZero,
        `line-coloured pixels at progress 0 ${atZero} vs without the line ${baseline}`,
      ).toBe(baseline);
    });
  }

  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ] as const) {
    test(`the line completes exactly when the plot is fully in view (${w}x${h})`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "viewport is set explicitly; run once");
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await toGraph(page);
      const H = await page.evaluate(
        () =>
          document.querySelector("#competitive-programming .rg")!.getBoundingClientRect().height,
      );
      const at = async (top: number) => {
        await page.evaluate((t) => {
          const el = document.querySelector("#competitive-programming .rg")!;
          window.scrollTo({
            top: window.scrollY + el.getBoundingClientRect().top - t,
            behavior: "instant",
          });
        }, top);
        await raf2(page);
        return page.evaluate(() => {
          const rg = document.querySelector("#competitive-programming .rg")!;
          const plot = document.querySelector("#competitive-programming .rg-surface")!;
          const rect = document.querySelector("#competitive-programming .rg-reveal-rect")!;
          const right = Number(rect.getAttribute("x")) + Number(rect.getAttribute("width"));
          return {
            top: rg.getBoundingClientRect().top,
            plotBottom: plot.getBoundingClientRect().bottom,
            vh: window.innerHeight,
            p: Number((rect as SVGElement).style.getPropertyValue("--rg-p")),
            right,
          };
        });
      };
      // largest `top` (graph further down) at which the line is already complete
      let lo = h - H - 80; // complete
      let hi = h - H + 200; // not complete
      expect((await at(lo)).p).toBe(1);
      expect((await at(hi)).p).toBeLessThan(1);
      while (hi - lo > 0.5) {
        const mid = (lo + hi) / 2;
        if ((await at(mid)).p >= 1) lo = mid;
        else hi = mid;
      }
      const edge = await at(lo);
      test.info().annotations.push({
        type: `complete at ${w}x${h}`,
        description: `plot bottom ${edge.plotBottom.toFixed(1)} vs viewport ${edge.vh} (delta ${(edge.plotBottom - edge.vh).toFixed(1)}px)`,
      });
      expect(edge.right).toBeGreaterThanOrEqual(1000);
      // complete exactly when the plot (whose bottom is 32px above the graph box bottom) is in view
      expect(
        edge.plotBottom - edge.vh,
        "plot bottom vs viewport bottom at completion",
      ).toBeLessThanOrEqual(3);
      expect(edge.plotBottom - edge.vh).toBeGreaterThanOrEqual(-3);
      // 10px earlier (plot still partly below the fold) it is not complete, and it is monotonic
      const early = await at(lo + 10);
      expect(early.p, "not complete 10px before the plot is in view").toBeLessThan(1);
      expect(early.right).toBeLessThan(1000);
    });
  }

  for (const theme of ["dark", "light"] as const) {
    test(`axe: zero serious/critical with the docked readout idle and active (${theme})`, async ({
      page,
    }) => {
      test.skip(project() === "reduced-motion", "covered by the mobile and desktop projects");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await toGraph(page);
      const run = async (label: string) => {
        await page.waitForTimeout(700); // theme colour transitions settle before axe samples colours
        const results = await new AxeBuilder({ page })
          .include("#competitive-programming")
          .analyze();
        expect(
          results.violations
            .filter((v) => v.impact === "serious" || v.impact === "critical")
            .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
          `${theme} ${label}`,
        ).toEqual([]);
      };
      expect((await modeState(page)).docked).toBe(true);
      await run("idle (hint showing)");
      await surface(page).focus();
      await page.keyboard.press("PageDown");
      await expect(root(page)).toHaveAttribute("data-active", "");
      await run("active (contest showing)");
      // longest-name contest at the narrowest width: the strip must still fit and have contrast
      expect(await cls(page)).toBeLessThanOrEqual(0.01);
    });
  }

  test("axe at 320px: zero serious/critical and no scrollable region the keyboard cannot reach", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "viewport is set explicitly; run once");
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    await toGraph(page);
    // the Rating-by-year table fits without a sideways scroll (the cause of the axe finding)
    const table = await page.evaluate(() => {
      const el = document.querySelector(".rg-table-scroll")!;
      return { scrollW: el.scrollWidth, clientW: el.clientWidth };
    });
    expect(table.scrollW, "year table needs no sideways scroll at 320px").toBeLessThanOrEqual(
      table.clientW,
    );
    await page.waitForTimeout(700); // theme colour transitions settle before axe samples colours
    const results = await new AxeBuilder({ page })
      .include("#competitive-programming")
      .include("#publications")
      .include("#education")
      .analyze();
    expect(
      results.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
    ).toEqual([]);
    expect(results.violations.map((v) => v.id)).not.toContain("scrollable-region-focusable");
  });

  test("no horizontal overflow at 320 with the docked readout active on sampled contests", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "viewport is set explicitly; run once");
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    await toGraph(page);
    await surface(page).focus();
    await page.keyboard.press("Home");
    let at = 0;
    for (const target of SAMPLE) {
      await walkTo(page, at, target);
      at = target;
      const r = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        tipRight: document
          .querySelector("#competitive-programming .rg-tip")!
          .getBoundingClientRect().right,
        vw: window.innerWidth,
      }));
      expect(r.overflow, `contest #${target + 1}`).toBeLessThanOrEqual(0);
      expect(r.tipRight).toBeLessThanOrEqual(r.vw);
    }
  });
  test("round 4 probe: just below and just above the dock width, one readout mode and an uncovered marker for all contests", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "viewport is set explicitly; run once");
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1700, height: 900 });
    await page.goto("/");
    await toGraph(page);
    const probe = async (vw: number) => {
      await page.setViewportSize({ width: vw, height: 900 });
      await settled(page);
      return modeState(page);
    };
    const scan: { vw: number; docked: boolean }[] = [];
    for (let vw = 320; vw <= 1700; vw += 20) scan.push({ vw, docked: (await probe(vw)).docked });
    const pairs: { under: number; over: number }[] = [];
    for (let i = 1; i < scan.length; i++) {
      if (scan[i]!.docked === scan[i - 1]!.docked) continue;
      let lo = scan[i - 1]!.vw;
      let hi = scan[i]!.vw;
      const dockedLo = scan[i - 1]!.docked;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if ((await probe(mid)).docked === dockedLo) lo = mid;
        else hi = mid;
      }
      pairs.push({ under: dockedLo ? lo : hi, over: dockedLo ? hi : lo });
    }
    expect(pairs.length, "the card crosses the dock width").toBeGreaterThan(0);
    const floatingWidths = new Set<number>();
    for (const { under, over } of pairs) {
      for (const vw of [under, over]) {
        const m0 = await probe(vw);
        const expectDocked = m0.wrapW < DOCK_AT;
        if (!expectDocked) floatingWidths.add(vw);
        await surface(page).focus();
        await page.keyboard.press("Home");
        await expect(root(page)).toHaveAttribute("data-active", "");
        await settled(page); // the fade-in finishes before opacity is read
        const bad: string[] = [];
        for (let i = 0; i < N; i++) {
          const m = await modeState(page);
          const r = await page.evaluate(readTip);
          const one = Number(stripShown(m)) + Number(floatShown(m));
          if (m.docked !== expectDocked) bad.push(`#${i + 1} mode`);
          if (one !== 1) bad.push(`#${i + 1} shown=${one}`);
          if (r.dotCovered) bad.push(`#${i + 1} covered`);
          if (!m.docked && r.outside !== "") bad.push(`#${i + 1} outside ${r.outside}`);
          await page.keyboard.press("ArrowRight");
        }
        test.info().annotations.push({
          type: `dock probe ${vw}px`,
          description: `wrap ${m0.wrapW.toFixed(2)} ${expectDocked ? "docked" : "floating"}; bad ${bad.length}`,
        });
        expect(bad, `${vw}px (wrap ${m0.wrapW.toFixed(2)})`).toEqual([]);
        await page.keyboard.press("Escape");
      }
    }
    expect(floatingWidths.size, "the smallest floating width was exercised").toBeGreaterThan(0);
  });
});
