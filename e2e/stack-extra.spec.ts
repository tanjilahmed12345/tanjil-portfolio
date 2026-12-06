import { expect, test, type Page } from "@playwright/test";
import { projects, projectsBySkill } from "../src/content/projects";
import { skillGroups } from "../src/content/skills";
import { EXTRA_STACK_ITEMS } from "../src/content/stack";
import { getStackItems, groupStackByLayer } from "../src/lib/stack";
import { collectErrors, skipBoot } from "./helpers";

/** QA probes for T7 (Stack + marquee): every-skill highlight, logo legibility, focus, layout. */
const project = () => test.info().project.name;
const chip = (page: Page, id: string) => page.locator(`button[data-skill="${id}"]`);
const items = getStackItems();
const slugs = projects.map((p) => p.slug);
/** Skill ids in DOM (Tab) order: layer by layer. */
const domOrder = groupStackByLayer().flatMap((g) => g.items.map((i) => i.id));

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

test.describe("stack probes: content parity and per-skill highlight", () => {
  test("70 skills from skills.ts plus 8 extras each appear exactly once with their exact name", async ({
    page,
  }) => {
    await page.goto("/");
    const expected = [
      ...skillGroups.flatMap((g) => g.items.map((i) => [i.id, i.name] as const)),
      ...EXTRA_STACK_ITEMS.map((i) => [i.id, i.name] as const),
    ];
    expect(expected).toHaveLength(78);
    const rendered = await page.locator("#stack button.stack-chip").evaluateAll((els) =>
      els.map((el) => ({
        id: el.getAttribute("data-skill")!,
        name: el.querySelector(".stack-chip-name")!.firstChild!.textContent!,
      })),
    );
    expect(rendered).toHaveLength(78);
    expect(new Set(rendered.map((r) => r.id)).size).toBe(78);
    const byId = new Map(rendered.map((r) => [r.id, r.name]));
    for (const [id, name] of expected) expect(byId.get(id), id).toBe(name);
  });

  test("for every one of the 78 skills the highlighted cards equal projectsBySkill", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/");
    await page.locator("#stack").scrollIntoViewIfNeeded();
    for (const item of items) {
      const want = [...(projectsBySkill[item.id] ?? [])].sort();
      await chip(page, item.id).click();
      await expect(page.locator("#stack .stack-panel-skill"), item.id).toHaveText(item.name);
      await expect(page.locator("#projects article[data-skill-match]"), item.id).toHaveCount(
        want.length,
      );
      await expect(page.locator("#projects article[data-skill-dim]"), item.id).toHaveCount(
        want.length === 0 ? 0 : slugs.length - want.length,
      );
      const got = await page.evaluate(() => ({
        match: Array.from(document.querySelectorAll("#projects article[data-skill-match]")).map(
          (a) => a.getAttribute("data-project-slug")!,
        ),
        dim: Array.from(document.querySelectorAll("#projects article[data-skill-dim]")).map((a) =>
          a.getAttribute("data-project-slug")!,
        ),
        chips: Array.from(document.querySelectorAll("#stack a.stack-result")).map((a) =>
          a.getAttribute("href"),
        ),
      }));
      expect(got.match.sort(), `${item.id} match`).toEqual(want);
      expect(got.dim.sort(), `${item.id} dim`).toEqual(
        want.length === 0 ? [] : slugs.filter((s) => !want.includes(s)).sort(),
      );
      expect(got.chips, `${item.id} chips`).toEqual(
        (projectsBySkill[item.id] ?? []).map((s) => `#project-${s}`),
      );
      await chip(page, item.id).click(); // deselect so the next iteration starts clean
      await expect(
        page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
      ).toHaveCount(0);
    }
  });
});

test.describe("stack probes: logos", () => {
  test("all 45 logo files return 200 and every logo mark is visible against its tile in both themes", async ({
    page,
    request,
  }) => {
    test.skip(project() !== "desktop", "pixel analysis once");
    test.setTimeout(120_000);
    const logos = [...new Set(items.filter((i) => i.logo).map((i) => i.logo!))];
    expect(logos).toHaveLength(45);
    for (const logo of logos) {
      const res = await request.get(`/images/skills/${logo}.svg`);
      expect(res.status(), logo).toBe(200);
      expect(res.headers()["content-type"], logo).toContain("svg");
    }
    const weak: string[] = [];
    for (const theme of ["dark", "light"] as const) {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await page.evaluate(async () => {
        for (const el of Array.from(document.querySelectorAll<HTMLElement>("#stack .stack-node"))) {
          el.scrollIntoView();
          await new Promise((r) => setTimeout(r, 120));
        }
      });
      for (const state of ["rest", "selected"] as const) {
        for (const item of items.filter((i) => i.logo)) {
          const c = chip(page, item.id);
          await c.evaluate((el) =>
            el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior }),
          );
          if (state === "selected") await c.click();
          await page.mouse.move(0, 0);
          await page.waitForTimeout(40);
          const png = await c.locator(".stack-tile").screenshot();
          const stats = await page.evaluate(async (b64) => {
            const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
            const bmp = await createImageBitmap(blob);
            const cv = document.createElement("canvas");
            cv.width = bmp.width;
            cv.height = bmp.height;
            const ctx = cv.getContext("2d")!;
            ctx.drawImage(bmp, 0, 0);
            const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
            const lum = (r: number, g: number, b: number) => {
              const f = (v: number) => {
                const s = v / 255;
                return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
              };
              return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            };
            // the tile's own background: the pixel just inside the top-left, clear of the corner radius
            const o = (3 * cv.width + 3) * 4;
            const bg = lum(d[o]!, d[o + 1]!, d[o + 2]!);
            let far = 0;
            let differing = 0;
            const total = (cv.width - 8) * (cv.height - 8);
            for (let y = 4; y < cv.height - 4; y++)
              for (let x = 4; x < cv.width - 4; x++) {
                const i = (y * cv.width + x) * 4;
                const l = lum(d[i]!, d[i + 1]!, d[i + 2]!);
                const ratio = (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05);
                far = Math.max(far, ratio);
                if (ratio > 1.4) differing++;
              }
            return { far, coverage: differing / total };
          }, png.toString("base64"));
          // at rest the greyscale filter must give a clear mark; selected/hover show the brand colour
          // unfiltered (pale marks such as React cyan are weaker, so only invisibility fails there)
          const minFar = state === "rest" ? 3 : 1.3;
          if (stats.far < minFar || stats.coverage < (state === "rest" ? 0.04 : 0.02))
            weak.push(
              `${theme}/${state}/${item.id}: contrast ${stats.far.toFixed(2)}, coverage ${(stats.coverage * 100).toFixed(1)}%`,
            );
        }
        if (state === "selected") await page.keyboard.press("Escape");
      }
    }
    expect(weak, "logos that are hard to see against their tile").toEqual([]);
  });
});

