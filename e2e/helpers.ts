import type { Page } from "@playwright/test";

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
