import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { projects } from "../src/content/projects";
import { collectErrors, skipBoot } from "./helpers";

const project = () => test.info().project.name;
const card = (page: Page, slug: string) => page.locator(`#project-${slug}-card`);
const detailsLink = (page: Page, slug: string) =>
  page.locator(`#project-${slug}-card a.project-details`);
const dialog = (page: Page) => page.locator("dialog[open]");
const imgTransform = (page: Page, slug: string) =>
  card(page, slug)
    .locator(".project-img")
    .evaluate((el) => getComputedStyle(el).transform);

/** Open the dialog from the card's Details control and wait until it is on screen. */
async function openFromCard(page: Page, slug: string) {
  const link = detailsLink(page, slug);
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(dialog(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

test.describe("projects: server-rendered (JavaScript disabled)", () => {
  test.use({ javaScriptEnabled: false });

  test("all 11 cards carry their full text, links and screenshots", async ({ page }) => {
    await page.goto("/");
    const cards = page.locator("#projects article[data-project-slug]");
    await expect(cards).toHaveCount(11);
    for (const [i, p] of projects.entries()) {
      const c = cards.nth(i);
      await expect(c).toHaveAttribute("data-project-slug", p.slug);
      await expect(c).toHaveAttribute("data-category", p.category);
      await expect(c.locator("h3")).toHaveText(p.name);
      await expect(c.locator(".project-type")).toContainText(p.projectType);
      await expect(c.locator(".project-desc")).toHaveText(p.description);
      await expect(c.locator(".project-highlights li")).toHaveText([...p.highlights]);
      await expect(c.locator(".project-tags li")).toHaveText([...p.tech]);
      const live = c.locator(`a[href="${p.deployedLink}"]`);
      await expect(live).toHaveAttribute("target", "_blank");
      await expect(live).toHaveAttribute("rel", "noopener noreferrer");
      const img = c.locator("img");
      await expect(img).toHaveAttribute("alt", `Screenshot of the ${p.name} website`);
      await expect(img).toHaveAttribute("width", String(p.image.width));
      await expect(img).toHaveAttribute("height", String(p.image.height));
    }
    await expect(page.locator("#projects .project-highlights li")).toHaveCount(33);
    await expect(page.locator("#projects .project-tags li")).toHaveCount(67);
    await expect(page.locator("#projects a[aria-label^='Live site for']")).toHaveCount(11);
    await expect(page.locator("#projects a[aria-label^='Source code for']")).toHaveCount(4);
    // Everything is readable: highlights visible, the filter bar and the dead Details link are not.
    await expect(page.locator("#projects .project-highlights").first()).toBeVisible();
    await expect(page.locator("#projects .project-filter")).toBeHidden();
    await expect(page.locator("#projects .project-details").first()).toBeHidden();
  });
});

test.describe("projects: filter", () => {
  test("All 11, Personal 5, Client 6 with aria-pressed and a status message", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    const group = page.getByRole("group", { name: "Filter projects" });
    const visible = page.locator("#projects article[data-project-slug]:visible");
    const status = page.locator("#projects [role=status]");
    await group.scrollIntoViewIfNeeded();
    await expect(visible).toHaveCount(11);
    await expect(status).toHaveText("Showing 11 projects");
    for (const [name, count, text] of [
      ["Personal", 5, "Showing 5 projects"],
      ["Client", 6, "Showing 6 projects"],
      ["All", 11, "Showing 11 projects"],
    ] as const) {
      const button = group.getByRole("button", { name: new RegExp(`^${name}`) });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(group.locator("button[aria-pressed=true]")).toHaveCount(1);
      await expect(visible).toHaveCount(count);
      await expect(status).toHaveText(text);
    }
    await expect(group.getByRole("button")).toHaveText(["All 11", "Personal 5", "Client 6"]);
    expect(errors()).toEqual([]);
  });

  test("hidden cards leave the tab order and a category filter shows only its cards", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Client/ }).click();
    await expect(card(page, "enjoying-mock")).toBeHidden();
    await expect(detailsLink(page, "enjoying-mock")).toBeHidden();
    await expect(card(page, "greysheet")).toBeVisible();
    const slugs = await page
      .locator("#projects article[data-project-slug]:visible")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-category")));
    expect(new Set(slugs)).toEqual(new Set(["client"]));
  });

  test("index labels do not renumber when filtering", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Client/ }).click();
    await expect(card(page, "esmo-bd-group").locator(".project-index")).toHaveText("C.06");
  });
});

