import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { marqueeWords } from "../src/content/marquee";
import { projects, projectsBySkill } from "../src/content/projects";
import { getStackItems } from "../src/lib/stack";
import { collectErrors, skipBoot } from "./helpers";

const project = () => test.info().project.name;
const chip = (page: Page, id: string) => page.locator(`button[data-skill="${id}"]`);
const marked = (page: Page, attr: "match" | "dim") =>
  page.locator(`#projects article[data-skill-${attr}="true"]`);
const items = getStackItems();
const plural = (n: number) => `${n} ${n === 1 ? "project" : "projects"}`;

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

test.describe("stack: server-rendered structure", () => {
  test("SSR HTML has 6 layers in order and all 78 items as buttons (JS disabled)", async ({
    browser,
    baseURL,
  }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await ctx.newPage();
    await skipBoot(page);
    await page.goto("/");
    await expect(page.locator("#stack h3")).toHaveText([
      "Interface",
      "Application & API",
      "Data",
      "Platform & delivery",
      "Quality (cross-cutting)",
      "Foundations",
    ]);
    const buttons = page.locator("#stack button.stack-chip");
    await expect(buttons).toHaveCount(78);
    for (const b of await buttons.all()) await expect(b).toHaveAttribute("aria-pressed", "false");
    // every item's text name is present without JS
    const text = await page.locator("#stack ul.stack-items").allInnerTexts();
    for (const item of items) expect(text.join("\n"), item.id).toContain(item.name);
    // marquee words readable once for AT without JS
    await expect(page.locator(".marquee-list:not([aria-hidden]) li")).toHaveText([...marqueeWords]);
    await ctx.close();
  });

  test("45 distinct logos with dimensions and empty alt; 32 icon items render an svg", async ({
    page,
  }) => {
    await page.goto("/");
    const imgs = page.locator("#stack .stack-tile img");
    const info = await imgs.evaluateAll((els) =>
      (els as HTMLImageElement[]).map((el) => ({
        src: el.getAttribute("src"),
        w: el.getAttribute("width"),
        h: el.getAttribute("height"),
        alt: el.getAttribute("alt"),
        lazy: el.loading,
      })),
    );
    expect(info.length).toBeGreaterThanOrEqual(45);
    expect(new Set(info.map((i) => i.src)).size).toBe(45);
    for (const i of info) {
      expect(i.w).toBe("18");
      expect(i.h).toBe("18");
      expect(i.alt).toBe("");
      expect(i.lazy).toBe("lazy");
    }
    expect(await page.locator('#stack .stack-tile[data-kind="icon"] svg').count()).toBe(32);
    expect(await page.locator('#stack .stack-tile[data-kind="logo"]').count()).toBe(
      items.filter((i) => i.logo).length,
    );
    // all logos load (lazy images need to come near the viewport)
    await page.evaluate(async () => {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>("#stack .stack-node"))) {
        el.scrollIntoView();
        await new Promise((r) => setTimeout(r, 150));
      }
    });
    await expect
      .poll(
        () =>
          imgs.evaluateAll(
            (els) =>
              (els as HTMLImageElement[]).filter((e) => e.complete && e.naturalWidth === 0).length,
          ),
        { timeout: 10_000 },
      )
      .toBe(0);
    await expect
      .poll(
        () =>
          imgs.evaluateAll(
            (els) => (els as HTMLImageElement[]).filter((e) => e.naturalWidth > 0).length,
          ),
        { timeout: 10_000 },
      )
      .toBeGreaterThanOrEqual(45);
  });

  test("accessible names carry the count and badges match projectsBySkill", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "React.js, used in 4 projects" }),
    ).toHaveAttribute("aria-pressed", "false");
    for (const item of items) {
      const n = (projectsBySkill[item.id] ?? []).length;
      const el = chip(page, item.id);
      if (n > 0) {
        await expect(
          page.getByRole("button", { name: `${item.name}, used in ${plural(n)}`, exact: true }),
          item.id,
        ).toHaveAttribute("data-skill", item.id);
        await expect(el.locator(".stack-chip-count"), item.id).toHaveText(`×${n}`);
      } else {
        await expect(
          page.getByRole("button", { name: item.name, exact: true }),
          item.id,
        ).toHaveAttribute("data-skill", item.id);
        await expect(el.locator(".stack-chip-count"), item.id).toHaveCount(0);
      }
    }
    await expect(page.locator("#stack .stack-count")).toHaveText([
      "21 skills",
      "11 skills",
      "7 skills",
      "15 skills",
      "4 skills",
      "20 skills",
    ]);
  });
});