test.describe("stack probes: selection state", () => {
  test("selection survives scrolling to Projects and back; filter changes leave a consistent state", async ({
    page,
  }) => {
    await page.goto("/");
    const next = chip(page, "nextjs");
    await next.scrollIntoViewIfNeeded();
    await next.click();
    await page.evaluate(() => document.querySelector("#projects")!.scrollIntoView());
    await page.waitForTimeout(300);
    await expect(page.locator("#projects article[data-skill-match]")).toHaveCount(5);
    await page.evaluate(() => document.querySelector("#stack")!.scrollIntoView());
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#projects article[data-skill-dim]")).toHaveCount(6);

    // Finding: the Projects filter does not touch the highlight (it only hides cards through CSS),
    // so tags stay on hidden cards and the selection stays; changing back restores the same view.
    await page
      .getByRole("group", { name: "Filter projects" })
      .getByRole("button", { name: /^Personal/ })
      .click();
    await expect(next).toHaveAttribute("aria-pressed", "true");
    const visible = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("#projects article[data-project-slug]"))
        .filter((a) => a.checkVisibility())
        .map((a) => ({
          cat: a.dataset.category,
          match: a.getAttribute("data-skill-match") === "true",
          dim: a.getAttribute("data-skill-dim") === "true",
        })),
    );
    expect(visible.length).toBe(5);
    for (const v of visible) {
      expect(v.cat).toBe("personal");
      expect(v.match !== v.dim, "each visible card is exactly one of match or dim").toBe(true);
    }
    await page
      .getByRole("group", { name: "Filter projects" })
      .getByRole("button", { name: /^All/ })
      .click();
    await expect(page.locator("#projects article[data-skill-match]")).toHaveCount(5);
    await expect(page.locator("#projects article[data-skill-dim]")).toHaveCount(6);
    // unmount-free clear still works afterwards
    await next.click();
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);
  });

  test("result chip -> dialog -> close returns focus to that chip; selection is kept; Esc closes only the dialog", async ({
    page,
  }) => {
    test.skip(project() === "mobile", "keyboard path");
    const errors = collectErrors(page);
    await page.goto("/");
    const next = chip(page, "nextjs");
    await next.scrollIntoViewIfNeeded();
    await next.click();
    const slug = projectsBySkill.nextjs![2]!;
    const result = page.locator(`#stack a.stack-result[href="#project-${slug}"]`);
    await result.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("dialog[open]")).toBeVisible();
    // Esc with the dialog open closes only the dialog
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#projects article[data-skill-match]")).toHaveCount(5);
    await expect
      .poll(
        () =>
          page.evaluate((s) => {
            const a = document.activeElement;
            return a instanceof HTMLAnchorElement && a.getAttribute("href") === `#project-${s}`;
          }, slug),
        { timeout: 2500 },
      )
      .toBe(true);
    // a second Esc (no dialog) now clears
    await page.keyboard.press("Escape");
    await expect(next).toHaveAttribute("aria-pressed", "false");
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);
    // the close button path keeps the selection too
    await next.click();
    await page.locator(`#stack a.stack-result[href="#project-${slug}"]`).click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await page.getByRole("button", { name: "Close project details" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(next).toHaveAttribute("aria-pressed", "true");
    expect(errors()).toEqual([]);
  });
});