test.describe("projects: tall-capture hover", () => {
  test("hover and keyboard focus scroll a tall capture; short ones and motion-off stay put", async ({
    page,
  }) => {
    await page.goto("/");
    await card(page, "enjoying-mock").scrollIntoViewIfNeeded();
    expect(await imgTransform(page, "enjoying-mock")).toBe("none");

    if (project() === "desktop") {
      await card(page, "enjoying-mock").hover();
      await expect
        .poll(
          async () => {
            const t = await imgTransform(page, "enjoying-mock");
            const m = /matrix\(.*, (-?[\d.]+)\)$/.exec(t);
            return m ? Number(m[1]) : 0;
          },
          { timeout: 1500 },
        )
        .toBeLessThan(0);
      // A short capture never travels.
      await card(page, "moneypilot").scrollIntoViewIfNeeded();
      await card(page, "moneypilot").hover();
      await page.waitForTimeout(600);
      expect(await imgTransform(page, "moneypilot")).toBe("none");

      // Keyboard focus does the same.
      await page.mouse.move(0, 0);
      await detailsLink(page, "sunnah-cure").scrollIntoViewIfNeeded();
      await page.keyboard.press("Tab"); // establish keyboard modality
      await detailsLink(page, "sunnah-cure").focus();
      await expect
        .poll(async () => (await imgTransform(page, "sunnah-cure")) !== "none", { timeout: 1500 })
        .toBe(true);
    } else {
      // reduced-motion and mobile: hovering or focusing never moves the image.
      await card(page, "enjoying-mock")
        .hover()
        .catch(() => {});
      await detailsLink(page, "enjoying-mock").focus();
      await page.waitForTimeout(700);
      expect(await imgTransform(page, "enjoying-mock")).toBe("none");
    }
  });
});

test.describe("projects: dialog", () => {
  test("opens from Details with title, hash and focus; Esc closes and restores focus", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await openFromCard(page, "moneypilot");
    await expect(dialog(page).locator("h3")).toHaveText("MoneyPilot");
    expect(new URL(page.url()).hash).toBe("#project-moneypilot");
    await expect(dialog(page)).toHaveAttribute("aria-labelledby", "pd-title");
    await expect(dialog(page)).toHaveAttribute("aria-describedby", "pd-desc");
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("pd-title");

    if (project() !== "mobile") {
      for (let i = 0; i < 10; i++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest("dialog"))).toBe(true);
      }
    }
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    expect(new URL(page.url()).hash).toBe("");
    await expect(detailsLink(page, "moneypilot")).toBeFocused();
    expect(errors()).toEqual([]);
  });

  test("close button and backdrop close it; the background is inert while open", async ({
    page,
  }) => {
    await page.goto("/");
    await openFromCard(page, "sunnah-cure");
    // showModal() blocks the rest of the page natively (no inert attribute is set).
    expect(await dialog(page).evaluate((el) => el.matches(":modal"))).toBe(true);
    await expect(page.locator("#main a, #main button").first()).not.toBeFocused();
    await page.getByRole("button", { name: "Close project details" }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(new URL(page.url()).hash).toBe("");

    test.skip(project() === "mobile", "the backdrop is covered by the full-screen sheet");
    await openFromCard(page, "sunnah-cure");
    await page.mouse.click(4, 4);
    await expect(dialog(page)).toHaveCount(0);
  });

  test("deep link opens the project; unknown slugs open nothing and log no error", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto("/#project-moneypilot");
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).locator("h3")).toHaveText("MoneyPilot");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    expect(new URL(page.url()).hash).toBe("#projects");
    // No invoker on a deep link: focus lands on the Projects heading.
    await expect(page.locator("#projects-title")).toBeFocused();

    await page.goto("/#project-nope");
    await page.waitForTimeout(500);
    await expect(dialog(page)).toHaveCount(0);
    expect(errors()).toEqual([]);
  });

  test("browser Back closes an opened dialog", async ({ page }) => {
    await page.goto("/");
    await openFromCard(page, "greysheet");
    await page.goBack();
    await expect(dialog(page)).toHaveCount(0);
    expect(new URL(page.url()).hash).not.toContain("project-");
  });

  test("prev/next walk all 11 in data order without adding history entries", async ({ page }) => {
    await page.goto("/");
    await openFromCard(page, projects[0]!.slug);
    const length = await page.evaluate(() => history.length);
    const names: string[] = [];
    for (let i = 0; i < projects.length; i++) {
      names.push((await dialog(page).locator("h3").textContent()) ?? "");
      await page.getByRole("button", { name: "Next project" }).click();
    }
    expect(names).toEqual(projects.map((p) => p.name));
    // Wrapped back to the first.
    await expect(dialog(page).locator("h3")).toHaveText(projects[0]!.name);
    await page.getByRole("button", { name: "Previous project" }).click();
    await expect(dialog(page).locator("h3")).toHaveText(projects[10]!.name);
    expect(new URL(page.url()).hash).toBe(`#project-${projects[10]!.slug}`);
    expect(await page.evaluate(() => history.length)).toBe(length);
    // Closing after browsing still takes one Back and lands outside the dialog.
    await page.getByRole("button", { name: "Close project details" }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(new URL(page.url()).hash).not.toContain("project-");
  });

  test("[ and ] step through projects", async ({ page }) => {
    test.skip(project() === "mobile", "keyboard shortcut");
    await page.goto("/");
    await openFromCard(page, projects[0]!.slug);
    await page.keyboard.press("]");
    await expect(dialog(page).locator("h3")).toHaveText(projects[1]!.name);
    await page.keyboard.press("[");
    await expect(dialog(page).locator("h3")).toHaveText(projects[0]!.name);
  });

  test("scroll region, links with safe rel, and the not-public note", async ({ page }) => {
    await page.goto("/");
    await openFromCard(page, "enjoying-mock");
    const region = dialog(page).getByRole("region", {
      name: "Enjoying Mock screenshot, scrollable",
    });
    await expect(region).toHaveAttribute("tabindex", "0");
    await expect(region.locator("img")).toBeVisible();
    const live = dialog(page).getByRole("link", { name: /Visit live site for Enjoying Mock/ });
    await expect(live).toHaveAttribute("href", projects[0]!.deployedLink);
    await expect(live).toHaveAttribute("rel", "noopener noreferrer");
    await expect(live).toHaveAttribute("target", "_blank");
    await expect(dialog(page)).toContainText("Source code is not public.");
    await expect(dialog(page).locator("ol li")).toHaveCount(3);
    await expect(dialog(page).locator(".project-tags li")).toHaveCount(projects[0]!.tech.length);

    await page.keyboard.press("Escape");
    await openFromCard(page, "moneypilot");
    const source = dialog(page).getByRole("link", { name: /Source code for MoneyPilot/ });
    await expect(source).toHaveAttribute("href", projects[1]!.sourceCodeLink!);
    await expect(source).toHaveAttribute("rel", "noopener noreferrer");
    await expect(dialog(page)).not.toContainText("Source code is not public.");
  });

  test("a screenshot that fails to load shows the project name, not a broken image", async ({
    page,
  }) => {
    await page.route("**/_next/image**", (route) => route.abort());
    await page.goto("/#project-moneypilot");
    await expect(dialog(page)).toBeVisible();
    const fallback = dialog(page).getByTestId("screenshot-fallback");
    await expect(fallback).toHaveText("MoneyPilot");
    await expect(dialog(page).locator("img")).toHaveCount(0);
  });

  test("hero rows and Experience chips open the dialog", async ({ page }) => {
    await page.goto("/");
    const row = page.locator("a.sub-name").first();
    await row.scrollIntoViewIfNeeded();
    const href = await row.getAttribute("href");
    await row.click();
    await expect(dialog(page)).toBeVisible();
    expect(new URL(page.url()).hash).toBe(href);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);

    const chip = page.locator("#experience a.exp-chip").first();
    await chip.scrollIntoViewIfNeeded();
    const chipHref = await chip.getAttribute("href");
    await chip.click();
    await expect(dialog(page)).toBeVisible();
    expect(new URL(page.url()).hash).toBe(chipHref);
    await page.keyboard.press("Escape");
    await expect(chip).toBeFocused();
  });
});