test.describe("stack: skill explorer", () => {
  test("Next.js: pressed, results panel, 5 matching cards and 6 dimmed; toggle, Clear and Esc clear", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    // identity of the card nodes: the highlight must not re-render the Projects section
    await page.evaluate(() => {
      document
        .querySelectorAll("#projects article[data-project-slug]")
        .forEach((el, i) => ((el as unknown as { __id: number }).__id = i + 1));
    });
    const next = chip(page, "nextjs");
    await next.scrollIntoViewIfNeeded();
    await next.click();
    await expect(next).toHaveAttribute("aria-pressed", "true");
    const panel = page.locator("#stack .stack-panel");
    await expect(panel).toContainText("Next.js is used in 5 projects");
    await expect(panel.locator("a.stack-result")).toHaveCount(5);
    await expect(panel.locator("a.stack-result")).toHaveText(
      projectsBySkill.nextjs!.map(
        (slug) => new RegExp(`^${projects.find((p) => p.slug === slug)!.name}`),
      ),
    );
    await expect(marked(page, "match")).toHaveCount(5);
    await expect(marked(page, "dim")).toHaveCount(6);
    for (const slug of projectsBySkill.nextjs!)
      await expect(page.locator(`#project-${slug}-card`)).toHaveAttribute(
        "data-skill-match",
        "true",
      );
    // only one pressed chip at a time
    await expect(page.locator("#stack button[aria-pressed=true]")).toHaveCount(1);
    await chip(page, "react").click();
    await expect(next).toHaveAttribute("aria-pressed", "false");
    await expect(marked(page, "match")).toHaveCount(4);
    await expect(marked(page, "dim")).toHaveCount(7);

    // toggle off
    await chip(page, "react").click();
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);
    await expect(panel).toContainText("Select a skill to see where it ships.");

    // Clear button
    await next.click();
    await expect(marked(page, "match")).toHaveCount(5);
    await panel.getByRole("button", { name: "Clear" }).click();
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);
    await expect(next).toHaveAttribute("aria-pressed", "false");

    // Esc with focus on the chip
    await next.click();
    await expect(marked(page, "match")).toHaveCount(5);
    await page.keyboard.press("Escape");
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);
    await expect(next).toHaveAttribute("aria-pressed", "false");

    // Esc with focus elsewhere on the page
    await next.click();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Escape");
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);

    // the cards were never replaced
    const ids = await page.evaluate(() =>
      Array.from(document.querySelectorAll("#projects article[data-project-slug]")).map(
        (el) => (el as unknown as { __id?: number }).__id,
      ),
    );
    expect(ids).toEqual(Array.from({ length: 11 }, (_, i) => i + 1));
    expect(errors()).toEqual([]);
  });

  test("keyboard: Enter and Space toggle a skill", async ({ page }) => {
    test.skip(project() === "mobile", "keyboard path");
    await page.goto("/");
    const next = chip(page, "nextjs");
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect(next).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(marked(page, "match")).toHaveCount(5);
  });

  test("a skill with no project (Mentoring) says so and dims nothing", async ({ page }) => {
    await page.goto("/");
    const mentoring = chip(page, "mentoring");
    await mentoring.scrollIntoViewIfNeeded();
    await mentoring.click();
    await expect(page.locator("#stack .stack-panel")).toContainText("Mentoring");
    await expect(page.locator("#stack .stack-panel")).toContainText(
      "Not used in a listed project.",
    );
    await expect(page.locator("#stack a.stack-result")).toHaveCount(0);
    await expect(
      page.locator("#projects [data-skill-match], #projects [data-skill-dim]"),
    ).toHaveCount(0);
  });

  test("C offers a link on to competitive programming", async ({ page }) => {
    await page.goto("/");
    await chip(page, "c").click();
    await expect(page.locator("#stack a.stack-panel-link")).toHaveAttribute(
      "href",
      "#competitive-programming",
    );
  });

  test("a result chip opens that project's dialog; Esc closes it and keeps the selection", async ({
    page,
  }) => {
    await page.goto("/");
    const next = chip(page, "nextjs");
    await next.scrollIntoViewIfNeeded();
    await next.click();
    const slug = projectsBySkill.nextjs![1]!;
    await page.locator(`#stack a.stack-result[href="#project-${slug}"]`).click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    expect(new URL(page.url()).hash).toBe(`#project-${slug}`);
    await expect(page.locator("dialog[open] h3")).toHaveText(
      projects.find((p) => p.slug === slug)!.name,
    );
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await expect(marked(page, "match")).toHaveCount(5);
  });

  test("the results panel reserves its height (no shift when it fills)", async ({ page }) => {
    await page.goto("/");
    const next = chip(page, "nextjs");
    await next.scrollIntoViewIfNeeded();
    const panel = page.locator("#stack .stack-panel");
    const before = await page.evaluate(
      () => document.querySelector("#stack .stack-panel")!.getBoundingClientRect().height,
    );
    expect(before).toBeGreaterThanOrEqual(96);
    const nodeTop = () =>
      page.evaluate(
        () =>
          document.querySelector("#stack .stack-node")!.getBoundingClientRect().top +
          window.scrollY,
      );
    await page.waitForTimeout(700); // reveals and lazy images settle
    const top = await nodeTop();
    await next.click();
    await expect(panel).toHaveAttribute("data-state", "results");
    expect(Math.abs((await nodeTop()) - top)).toBeLessThanOrEqual(1);
  });

  test("dimmed cards keep text at >= 4.5:1 (only the screenshot and chrome recede)", async ({
    page,
  }) => {
    for (const theme of ["dark", "light"] as const) {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await chip(page, "nextjs").scrollIntoViewIfNeeded();
      await chip(page, "nextjs").click();
      await marked(page, "dim").first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(900); // reveal + dim transitions
      const result = await page.evaluate(() => {
        const lum = (rgb: string) => {
          const m = rgb.match(/[\d.]+/g)!.map(Number);
          const c = m.slice(0, 3).map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
        };
        const ratio = (a: string, b: string) => {
          const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
          return (x! + 0.05) / (y! + 0.05);
        };
        const card = document.querySelector<HTMLElement>("#projects article[data-skill-dim]")!;
        const bg = getComputedStyle(card).backgroundColor;
        const effectiveOpacity = (el: Element) => {
          let o = 1;
          for (let n: Element | null = el; n && n !== document.body; n = n.parentElement)
            o *= Number(getComputedStyle(n).opacity);
          return o;
        };
        return ["h3", ".project-desc", ".tag"].map((sel) => {
          const el = card.querySelector<HTMLElement>(sel)!;
          return {
            sel,
            opacity: effectiveOpacity(el),
            ratio: ratio(getComputedStyle(el).color, bg),
          };
        });
      });
      for (const r of result) {
        expect(r.opacity, `${theme} ${r.sel} opacity`).toBe(1);
        expect(r.ratio, `${theme} ${r.sel}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

test.describe("stack: marquee", () => {
  test("14 words once for AT; the duplicate is aria-hidden and inert", async ({ page }) => {
    await page.goto("/");
    const lists = page.locator(".marquee-list");
    await expect(lists).toHaveCount(2);
    await expect(page.locator(".marquee-list:not([aria-hidden]) li")).toHaveText([...marqueeWords]);
    const dup = page.locator(".marquee-list[aria-hidden='true']");
    await expect(dup).toHaveAttribute("inert", "");
    await expect(dup.locator("li")).toHaveCount(14);
    await expect(
      page.getByRole("list", { name: "What I build for" }).getByRole("listitem"),
    ).toHaveCount(14);
  });

  test("animates, pauses on hover; reduced motion has no animation and no duplicate", async ({
    page,
  }) => {
    await page.goto("/");
    const track = page.locator(".marquee-track");
    await page.evaluate(() => document.querySelector(".marquee")!.scrollIntoView());
    const state = () =>
      track.evaluate((el) => {
        const s = getComputedStyle(el);
        return { name: s.animationName, play: s.animationPlayState, duration: s.animationDuration };
      });
    if (project() === "reduced-motion") {
      expect((await state()).name).toBe("none");
      await expect(page.locator(".marquee-dup")).toBeHidden();
      const widths = await page
        .locator(".marquee-list")
        .first()
        .evaluate((el) => ({
          wrap: getComputedStyle(el).flexWrap,
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
      expect(widths).toEqual({ wrap: "wrap", over: 0 });
      return;
    }
    expect((await state()).name).toBe("marquee");
    expect((await state()).play).toBe("running");
    if (project() === "desktop") {
      await page.locator(".marquee").hover();
      await expect.poll(async () => (await state()).play).toBe("paused");
      await page.mouse.move(0, 0);
      await expect.poll(async () => (await state()).play).toBe("running");
    }
    // it only transforms: the track moves left over time
    const x1 = await track.evaluate((el) => el.getBoundingClientRect().left);
    await page.waitForTimeout(400);
    const x2 = await track.evaluate((el) => el.getBoundingClientRect().left);
    expect(x2).toBeLessThan(x1);
  });
});

test.describe("stack: layout", () => {
  test("no horizontal overflow, items wrap, targets >= 24px", async ({ page }) => {
    await page.goto("/");
    await chip(page, "nextjs").scrollIntoViewIfNeeded();
    await chip(page, "nextjs").click();
    const r = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll<HTMLElement>("#stack .stack-chip"));
      const small = chips.filter((c) => c.getBoundingClientRect().height < 24).length;
      const tops = new Set(
        Array.from(document.querySelectorAll<HTMLElement>("[data-layer=client] .stack-chip")).map(
          (c) => Math.round(c.getBoundingClientRect().top),
        ),
      );
      const links = Array.from(
        document.querySelectorAll<HTMLElement>("#stack a.stack-result, #stack .stack-clear"),
      );
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        small,
        rows: tops.size,
        smallLinks: links.filter((l) => l.getBoundingClientRect().height < 24).length,
        clipped: Array.from(document.querySelectorAll<HTMLElement>("#stack .stack-chip")).filter(
          (c) => c.getBoundingClientRect().right > window.innerWidth,
        ).length,
      };
    });
    expect(r.overflow).toBeLessThanOrEqual(0);
    expect(r.small).toBe(0);
    expect(r.smallLinks).toBe(0);
    expect(r.rows).toBeGreaterThan(1);
    expect(r.clipped).toBe(0);
  });
});

test.describe("stack: accessibility (axe)", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`default and with a skill selected have no serious or critical violations (${theme})`, async ({
      page,
    }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await page.locator("#stack").scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      const bad = (r: Awaited<ReturnType<AxeBuilder["analyze"]>>) =>
        r.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
      expect(
        bad(await new AxeBuilder({ page }).include("#stack").include(".marquee").analyze()),
      ).toEqual([]);

      const next = chip(page, "nextjs");
      await next.scrollIntoViewIfNeeded();
      await next.click();
      await page.waitForTimeout(600);
      expect(bad(await new AxeBuilder({ page }).include("#stack").analyze())).toEqual([]);
      await marked(page, "dim").first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(900);
      expect(bad(await new AxeBuilder({ page }).include("#projects").analyze())).toEqual([]);

      await chip(page, "mentoring").scrollIntoViewIfNeeded();
      await chip(page, "mentoring").click();
      await page.waitForTimeout(400);
      expect(bad(await new AxeBuilder({ page }).include("#stack").analyze())).toEqual([]);
    });
  }
});

test.describe("stack: results panel (fix round 1)", () => {
  test("390px: the populated panel stays <= 112px, is a fixed height, and moves nothing around it", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "sets its own viewport");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const next = chip(page, "nextjs");
    await next.scrollIntoViewIfNeeded();
    await page.waitForTimeout(700); // reveals and lazy images settle
    const measure = () =>
      page.evaluate(() => ({
        panel: document.querySelector("#stack .stack-panel")!.getBoundingClientRect().height,
        marquee: document.querySelector(".marquee")!.getBoundingClientRect().top + scrollY,
      }));
    const before = await measure();
    await next.click();
    await expect(page.locator("#stack .stack-panel")).toHaveAttribute("data-state", "results");
    const open = await measure();
    expect(open.panel).toBeLessThanOrEqual(112);
    expect(open.panel).toBe(before.panel);
    expect(open.marquee).toBe(before.marquee);
    await chip(page, "mentoring").click(); // zero-project state: same box
    expect((await measure()).panel).toBe(before.panel);
    // summary and Clear share the first row; the chips row sits below
    await next.click();
    const rows = await page.evaluate(() => {
      const top = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      return {
        line: top("#stack .stack-panel-line"),
        clear: top("#stack .stack-clear"),
        chips: top("#stack .stack-results"),
        panel: top("#stack .stack-panel"),
      };
    });
    expect(
      Math.abs(rows.line.top + rows.line.height / 2 - (rows.clear.top + rows.clear.height / 2)),
    ).toBeLessThan(6);
    expect(rows.clear.left).toBeGreaterThan(rows.line.left);
    expect(rows.chips.top).toBeGreaterThanOrEqual(rows.line.bottom);
    expect(rows.chips.bottom).toBeLessThanOrEqual(rows.panel.bottom);
  });

  test("390px: the chips row scrolls sideways and all 5 chips plus the link are reachable by keyboard", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "sets its own viewport");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await chip(page, "nextjs").scrollIntoViewIfNeeded();
    await chip(page, "nextjs").click();
    const scroller = page.locator("#stack .stack-panel-scroll");
    const info = await scroller.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        overflowX: cs.overflowX,
        snap: cs.scrollSnapType,
        scrollbar: cs.scrollbarWidth,
        mask: cs.maskImage || cs.webkitMaskImage,
        scrollable: el.scrollWidth > el.clientWidth,
        rowSpread: (() => {
          const mids = Array.from(el.querySelectorAll("a")).map((a) => {
            const r = a.getBoundingClientRect();
            return r.top + r.height / 2;
          });
          return Math.max(...mids) - Math.min(...mids);
        })(),
      };
    });
    expect(info.overflowX).toBe("auto");
    // fix round 2: no scroll-snap on the row. Any snap point pulled a keyboard-focused link back to
    // a partly clipped spot (Shift+Tab); focus placement is deterministic without it.
    expect(info.snap).toBe("none");
    expect(info.scrollbar).toBe("none");
    expect(info.mask).toContain("linear-gradient");
    expect(info.scrollable).toBe(true);
    expect(info.rowSpread, "one row, not wrapped").toBeLessThan(10);
    const links = page.locator("#stack .stack-panel-scroll a");
    expect(await links.count()).toBe(projectsBySkill.nextjs!.length + 1);
    await links.first().focus();
    for (let i = 0; i < projectsBySkill.nextjs!.length + 1; i++) {
      const state = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const box = el.getBoundingClientRect();
        const row = el.closest(".stack-panel-scroll")!.getBoundingClientRect();
        return {
          inside: !!el.closest(".stack-panel-scroll"),
          h: box.height,
          l: box.left - row.left,
          r: row.right - box.right,
        };
      });
      expect(state.inside, `stop ${i}`).toBe(true);
      expect(state.h).toBeGreaterThanOrEqual(24);
      await expect
        .poll(() =>
          page.evaluate(() => {
            const el = document.activeElement as HTMLElement;
            const box = el.getBoundingClientRect();
            const row = el.closest(".stack-panel-scroll")!.getBoundingClientRect();
            return box.left >= row.left - 1 && box.right <= row.right + 1;
          }),
        )
        .toBe(true);
      if (i < projectsBySkill.nextjs!.length) await page.keyboard.press("Tab");
    }
    const last = await page.evaluate(() => (document.activeElement as HTMLElement).textContent);
    expect(last).toContain("View in Projects");
  });

  test("without JS the panel (hint and buttons) is hidden while the skill list stays readable", async ({
    browser,
    baseURL,
  }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await ctx.newPage();
    await skipBoot(page);
    await page.goto("/");
    await expect(page.locator("#stack .stack-panel")).toBeHidden();
    await expect(page.getByText("Select a skill to see where it ships.")).toBeHidden();
    await expect(chip(page, "nextjs")).toBeVisible();
    await expect(chip(page, "nextjs")).toContainText("Next.js");
    await ctx.close();
  });

  test("the live region is the summary sentence only", async ({ page }) => {
    await page.goto("/");
    const live = page.locator("#stack [role=status]");
    await expect(live).toHaveCount(1);
    await expect(live).toHaveText("Select a skill to see where it ships.");
    await chip(page, "nextjs").click();
    await expect(live).toHaveText("Next.js is used in 5 projects");
    await expect(live.locator("a, button")).toHaveCount(0);
    expect(await page.locator("#stack .stack-panel a.stack-result").count()).toBe(5);
    expect(await page.locator("#stack .stack-panel").getAttribute("role")).toBeNull();
    expect(await page.locator("#stack .stack-panel").getAttribute("aria-live")).toBeNull();
    // the Clear button and the links live outside the live region
    expect(await live.locator("xpath=ancestor::*[@aria-live]").count()).toBe(0);
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(live).toHaveText("Select a skill to see where it ships.");
  });

  test("Esc with the mobile menu open closes the menu only; the selection stays", async ({
    page,
  }) => {
    test.skip(project() !== "mobile", "the menu exists below md");
    await page.goto("/");
    const next = chip(page, "nextjs");
    await next.scrollIntoViewIfNeeded();
    await next.click();
    await expect(next).toHaveAttribute("aria-pressed", "true");
    const menu = page.getByRole("button", { name: "Menu" });
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await expect(marked(page, "match")).toHaveCount(5);
    // with the menu closed, the next Esc clears as before
    await page.keyboard.press("Escape");
    await expect(next).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("stack: compact panel edge fade and short viewports (fix round 2)", () => {
  const maskOf = (page: Page) =>
    page
      .locator("#stack .stack-panel-scroll")
      .evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage);

  test("the edge fade shows only on a side with more content to scroll to", async ({ page }) => {
    test.skip(project() !== "mobile", "compact layout; the mobile project is 390px wide");
    await page.goto("/");
    await chip(page, "typescript").scrollIntoViewIfNeeded();
    await chip(page, "typescript").click();
    const row = page.locator("#stack .stack-panel-scroll");
    await expect(row).toBeVisible();
    await page.waitForTimeout(700);
    const max = await row.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(max, "TypeScript results overflow the 390px row").toBeGreaterThan(40);

    // at the start: no fade on the start side, so the first link's focus ring is not covered
    await row.evaluate((el) => (el.scrollLeft = 0));
    await expect(row).not.toHaveAttribute("data-fade-start", "");
    await expect(row).toHaveAttribute("data-fade-end", "");
    const atStart = await maskOf(page);
    expect(atStart).toMatch(/#000 0px|rgb\(0, 0, 0\) 0px/);

    // in the middle: both sides
    await row.evaluate((el) => (el.scrollLeft = 60));
    await expect(row).toHaveAttribute("data-fade-start", "");
    await expect(row).toHaveAttribute("data-fade-end", "");
    expect(await maskOf(page)).not.toBe(atStart);

    // at the end: no fade on the end side
    await row.evaluate((el) => (el.scrollLeft = el.scrollWidth));
    await expect(row).toHaveAttribute("data-fade-start", "");
    await expect(row).not.toHaveAttribute("data-fade-end", "");
  });

  test("a very short viewport makes the results panel auto-height and not sticky", async ({
    page,
  }) => {
    test.skip(project() !== "desktop", "viewport is set by the test");
    await page.setViewportSize({ width: 390, height: 220 }); // 13.75rem, under max-height: 15rem
    await page.goto("/");
    await chip(page, "typescript").scrollIntoViewIfNeeded();
    await chip(page, "typescript").click();
    const panel = page.locator("#stack .stack-panel");
    await expect(panel).toHaveAttribute("data-state", "results");
    await page.waitForTimeout(700);
    const info = await panel.evaluate((el) => ({
      position: getComputedStyle(el).position,
      clipped: el.scrollHeight - el.clientHeight,
      h: el.getBoundingClientRect().height,
    }));
    expect(info.position).toBe("static");
    expect(info.clipped).toBeLessThanOrEqual(1);
    expect(info.h).toBeGreaterThan(0);
  });
});