test.describe("stack probes: keyboard and focus", () => {
  test("every skill button is reachable by Tab in DOM order, operable by Enter and Space, with a visible focus ring", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "keyboard path");
    test.setTimeout(120_000);
    await page.goto("/");
    await chip(page, domOrder[0]!).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab"); // real keyboard modality, lands on the first skill
    const seen: string[] = [];
    for (let i = 0; i < domOrder.length; i++) {
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const cs = getComputedStyle(el);
        return {
          id: el.getAttribute("data-skill"),
          outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1,
          shadow: cs.boxShadow !== "none",
          matches: el.matches(":focus-visible"),
        };
      });
      seen.push(info.id ?? "(not a skill)");
      expect(info.matches, `${info.id} :focus-visible`).toBe(true);
      expect(info.outline || info.shadow, `${info.id} focus indicator`).toBe(true);
      await page.keyboard.press("Tab");
    }
    expect(seen).toEqual(domOrder);
    // Enter and Space on a mid-list and a last-of-layer item
    for (const id of ["postgresql", "mentoring"]) {
      await chip(page, id).focus();
      await page.keyboard.press("Enter");
      await expect(chip(page, id)).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Space");
      await expect(chip(page, id)).toHaveAttribute("aria-pressed", "false");
    }
  });

  test("the sticky results panel never covers a focused skill (focus every item, a skill selected)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto("/");
    await chip(page, "nextjs").scrollIntoViewIfNeeded();
    await chip(page, "nextjs").click();
    await expect(page.locator("#stack .stack-panel")).toHaveAttribute("data-state", "results");
    await chip(page, domOrder[0]!).focus();
    const covered: string[] = [];
    for (const id of domOrder) {
      await chip(page, id).evaluate((el) => (el as HTMLElement).focus());
      // let any smooth scroll settle: scrollY unchanged for 300ms
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            let last = -1;
            let since = performance.now();
            const tick = () => {
              if (window.scrollY !== last) {
                last = window.scrollY;
                since = performance.now();
              }
              if (performance.now() - since >= 300) resolve();
              else requestAnimationFrame(tick);
            };
            tick();
          }),
      );
      const hit = await chip(page, id).evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const top = document.elementFromPoint(cx, cy);
        return { centreVisible: !!top && el.contains(top), onScreen: cy > 0 && cy < innerHeight };
      });
      if (!hit.centreVisible) covered.push(id);
    }
    expect(covered, "focused items whose centre is hidden under the sticky panel").toEqual([]);
  });

  test("layout-shift sum stays <= 0.01 when selecting and clearing skills", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number; __src: string[] };
      w.__cls = 0;
      w.__src = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          const ls = e as unknown as {
            value: number;
            sources?: { node?: Element }[];
          };
          w.__cls += ls.value;
          const n = ls.sources?.[0]?.node;
          w.__src.push(
            `${ls.value.toFixed(4)} ${n ? `${n.tagName}.${(n as HTMLElement).className}` : "?"}`,
          );
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await chip(page, "nextjs").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200); // reveals and lazy images settle
    await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __src: string[] };
      w.__cls = 0;
      w.__src = [];
    });
    for (const id of ["nextjs", "react", "mentoring", "postgresql", "nextjs"]) {
      await chip(page, id).click();
      await page.waitForTimeout(250);
    }
    await page.getByRole("button", { name: "Clear" }).click();
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    const shift = await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __src: string[] };
      return { cls: w.__cls, sources: w.__src };
    });
    expect(shift.cls, shift.sources.join("; ")).toBeLessThanOrEqual(0.01);
  });
});

test.describe("stack probes: motion and viewport", () => {
  test("connector packets run only while in view and never under reduced motion", async ({
    page,
  }) => {
    await page.goto("/");
    const packet = () =>
      page
        .locator(".stack-packet")
        .first()
        .evaluate((el) => getComputedStyle(el).animationName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator(".stack-explorer")).not.toHaveAttribute("data-inview", "");
    expect(await packet()).toBe("none");
    await page.evaluate(() => document.querySelector("#stack .stack-node")!.scrollIntoView());
    await expect(page.locator(".stack-explorer")).toHaveAttribute("data-inview", "");
    if (project() === "reduced-motion") {
      expect(await packet()).toBe("none");
    } else {
      expect(await packet()).toBe("stack-packet");
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.locator(".stack-explorer")).not.toHaveAttribute("data-inview", "");
      expect(await packet()).toBe("none");
    }
  });

  test("no horizontal overflow at 320px (default and with a selection)", async ({ page }) => {
    test.skip(project() !== "desktop", "own viewport");
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/");
    await chip(page, "nextjs").scrollIntoViewIfNeeded();
    const over = () =>
      page.evaluate(() => ({
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        chips: Array.from(document.querySelectorAll("#stack .stack-chip")).filter(
          (c) => c.getBoundingClientRect().right > window.innerWidth + 0.5,
        ).length,
        marquee: document.querySelector(".marquee")!.getBoundingClientRect().right,
      }));
    expect(await over()).toMatchObject({ doc: 0, chips: 0 });
    await chip(page, "nextjs").click();
    await page.waitForTimeout(300);
    expect(await over()).toMatchObject({ doc: 0, chips: 0 });
  });

  test("390px: selected panel does not take more than half the viewport and the Clear button is reachable", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "mobile only");
    await page.goto("/");
    await chip(page, "nextjs").scrollIntoViewIfNeeded();
    await chip(page, "nextjs").click();
    const box = await page.locator("#stack .stack-panel").boundingBox();
    expect(box!.height).toBeLessThanOrEqual(844 * 0.5 + 1);
    await expect(page.getByRole("button", { name: "Clear" })).toBeVisible();
  });

  test("the marquee pauses on keyboard focus inside it (no focusable content: documented)", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "hover path");
    await page.goto("/");
    // the marquee holds no focusable element, so :focus-within can never apply: assert the CSS is wired anyway
    const focusable = await page
      .locator(".marquee")
      .evaluate((el) => el.querySelectorAll("a[href], button, [tabindex]").length);
    expect(focusable).toBe(0);
    const rule = await page.evaluate(() =>
      Array.from(document.styleSheets)
        .flatMap((s) => Array.from(s.cssRules))
        .flatMap((r) => (r instanceof CSSLayerBlockRule ? Array.from(r.cssRules) : [r]))
        .map((r) => r.cssText)
        .filter((t) => t.includes("marquee") && t.includes("paused")),
    );
    expect(rule.join("\n")).toMatch(/:focus-within/);
    expect(rule.join("\n")).toMatch(/:hover/);
  });
});

