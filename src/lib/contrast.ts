// Contrast pairs for both themes. Hex values are copied from docs/specs/design.md section 2.2;
// the pairs and minimums follow the table in section 2.3. tests/unit/contrast.test.ts asserts
// every pair and that src/app/globals.css still declares the same hex values.

export type Theme = "dark" | "light";

export const THEME_TOKENS = {
  dark: {
    "--bg": "#0B0B0C",
    "--surface-1": "#121214",
    "--surface-2": "#18181B",
    "--surface-3": "#1F1F23",
    "--border-control": "#70707B",
    "--text-1": "#F4F4F1",
    "--text-2": "#A9A9B1",
    "--text-3": "#8A8A94",
    "--accent": "#5C8DFF",
    "--accent-hover": "#7BA2FF",
    "--accent-active": "#4A78EE",
    "--accent-ink": "#06101F",
    "--accent-soft": "#161D2E",
    "--focus": "#7BA2FF",
    "--verdict": "#3DD68C",
    "--verdict-soft": "#12271E",
    "--warning": "#F5B544",
    "--error": "#FF7A7A",
    "--error-soft": "#2D1B1B",
  },
  light: {
    "--bg": "#FAFAF8",
    "--surface-1": "#FFFFFF",
    "--surface-2": "#F3F3F0",
    "--surface-3": "#EBEBE7",
    "--border-control": "#80808A",
    "--text-1": "#0E0E10",
    "--text-2": "#505058",
    "--text-3": "#66666F",
    "--accent": "#2549E8",
    "--accent-hover": "#1B3BCB",
    "--accent-active": "#142FAE",
    "--accent-ink": "#FFFFFF",
    "--accent-soft": "#E5E8F6",
    "--focus": "#2549E8",
    "--verdict": "#0B6B3C",
    "--verdict-soft": "#E2ECE5",
    "--warning": "#8F5600",
    "--error": "#C42B2B",
    "--error-soft": "#F5E5E4",
  },
} as const satisfies Record<Theme, Record<string, string>>;

export type TokenName = keyof (typeof THEME_TOKENS)["dark"];

/** text = WCAG 1.4.3 (4.5:1); ui = WCAG 1.4.11 non-text (3:1). */
export type PairKind = "text" | "ui";

export interface ContrastPair {
  fg: TokenName;
  bg: TokenName;
  kind: PairKind;
  min: number;
  hex: Record<Theme, { fg: string; bg: string }>;
}

function pair(fg: TokenName, bg: TokenName, kind: PairKind): ContrastPair {
  return {
    fg,
    bg,
    kind,
    min: kind === "text" ? 4.5 : 3,
    hex: {
      dark: { fg: THEME_TOKENS.dark[fg], bg: THEME_TOKENS.dark[bg] },
      light: { fg: THEME_TOKENS.light[fg], bg: THEME_TOKENS.light[bg] },
    },
  };
}

export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  pair("--text-1", "--bg", "text"),
  pair("--text-2", "--bg", "text"),
  pair("--text-2", "--surface-2", "text"),
  pair("--text-3", "--bg", "text"),
  pair("--text-3", "--surface-1", "text"),
  pair("--text-3", "--surface-3", "text"),
  pair("--accent", "--bg", "text"),
  pair("--accent", "--surface-2", "text"),
  pair("--accent", "--surface-3", "text"),
  pair("--accent-hover", "--bg", "text"),
  pair("--accent-active", "--bg", "text"),
  pair("--accent-ink", "--accent", "text"),
  pair("--accent-ink", "--accent-hover", "text"),
  pair("--accent-ink", "--accent-active", "text"),
  pair("--accent", "--accent-soft", "text"),
  pair("--verdict", "--bg", "text"),
  pair("--verdict", "--verdict-soft", "text"),
  pair("--warning", "--bg", "text"),
  pair("--error", "--bg", "text"),
  pair("--error", "--error-soft", "text"),
  pair("--border-control", "--bg", "ui"),
  pair("--border-control", "--surface-2", "ui"),
  pair("--focus", "--bg", "ui"),
];

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || !m[1]) throw new Error(`Invalid hex colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** WCAG 2.x contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
