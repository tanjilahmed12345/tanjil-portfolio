import { expect, test } from "@playwright/test";
import { collectErrors, skipBoot } from "./helpers";

test.beforeEach(async ({ page }) => {
  await skipBoot(page);
});

test("home loads with one h1 and no console errors", async ({ page }) => {
  const errors = collectErrors(page);
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("main#main")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(errors()).toEqual([]);
});

test("font CSS variables are defined on <html>", async ({ page }) => {
  await page.goto("/");
  const vars = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      display: cs.getPropertyValue("--font-display").trim(),
      sans: cs.getPropertyValue("--font-sans").trim(),
      mono: cs.getPropertyValue("--font-mono").trim(),
    };
  });
  expect(vars.display).not.toBe("");
  expect(vars.sans).not.toBe("");
  expect(vars.mono).not.toBe("");
});

test("data-theme is dark at domcontentloaded by default", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-js", "1");
});

test("a stored light theme is applied at domcontentloaded", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
  expect(theme).toBe("light");
  const color = await page.evaluate(() =>
    document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
  );
  expect(color).toBe("#FAFAF8");
});

for (const [label, stored, expected] of [
  ["default", null, "#0B0B0C"],
  ["stored light", "light", "#FAFAF8"],
] as const) {
  test(`exactly one theme-color meta after hydration (${label})`, async ({ page }) => {
    const errors = collectErrors(page);
    if (stored) await page.addInitScript((t) => localStorage.setItem("theme", t), stored);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    // Let React finish hydrating head and hoisting before counting.
    await page.waitForFunction(() =>
      Object.keys(document).some((k) => k.startsWith("__reactContainer")),
    );
    await page.waitForTimeout(500);
    const colors = await page.evaluate(() =>
      Array.from(document.querySelectorAll('meta[name="theme-color"]')).map((m) =>
        m.getAttribute("content"),
      ),
    );
    expect(colors).toEqual([expected]);
    expect(errors()).toEqual([]);
  });
}

test("skip link is the first focusable element and targets #main", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const link = page.getByRole("link", { name: "Skip to content" });
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute("href", "#main");
});

test("stored light theme comes from the inline script, not hydration", async ({ page }) => {
  await page.route("**/_next/static/**", (route) => route.abort());
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("next/font variables are defined on <html> and font faces load", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const result = await page.evaluate(async () => {
    const cs = getComputedStyle(document.documentElement);
    await document.fonts.ready;
    return {
      bricolage: cs.getPropertyValue("--font-bricolage").trim(),
      geist: cs.getPropertyValue("--font-geist").trim(),
      mono: cs.getPropertyValue("--font-geist-mono").trim(),
      loaded: Array.from(document.fonts)
        .filter((f) => f.status === "loaded")
        .map((f) => f.family),
    };
  });
  expect(result.bricolage).not.toBe("");
  expect(result.geist).not.toBe("");
  expect(result.mono).not.toBe("");
  expect(result.loaded.length).toBeGreaterThan(0);
});

test.describe("JavaScript disabled", () => {
  test.use({ javaScriptEnabled: false });

  test("theme-color lives in noscript and content still renders", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main#main")).toBeVisible();
    // Raw server HTML: the only theme-color is the one inside <noscript>.
    const html = await (await page.request.get("/")).text();
    const metas = html.match(/<meta name="theme-color"[^>]*>/g) ?? [];
    expect(metas).toHaveLength(1);
    expect(metas[0]).toContain('content="#0B0B0C"');
    expect(html).toMatch(/<noscript>\s*<meta name="theme-color"/);
  });

  test("DOM exposes exactly one theme-color meta with JS off", async ({ page }) => {
    await page.goto("/");
    expect(await page.locator('meta[name="theme-color"]').count()).toBe(1);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0B0B0C");
  });
});