/* ===== Round 2: harder probes for the panel fixes (focus not obscured, no shift, compact row) ===== */

/** Wait until the window has stopped scrolling (smooth scrolling included). */
const settle = (page: Page, quiet = 120) =>
  page.evaluate(
    (q) =>
      new Promise<void>((resolve) => {
        let last = -1;
        let since = performance.now();
        const tick = () => {
          if (window.scrollY !== last) {
            last = window.scrollY;
            since = performance.now();
          }
          if (performance.now() - since >= q) resolve();
          else requestAnimationFrame(tick);
        };
        tick();
      }),
    quiet,
  );

/** Serialised into the page: where the focused element sits relative to the panel and the header. */
function focusGeom() {
  const el = document.activeElement as HTMLElement;
  const r = el.getBoundingClientRect();
  const panelEl = document.querySelector("#stack .stack-panel") as HTMLElement;
  const p = panelEl.getBoundingClientRect();
  const hEl = document.querySelector(".site-header");
  const hr = hEl ? hEl.getBoundingClientRect() : null;
  const pos = hEl ? getComputedStyle(hEl).position : "";
  const pinned = pos === "fixed" || pos === "sticky";
  const hit = (a: DOMRect, b: DOMRect) =>
    a.left < b.right - 0.5 &&
    a.right > b.left + 0.5 &&
    a.top < b.bottom - 0.5 &&
    a.bottom > b.top + 0.5;
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return {
    id: el.getAttribute("data-skill"),
    panelHit: getComputedStyle(panelEl).display !== "none" && hit(r, p),
    headerHit: !!(pinned && hr && hit(r, hr)),
    inView: r.top >= 0 && r.bottom <= innerHeight,
    centreOk: !!top && el.contains(top),
    chipTop: Math.round(r.top),
    chipBottom: Math.round(r.bottom),
    panelTop: Math.round(p.top),
    panelH: Math.round(p.height),
    headerBottom: pinned && hr ? Math.round(hr.bottom) : 0,
    vh: innerHeight,
  };
}

/** Tab (or Shift+Tab) through every chip with a skill selected; collect every violation. */
async function traverse(page: Page, direction: "forward" | "back") {
  const order = direction === "forward" ? domOrder : [...domOrder].reverse();
  await chip(page, order[0]!).focus();
  const bad: string[] = [];
  let minUsable = Infinity;
  for (let i = 0; i < order.length; i++) {
    if (i > 0) await page.keyboard.press(direction === "forward" ? "Tab" : "Shift+Tab");
    await settle(page);
    const g = await page.evaluate(focusGeom);
    minUsable = Math.min(minUsable, g.panelTop - g.headerBottom);
    const tag = `${direction} #${i} ${order[i]}`;
    if (g.id !== order[i]) bad.push(`${tag}: focus went to ${g.id}`);
    if (g.panelHit)
      bad.push(`${tag}: under panel (chip ${g.chipTop}-${g.chipBottom}, panel top ${g.panelTop})`);
    if (g.headerHit)
      bad.push(`${tag}: under header (chip top ${g.chipTop}, header bottom ${g.headerBottom})`);
    if (!g.inView) bad.push(`${tag}: outside viewport (${g.chipTop}-${g.chipBottom} of ${g.vh})`);
    if (!g.centreOk) bad.push(`${tag}: centre point hit-tests to another element`);
  }
  return { bad, minUsable };
}

async function selectChip(page: Page, id: string) {
  await chip(page, id).scrollIntoViewIfNeeded();
  await chip(page, id).click();
  await expect(chip(page, id)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#stack .stack-panel")).toHaveAttribute("data-state", /results|none/);
}

test.describe("round 2: focus is never obscured by the sticky panel or header", () => {
  const starts = [
    ["a middle-layer skill (nextjs)", "nextjs"],
    ["a first-layer skill", domOrder[0]!],
    ["a last-layer skill", domOrder[domOrder.length - 1]!],
  ] as const;
  for (const [label, id] of starts) {
    for (const direction of ["forward", "back"] as const) {
      test(`Tab ${direction} through all 78 chips with ${label} selected`, async ({ page }) => {
        test.skip(project() === "reduced-motion", "desktop and mobile");
        test.setTimeout(240_000);
        await page.goto("/");
        await selectChip(page, id);
        const { bad } = await traverse(page, direction);
        expect(bad.slice(0, 8)).toEqual([]);
      });
    }
  }

  test("a freshly selected chip is clear of the panel and the header (chip placed at the viewport bottom, the top, and the middle)", async ({
    page,
  }) => {
    test.skip(project() === "reduced-motion", "desktop and mobile");
    test.setTimeout(180_000);
    await page.goto("/");
    await page.waitForTimeout(600);
    const bad: string[] = [];
    for (const id of [
      domOrder[0]!,
      "nextjs",
      "postgresql",
      "mentoring",
      domOrder[domOrder.length - 1]!,
    ]) {
      for (const where of ["bottom", "top", "middle"] as const) {
        await page.keyboard.press("Escape");
        await chip(page, id).evaluate((el, w) => {
          const r = el.getBoundingClientRect();
          const target =
            w === "bottom" ? innerHeight - r.height - 4 : w === "top" ? 90 : innerHeight / 2;
          window.scrollTo({ top: scrollY + r.top - target, behavior: "instant" });
        }, where);
        await settle(page);
        await chip(page, id).click();
        await expect(chip(page, id)).toHaveAttribute("aria-pressed", "true");
        await settle(page, 250);
        await chip(page, id).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
        const g = await page.evaluate(focusGeom);
        const tag = `${id}@${where}`;
        if (g.panelHit)
          bad.push(`${tag}: under panel (${g.chipTop}-${g.chipBottom} vs ${g.panelTop})`);
        if (g.headerHit) bad.push(`${tag}: under header (${g.chipTop} vs ${g.headerBottom})`);
        if (!g.inView) bad.push(`${tag}: outside viewport (${g.chipTop}-${g.chipBottom}/${g.vh})`);
        if (!g.centreOk) bad.push(`${tag}: centre hit-tests elsewhere`);
      }
    }
    expect(bad).toEqual([]);
  });

  for (const vp of [
    { w: 320, h: 568 },
    { w: 844, h: 390 },
  ]) {
    test(`${vp.w}x${vp.h}: panel (<= 45svh) never covers the focused chip and leaves usable space (Tab forward and back)`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "own viewport");
      test.setTimeout(240_000);
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.goto("/");
      await selectChip(page, "nextjs");
      const panelH = await page
        .locator("#stack .stack-panel")
        .evaluate((el) => el.getBoundingClientRect().height);
      expect(panelH).toBeLessThanOrEqual(vp.h * 0.45 + 1);
      const fwd = await traverse(page, "forward");
      const back = await traverse(page, "back");
      expect([...fwd.bad, ...back.bad].slice(0, 8)).toEqual([]);
      const usable = Math.min(fwd.minUsable, back.minUsable);
      test
        .info()
        .annotations.push({ type: "usable-px", description: `${usable} (panel ${panelH})` });
      expect(usable, "px between header and panel").toBeGreaterThanOrEqual(120);
    });
  }
});

