import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRAST_PAIRS, THEME_TOKENS, contrastRatio, type Theme } from "@/lib/contrast";

const THEMES: Theme[] = ["dark", "light"];

describe("contrastRatio", () => {
  it("matches known WCAG values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  it("rejects malformed colours", () => {
    expect(() => contrastRatio("#fff", "#000000")).toThrow();
  });
});

describe("CONTRAST_PAIRS", () => {
  it("is non-empty and uses only 4.5 (text) or 3 (ui) thresholds", () => {
    expect(CONTRAST_PAIRS.length).toBeGreaterThan(0);
    for (const p of CONTRAST_PAIRS) {
      expect(p.min).toBe(p.kind === "text" ? 4.5 : 3);
    }
  });

  for (const theme of THEMES) {
    describe(`${theme} theme`, () => {
      for (const p of CONTRAST_PAIRS) {
        it(`${p.fg} on ${p.bg} >= ${p.min}`, () => {
          const { fg, bg } = p.hex[theme];
          expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(p.min);
        });
      }
    });
  }
});

describe("globals.css stays in sync with THEME_TOKENS", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

  function block(selector: string): string {
    const start = css.indexOf(selector);
    if (start < 0) throw new Error(`selector not found: ${selector}`);
    return css.slice(start, css.indexOf("\n}", start));
  }

  const blocks: Record<Theme, string> = {
    dark: block(':root,\n:root[data-theme="dark"] {'),
    light: block(':root[data-theme="light"] {'),
  };

  for (const theme of THEMES) {
    for (const [name, hex] of Object.entries(THEME_TOKENS[theme])) {
      it(`${theme} ${name} is ${hex}`, () => {
        const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(blocks[theme]);
        expect(m, `${name} missing in ${theme} block`).not.toBeNull();
        expect(m?.[1]?.toLowerCase()).toBe(hex.toLowerCase());
      });
    }
  }
});