test.describe("projects: loading", () => {
  test("the dialog chunk is not requested on load, but is on the first Details hover or click", async ({
    page,
  }) => {
    const scripts: string[] = [];
    page.on("request", (req) => {
      if (req.resourceType() === "script") scripts.push(req.url());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const initial = [...scripts];
    const marker = "Close project details";
    for (const url of initial) {
      const body = await (await page.request.get(url)).text();
      expect(body, url).not.toContain(marker);
    }

    const link = detailsLink(page, "moneypilot");
    await link.scrollIntoViewIfNeeded();
    if (project() === "mobile") await link.click();
    else await link.hover();
    await expect
      .poll(async () => {
        for (const url of scripts.filter((u) => !initial.includes(u))) {
          if ((await (await page.request.get(url)).text()).includes(marker)) return true;
        }
        return false;
      })
      .toBe(true);
  });

  test("card images are lazy, none is high priority", async ({ page }) => {
    await page.goto("/");
    const imgs = page.locator("#projects .project-img");
    await expect(imgs).toHaveCount(11);
    for (let i = 0; i < 11; i++) {
      await expect(imgs.nth(i)).toHaveAttribute("loading", "lazy");
      expect(await imgs.nth(i).getAttribute("fetchpriority")).not.toBe("high");
    }
  });

  test("a scroll-through adds no layout shift", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[]) {
          if (!entry.hadRecentInput) w.__cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 400) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(500);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBeLessThanOrEqual(0.01);
  });
});

test.describe("projects: accessibility (axe)", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`grid and open dialog have no serious or critical violations (${theme})`, async ({
      page,
    }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/");
      await page.locator("#projects").scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      const grid = await new AxeBuilder({ page }).include("#projects").analyze();
      const bad = (r: typeof grid) =>
        r.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
      expect(bad(grid)).toEqual([]);

      await openFromCard(page, "enjoying-mock");
      await page.waitForTimeout(500);
      const open = await new AxeBuilder({ page }).include("dialog[open]").analyze();
      expect(bad(open)).toEqual([]);
    });
  }
});