test.describe("round 2: no layout shift across select, switch, clear", () => {
  test("select -> switch -> clear: layout-shift sum <= 0.01", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number; __src: string[] };
      w.__cls = 0;
      w.__src = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          const ls = e as unknown as { value: number; sources?: { node?: Element }[] };
          w.__cls += ls.value;
          const n = ls.sources?.[0]?.node;
          w.__src.push(
            `${ls.value.toFixed(4)} ${n ? `${n.tagName}.${(n as HTMLElement).className}` : "?"}`,
          );
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await chip(page, "nextjs").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __src: string[] };
      w.__cls = 0;
      w.__src = [];
    });
    await chip(page, "nextjs").click(); // select
    await page.waitForTimeout(300);
    await chip(page, "typescript").click(); // switch (6 chips)
    await page.waitForTimeout(300);
    await chip(page, "mentoring").click(); // switch to the empty result
    await page.waitForTimeout(300);
    await chip(page, "react").click(); // switch back to results
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Clear" }).click(); // clear
    await page.waitForTimeout(400);
    const shift = await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __src: string[] };
      return { cls: w.__cls, sources: w.__src };
    });
    test.info().annotations.push({ type: "cls", description: shift.cls.toFixed(4) });
    expect(shift.cls, shift.sources.join("; ")).toBeLessThanOrEqual(0.01);
  });
});

