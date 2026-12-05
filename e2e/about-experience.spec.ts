import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { about } from "../src/content/about";
import { experience } from "../src/content/experience";
import { profile } from "../src/content/profile";
import { richToPlain } from "../src/lib/rich-text";
import { collectErrors, skipBoot } from "./helpers";

const liveText = (page: Page, label: string) =>
  page
    .locator("#about .about-stat", { hasText: label })
    .locator(".count-up-stack > span:last-child");

test.describe("About and Experience: structure", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  test("sections are labelled by an h2 with the rail letter", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    for (const [id, letter, title] of [
      ["about", "A", "About"],
      ["experience", "B", "Experience"],
    ] as const) {
      const section = page.locator(`section#${id}`);
      await expect(section).toHaveAttribute("aria-labelledby", `${id}-title`);
      await expect(section.locator("h2")).toHaveCount(1);
      await expect(section.locator(`h2#${id}-title`)).toHaveText(title);
      await expect(section.locator(".section-rail-letter")).toHaveText(letter);
    }
    expect(errors()).toEqual([]);
  });

  test("About renders eyebrow, heading, paragraphs with marks, facts and portrait", async ({
    page,
  }) => {
    await page.goto("/");
    const about$ = page.locator("#about");
    await expect(about$.locator(".about-eyebrow")).toHaveText(about.eyebrow);
    await expect(about$.locator("h3")).toHaveText(about.heading);

    const paragraphs = about$.locator("p.about-paragraph");
    await expect(paragraphs).toHaveCount(3);
    for (const [i, paragraph] of about.paragraphs.entries()) {
      await expect(paragraphs.nth(i)).toHaveText(richToPlain(paragraph));
      const strong = paragraph.flatMap((s) => (typeof s === "string" ? [] : [s.text]));
      await expect(paragraphs.nth(i).locator("strong")).toHaveText(strong);
    }

    const facts = about$.locator("dl.about-facts > div");
    await expect(facts).toHaveCount(4);
    for (const [i, fact] of about.facts.entries()) {
      await expect(facts.nth(i).locator("dt")).toHaveText(fact.label);
      await expect(facts.nth(i).locator("dd")).toHaveText(fact.value);
      await expect(facts.nth(i).locator("dt svg[aria-hidden='true']")).toHaveCount(1);
    }

    const photo = about$.getByRole("img", { name: `Portrait of ${profile.name}` });
    await expect(photo).toHaveAttribute("width", "800");
    await expect(photo).toHaveAttribute("height", "800");
  });

  test("stats have an accessible name with label and final value", async ({ page }) => {
    await page.goto("/");
    const stats = page.locator("#about ul.about-stats > li");
    await expect(stats).toHaveCount(4);
    for (const [i, stat] of about.stats.entries()) {
      await expect(stats.nth(i)).toHaveAttribute("aria-label", `${stat.label}: ${stat.value}`);
      await expect(stats.nth(i).locator(".count-up .sr-only")).toHaveText(stat.value);
      await expect(
        page.getByRole("listitem", { name: `${stat.label}: ${stat.value}` }),
      ).toHaveCount(1);
    }
  });

  test("Experience renders both roles, lengths and bullets with list semantics", async ({
    page,
  }) => {
    await page.goto("/");
    const roles = page.locator("#experience ul.exp-roles > li");
    await expect(roles).toHaveCount(experience.length);
    const lengths = ["2 yrs", "3 mos"];
    for (const [i, item] of experience.entries()) {
      const role = roles.nth(i);
      await expect(role.locator("h3")).toHaveText(item.role);
      await expect(role.locator(".exp-org")).toHaveText(item.organization);
      await expect(role.locator(".exp-duration")).toHaveText(item.duration);
      await expect(role.locator(".exp-length")).toHaveText(lengths[i] ?? "");
      await expect(role.locator("ul.exp-details > li")).toHaveText([...item.details]);
    }
    const text = (await page.locator("#experience").textContent()) ?? "";
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

test.describe("About: count-up", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "covered by desktop; same component");
    await skipBoot(page);
  });

  test("counts up once on first view and ends on the final strings", async ({ page }, testInfo) => {
    await page.goto("/");
    const reduced = testInfo.project.name === "reduced-motion";
    const probe = liveText(page, "Problems solved");
    if (reduced) {
      await expect(probe).toHaveText("2,000+");
      await page.locator("#about .about-stats").scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await expect(probe).toHaveText("2,000+");
      return;
    }
    await expect(probe).not.toHaveText("2,000+"); // armed at zero below the fold
    const seen = await page.evaluate(async () => {
      const node = document.querySelector<HTMLElement>(
        "#about .about-stats li:nth-child(3) .count-up-stack > span:last-child",
      );
      if (!node) return [];
      const values = new Set<string>([node.textContent ?? ""]);
      const done = new Promise<void>((resolve) => setTimeout(resolve, 2000));
      const tick = () => {
        values.add(node.textContent ?? "");
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      document.querySelector("#about .about-stats")?.scrollIntoView({ block: "center" });
      await done;
      return [...values];
    });
    expect(seen.length).toBeGreaterThan(2);
    expect(seen.at(-1) ?? "").not.toBe("");
    await expect(probe).toHaveText("2,000+");
    for (const stat of about.stats) await expect(liveText(page, stat.label)).toHaveText(stat.value);
  });
});

test.describe("About and Experience: JS disabled", () => {
  test.use({ javaScriptEnabled: false });

  test("final stat strings and all content are in the server HTML", async ({ page }) => {
    await page.goto("/");
    for (const stat of about.stats) {
      await expect(liveText(page, stat.label)).toHaveText(stat.value);
    }
    await expect(page.locator("#about p.about-paragraph")).toHaveCount(3);
    await expect(page.locator("#experience ul.exp-details > li")).toHaveCount(6);
    await expect(page.locator("#about .badge-photo")).toBeVisible();
    await expect(page.locator("#experience .exp-item").first()).toBeVisible();
  });
});

test.describe("About and Experience: layout and accessibility", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
  });

  for (const width of [390, 320]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      const [scroll, inner] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        window.innerWidth,
      ]);
      expect(scroll).toBeLessThanOrEqual(inner);
      // The stat numerals must fit their cells (no clipped or overlapping "2,000+").
      const overflowing = await page.evaluate(
        () =>
          Array.from(document.querySelectorAll<HTMLElement>("#about .about-stat")).filter(
            (el) => el.scrollWidth > el.clientWidth + 1,
          ).length,
      );
      expect(overflowing).toBe(0);
    });
  }

  for (const theme of ["dark", "light"] as const) {
    test(`axe: no serious or critical issues (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await page.locator("#experience").scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page })
        .include("#about")
        .include("#experience")
        .analyze();
      const bad = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(
        bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
    });
  }
});