test.describe("round 2: compact panel (below 1024px)", () => {
  const mostUsed = Object.entries(projectsBySkill).reduce((a, b) =>
    b[1].length > a[1].length ? b : a,
  );
  test("the skill with the most projects is TypeScript with 6", () => {
    expect(mostUsed[0]).toBe("typescript");
    expect(mostUsed[1]).toHaveLength(6);
  });

  for (const vp of [
    { w: 320, h: 568 },
    { w: 390, h: 844 },
    { w: 768, h: 1024 },
    { w: 1023, h: 768 },
  ]) {
    test(`${vp.w}px: every TypeScript link is keyboard reachable and fully visible in the row; wheel/touch scroll; last chip not clipped; no horizontal overflow`, async ({
      page,
    }) => {
      test.skip(project() === "mobile" && vp.w !== 390, "mobile project has its own viewport");
      test.skip(project() === "reduced-motion" && vp.w !== 390, "once");
      test.setTimeout(120_000);
      if (project() !== "mobile") await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.goto("/");
      await selectChip(page, "typescript");
      await page.waitForTimeout(700); // staggered result animation
      const n = mostUsed[1].length;
      const links = page.locator("#stack .stack-panel-scroll a");
      await expect(links).toHaveCount(n + 1);

      const row = () =>
        page.evaluate(() => {
          const r = document.querySelector("#stack .stack-panel-scroll") as HTMLElement;
          const panel = document.querySelector("#stack .stack-panel") as HTMLElement;
          const box = r.getBoundingClientRect();
          const pb = panel.getBoundingClientRect();
          const anchors = Array.from(r.querySelectorAll("a"));
          const last = anchors[anchors.length - 1]!.getBoundingClientRect();
          return {
            left: box.left,
            right: box.right,
            scrollLeft: r.scrollLeft,
            max: r.scrollWidth - r.clientWidth,
            scrollable: r.scrollWidth > r.clientWidth,
            lastRight: last.right,
            panelH: pb.height,
            panelScrollH: panel.scrollHeight - panel.clientHeight,
            docOverflow:
              document.documentElement.scrollWidth - document.documentElement.clientWidth,
            bodyOverflow: document.body.scrollWidth - document.documentElement.clientWidth,
          };
        });
      const start = await row();
      expect(start.panelH).toBeLessThanOrEqual(112);
      expect(start.panelScrollH, "panel content taller than its box").toBeLessThanOrEqual(1);
      expect(start.docOverflow).toBe(0);
      expect(start.bodyOverflow).toBeLessThanOrEqual(0);

      const visibleInRow = () =>
        page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          const rowEl = el.closest(".stack-panel-scroll") as HTMLElement | null;
          if (!rowEl) return { ok: false, why: "focus left the row" };
          const rb = rowEl.getBoundingClientRect();
          const pb = (rowEl.closest(".stack-panel") as HTMLElement).getBoundingClientRect();
          const b = el.getBoundingClientRect();
          const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          // 11px = the 0.75rem edge fade, minus 1px rounding
          const ok =
            b.left >= rb.left + 11 &&
            b.right <= rb.right - 11 &&
            b.top >= pb.top &&
            b.bottom <= pb.bottom &&
            !!top &&
            el.contains(top);
          return {
            ok,
            why: `${(el.textContent ?? "").slice(0, 24)} left ${Math.round(b.left - rb.left)} right ${Math.round(rb.right - b.right)} top ${Math.round(b.top - pb.top)} bottom ${Math.round(pb.bottom - b.bottom)} hit ${!!top && el.contains(top)}`,
          };
        });
      const walk = async (key: "Tab" | "Shift+Tab") => {
        for (let i = 0; i < n; i++) {
          await page.keyboard.press(key);
          await expect.soft
            .poll(async () => (await visibleInRow()).why + "|" + (await visibleInRow()).ok, {
              message: `${key} step ${i}`,
              timeout: 3000,
            })
            .toMatch(/\|true$/);
        }
      };
      await links.first().focus();
      await expect.poll(async () => (await visibleInRow()).ok).toBe(true);
      await walk("Tab");
      expect(await page.evaluate(() => document.activeElement!.textContent)).toContain(
        "View in Projects",
      );
      await walk("Shift+Tab");
      expect(await page.evaluate(() => document.activeElement!.getAttribute("href"))).toBe(
        `#project-${mostUsed[1][0]}`,
      );
      await links.first().focus();
      await expect.poll(async () => (await visibleInRow()).ok).toBe(true);

      // wheel and touch scroll the row
      const after = await row();
      if (after.scrollable) {
        await page.evaluate(() => {
          (document.querySelector("#stack .stack-panel-scroll") as HTMLElement).scrollLeft = 0;
        });
        const c = await links.first().boundingBox();
        await page.mouse.move(c!.x + c!.width / 2, c!.y + c!.height / 2);
        await page.mouse.wheel(220, 0);
        await expect
          .poll(async () => (await row()).scrollLeft, { message: "wheel" })
          .toBeGreaterThan(40);
        if (project() === "mobile") {
          await page.evaluate(() => {
            (document.querySelector("#stack .stack-panel-scroll") as HTMLElement).scrollLeft = 0;
          });
          const cdp = await page.context().newCDPSession(page);
          const b = (await page.locator("#stack .stack-panel-scroll").boundingBox())!;
          await cdp.send("Input.synthesizeScrollGesture", {
            x: b.x + b.width * 0.8,
            y: b.y + b.height / 2,
            xDistance: -180,
            yDistance: 0,
            gestureSourceType: "touch",
            speed: 900,
          });
          await expect
            .poll(async () => (await row()).scrollLeft, { message: "touch" })
            .toBeGreaterThan(40);
        }
        // scrolled to the end: the last chip is whole and clear of the fade (let snapping settle first)
        await page.waitForTimeout(900);
        await page.evaluate(() => {
          const r = document.querySelector("#stack .stack-panel-scroll") as HTMLElement;
          r.scrollLeft = r.scrollWidth;
        });
        await expect
          .poll(async () => (await row()).scrollLeft)
          .toBeGreaterThanOrEqual((await row()).max - 1);
        await page.waitForTimeout(900);
        const end = await row();
        expect(end.lastRight, "last chip right edge vs row right").toBeLessThanOrEqual(
          end.right - 11,
        );
        expect(end.lastRight, "last chip clipped on the left").toBeGreaterThan(end.left);
        expect(end.docOverflow).toBe(0);
      }
      expect((await row()).docOverflow).toBe(0);
    });
  }
});

test.describe("round 2: panel at 1024-1280px", () => {
  for (const vp of [
    { w: 1024, h: 768 },
    { w: 1100, h: 800 },
    { w: 1279, h: 800 },
    { w: 1280, h: 800 },
  ]) {
    test(`${vp.w}px: six TypeScript result chips fit inside the panel (content height <= panel height, none clipped)`, async ({
      page,
    }) => {
      test.skip(project() !== "desktop", "own viewport");
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.goto("/");
      await selectChip(page, "typescript");
      await page.waitForTimeout(700);
      const m = await page.evaluate(() => {
        const panel = document.querySelector("#stack .stack-panel") as HTMLElement;
        const pb = panel.getBoundingClientRect();
        const chips = Array.from(panel.querySelectorAll("a.stack-result")).map((a) => {
          const b = a.getBoundingClientRect();
          return {
            top: b.top - pb.top,
            bottom: pb.bottom - b.bottom,
            right: pb.right - b.right,
            left: b.left - pb.left,
          };
        });
        const links = Array.from(panel.querySelectorAll("a.stack-panel-link")).map((a) => {
          const b = a.getBoundingClientRect();
          return { bottom: pb.bottom - b.bottom, right: pb.right - b.right };
        });
        return {
          h: pb.height,
          overflow: panel.scrollHeight - panel.clientHeight,
          chips,
          links,
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(m.chips).toHaveLength(6);
      expect(
        m.overflow,
        `panel content overflows by ${m.overflow}px (panel ${m.h}px)`,
      ).toBeLessThanOrEqual(1);
      for (const c of [...m.chips, ...m.links]) {
        expect(c.bottom).toBeGreaterThanOrEqual(0);
        expect(c.right).toBeGreaterThanOrEqual(0);
      }
      for (const c of m.chips) expect(c.top).toBeGreaterThanOrEqual(0);
      expect(m.docOverflow).toBe(0);
    });
  }
});

test.describe("round 2: no JavaScript, live region, mobile menu Esc, axe", () => {
  for (const vp of [
    { w: 1280, h: 800 },
    { w: 390, h: 844 },
  ]) {
    test(`no JS at ${vp.w}px: panel hidden, all 78 skill names present and readable`, async ({
      browser,
      baseURL,
    }) => {
      test.skip(project() !== "desktop", "own context");
      const ctx = await browser.newContext({
        javaScriptEnabled: false,
        baseURL,
        viewport: { width: vp.w, height: vp.h },
      });
      const page = await ctx.newPage();
      await skipBoot(page);
      await page.goto("/");
      await expect(page.locator("#stack .stack-panel")).toBeHidden();
      await expect(page.locator("#stack [role=status]")).toBeHidden();
      await expect(page.locator("#stack .stack-clear")).toHaveCount(0);
      const names = page.locator("#stack .stack-chip-name");
      await expect(names).toHaveCount(78);
      const all = await names.evaluateAll((els) =>
        els.map((el) => {
          const text = el.firstChild!.textContent ?? "";
          const b = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          let opacity = 1;
          for (let n: Element | null = el; n; n = n.parentElement)
            opacity *= parseFloat(getComputedStyle(n).opacity);
          const chipEl = el.closest(".stack-chip") as HTMLElement;
          const cb = chipEl.getBoundingClientRect();
          return {
            text,
            w: b.width,
            h: b.height,
            visible: cs.visibility === "visible" && cs.display !== "none",
            opacity,
            fontPx: parseFloat(cs.fontSize),
            transparentText: cs.color === "rgba(0, 0, 0, 0)" || cs.color === "transparent",
            clippedX:
              el.scrollWidth - (el as HTMLElement).clientWidth > 1 && cs.overflow !== "visible",
            chipInViewportX: cb.left >= -0.5 && cb.right <= innerWidth + 0.5,
          };
        }),
      );
      const expected = domOrder.map((id) => items.find((i) => i.id === id)!.name);
      expect(all.map((a) => a.text)).toEqual(expected);
      for (const a of all) {
        expect(a.visible, a.text).toBe(true);
        expect(a.w * a.h, `${a.text} has a box`).toBeGreaterThan(0);
        expect(a.opacity, `${a.text} opacity`).toBeGreaterThan(0.95);
        expect(a.fontPx, `${a.text} font size`).toBeGreaterThanOrEqual(11);
        expect(a.transparentText, `${a.text} transparent`).toBe(false);
        expect(a.clippedX, `${a.text} clipped`).toBe(false);
        expect(a.chipInViewportX, `${a.text} off-screen horizontally`).toBe(true);
      }
      await ctx.close();
    });
  }

  test("exactly one live region in the section; its text is the summary sentence and changes with the selection", async ({
    page,
  }) => {
    await page.goto("/");
    const live = page.locator("#stack [role=status], #stack [aria-live], #stack output");
    await expect(live).toHaveCount(1);
    await expect(live).toHaveText("Select a skill to see where it ships.");
    expect(
      await page.evaluate(() => document.querySelector("#stack")!.closest("[aria-live]") !== null),
    ).toBe(false);
    const seen = [await live.innerText()];
    for (const [id, text] of [
      ["typescript", "TypeScript is used in 6 projects"],
      ["nextjs", "Next.js is used in 5 projects"],
      ["mentoring", "Mentoring Not used in a listed project."],
    ] as const) {
      await chip(page, id).scrollIntoViewIfNeeded();
      await chip(page, id).click();
      await expect(live).toHaveCount(1);
      await expect(live).toHaveText(text);
      await expect(live.locator("a, button")).toHaveCount(0);
      seen.push(await live.innerText());
    }
    expect(new Set(seen).size, "text changes on every selection").toBe(seen.length);
    await page.keyboard.press("Escape");
    await expect(live).toHaveText("Select a skill to see where it ships.");
  });

  test("Esc with the mobile menu open closes only the menu and keeps the selection; a second Esc clears it (either open order)", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "the menu exists below md");
    await page.goto("/");
    const next = chip(page, "nextjs");
    const menu = page.getByRole("button", { name: "Menu" });
    const sheet = page.locator("#section-sheet");
    // order 1: select, then open the menu
    await selectChip(page, "nextjs");
    await menu.click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#projects article[data-skill-match]")).toHaveCount(5);
    await page.keyboard.press("Escape");
    await expect(next).toHaveAttribute("aria-pressed", "false");
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);
    // order 2: open the menu, then select (scripted click, the menu covers the page)
    await menu.click();
    await expect(sheet).toBeVisible();
    await page.evaluate(() =>
      (document.querySelector('button[data-skill="react"]') as HTMLElement).click(),
    );
    await expect(chip(page, "react")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(chip(page, "react")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(chip(page, "react")).toHaveAttribute("aria-pressed", "false");
  });

  for (const theme of ["dark", "light"] as const) {
    test(`axe: no serious or critical violations with the compact panel open (${theme})`, async ({
      page,
    }) => {
      test.skip(project() === "reduced-motion", "layout identical to desktop");
      const { default: AxeBuilder } = await import("@axe-core/playwright");
      if (project() !== "mobile") await page.setViewportSize({ width: 768, height: 1024 });
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await selectChip(page, "typescript");
      await page.waitForTimeout(800);
      await expect(page.locator("#stack .stack-panel")).toHaveAttribute("data-state", "results");
      const panelH = await page
        .locator("#stack .stack-panel")
        .evaluate((el) => el.getBoundingClientRect().height);
      expect(panelH).toBeLessThanOrEqual(112);
      const res = await new AxeBuilder({ page }).include("#stack").analyze();
      const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(
        bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
    });
  }
});

/* ===== Round 3: focus ring vs the edge fades at arbitrary scroll offsets; very short wide viewport ===== */

test.describe("round 3: compact row focus ring is never under an edge fade", () => {
  for (const key of ["Tab", "Shift+Tab"] as const) {
    test(`after a wheel scroll to a middle offset, ${key} lands on a link whose focus ring is clear of every active fade`, async ({
      page,
    }) => {
      test.skip(project() === "reduced-motion", "layout identical to desktop");
      test.setTimeout(120_000);
      if (project() !== "mobile") await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      await selectChip(page, "typescript");
      await page.waitForTimeout(700);
      const row = page.locator("#stack .stack-panel-scroll");
      const links = page.locator("#stack .stack-panel-scroll a");
      const count = await links.count();
      expect(count).toBe(7);
      const max = await row.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(max).toBeGreaterThan(60);

      /** Focus ring box (box expanded by outline width + offset) versus the row and its active fades. */
      const ring = () =>
        page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          const rowEl = el.closest(".stack-panel-scroll") as HTMLElement | null;
          if (!rowEl) return { ok: false, why: "focus left the row" };
          const cs = getComputedStyle(el);
          const grow =
            cs.outlineStyle !== "none"
              ? parseFloat(cs.outlineWidth) + Math.max(0, parseFloat(cs.outlineOffset))
              : 0;
          const b = el.getBoundingClientRect();
          const rb = rowEl.getBoundingClientRect();
          const fs = rowEl.hasAttribute("data-fade-start") ? 12 : 0;
          const fe = rowEl.hasAttribute("data-fade-end") ? 12 : 0;
          const left = b.left - grow - (rb.left + fs);
          const right = rb.right - fe - (b.right + grow);
          return {
            ok:
              cs.outlineStyle !== "none" &&
              el.matches(":focus-visible") &&
              left >= -1 &&
              right >= -1,
            why: `${(el.textContent ?? "").slice(0, 20)} outline ${cs.outlineStyle} grow ${grow} ringLeftClear ${Math.round(left)} ringRightClear ${Math.round(right)} fades ${fs}/${fe} scrollLeft ${Math.round(rowEl.scrollLeft)}`,
          };
        });

      const c = (await links.first().boundingBox())!;
      await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
      const forward = key === "Tab";
      for (const offset of [37, 83, Math.round(max / 2), max - 29]) {
        for (
          let i = forward ? 0 : count - 1;
          forward ? i < count - 1 : i > 0;
          i += forward ? 1 : -1
        ) {
          // establish keyboard modality, park focus on the neighbour without scrolling, then scroll by wheel
          await links.nth(i).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
          await row.evaluate((el) => (el.scrollLeft = 0));
          await page.mouse.wheel(offset, 0);
          await expect
            .poll(() => row.evaluate((el) => Math.round(el.scrollLeft)), { message: "wheel" })
            .toBeGreaterThan(offset - 4);
          await page.waitForTimeout(80);
          await page.keyboard.press(key);
          await expect
            .poll(
              async () => {
                const r = await ring();
                return `${r.ok}|${r.why}`;
              },
              { message: `${key} from link ${i} at offset ${offset}`, timeout: 3000 },
            )
            .toMatch(/^true\|/);
        }
      }
    });
  }
});

test.describe("round 3: very short wide viewport", () => {
  test("1280x200 with a skill selected: panel is static, shows all its content, page does not overflow sideways", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "viewport is set by the test");
    await page.setViewportSize({ width: 1280, height: 200 });
    await page.goto("/");
    await selectChip(page, "typescript");
    await page.waitForTimeout(700);
    const info = await page.locator("#stack .stack-panel").evaluate((el) => {
      const kids = Array.from(el.querySelectorAll<HTMLElement>("a, button, .stack-panel-line"));
      const pb = el.getBoundingClientRect();
      return {
        position: getComputedStyle(el).position,
        clipped: el.scrollHeight - el.clientHeight,
        h: pb.height,
        links: el.querySelectorAll("a.stack-result").length,
        outside: kids.filter((k) => {
          const b = k.getBoundingClientRect();
          return b.bottom > pb.bottom + 1 || b.right > pb.right + 1 || b.left < pb.left - 1;
        }).length,
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(info.position).toBe("static");
    expect(info.clipped).toBeLessThanOrEqual(1);
    expect(info.h).toBeGreaterThan(0);
    expect(info.links).toBe(6);
    expect(info.outside).toBe(0);
    expect(info.docOverflow).toBe(0);
    // a still-visible Clear button: the selection can be undone
    await page.locator("#stack .stack-clear").scrollIntoViewIfNeeded();
    await expect(page.locator("#stack .stack-clear")).toBeVisible();
  });
});
