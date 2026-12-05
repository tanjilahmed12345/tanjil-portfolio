import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { THEME_COLORS, THEME_SCRIPT } from "@/lib/theme-script";

interface Meta {
  attrs: Record<string, string>;
  setAttribute: (k: string, v: string) => void;
}

interface Harness {
  attrs: Record<string, string>;
  /** Every theme-color meta in the stubbed head, in order. */
  metas: Meta[];
  themeColor: string | null;
}

function makeMeta(initial: Record<string, string> = {}): Meta {
  const attrs: Record<string, string> = { ...initial };
  return { attrs, setAttribute: (k, v) => (attrs[k] = v) };
}

/**
 * Stubbed document with a head that holds meta nodes. `existing` pre-populates one theme-color
 * meta; otherwise the script must create it.
 */
function makeDocument(attrs: Record<string, string>, existing: boolean) {
  const metas: Meta[] = existing ? [makeMeta({ name: "theme-color", content: "#0B0B0C" })] : [];
  const doc = {
    documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) },
    head: { appendChild: (m: Meta) => void metas.push(m) },
    createElement: () => makeMeta(),
    querySelector: (sel: string) =>
      sel === 'meta[name="theme-color"]'
        ? (metas.find((m) => m.attrs.name === "theme-color") ?? null)
        : null,
  };
  return { doc, metas };
}

/** Run the inline script against a stubbed document and a configurable localStorage. */
function run(
  storage: "empty" | "dark" | "light" | "invalid" | "throwing-getter" | "throwing-read",
  existingMeta = false,
) {
  const attrs: Record<string, string> = {};
  const { doc, metas } = makeDocument(attrs, existingMeta);
  const sandbox: Record<string, unknown> = { document: doc };
  if (storage === "throwing-getter") {
    // Blocked storage in some browsers throws on property access itself.
    Object.defineProperty(sandbox, "localStorage", {
      get() {
        throw new Error("SecurityError");
      },
    });
  } else if (storage === "throwing-read") {
    sandbox.localStorage = {
      getItem() {
        throw new Error("SecurityError");
      },
    };
  } else {
    const value = storage === "empty" ? null : storage === "invalid" ? "purple" : storage;
    sandbox.localStorage = { getItem: (k: string) => (k === "theme" ? value : null) };
  }
  runInNewContext(THEME_SCRIPT, sandbox);
  const result: Harness = { attrs, metas, themeColor: metas[0]?.attrs.content ?? null };
  return result;
}

describe("theme script", () => {
  it("defaults to dark with empty storage", () => {
    const r = run("empty");
    expect(r.attrs["data-theme"]).toBe("dark");
    expect(r.themeColor).toBe(THEME_COLORS.dark);
  });

  it("honours a stored light theme and updates theme-color", () => {
    const r = run("light");
    expect(r.attrs["data-theme"]).toBe("light");
    expect(r.themeColor).toBe(THEME_COLORS.light);
  });

  it("honours a stored dark theme", () => {
    expect(run("dark").attrs["data-theme"]).toBe("dark");
  });

  it("ignores unknown stored values", () => {
    expect(run("invalid").attrs["data-theme"]).toBe("dark");
  });

  it("falls back to dark when storage access throws", () => {
    expect(run("throwing-getter").attrs["data-theme"]).toBe("dark");
    expect(run("throwing-read").attrs["data-theme"]).toBe("dark");
  });

  it('sets data-js="1" in every case, including blocked storage', () => {
    for (const s of ["empty", "light", "throwing-getter"] as const) {
      expect(run(s).attrs["data-js"]).toBe("1");
    }
  });

  it("creates exactly one theme-color meta when none exists", () => {
    const r = run("light");
    expect(r.metas).toHaveLength(1);
    expect(r.metas[0]?.attrs.name).toBe("theme-color");
    expect(r.themeColor).toBe(THEME_COLORS.light);
  });

  it("reuses an existing theme-color meta instead of adding a second", () => {
    const r = run("light", true);
    expect(r.metas).toHaveLength(1);
    expect(r.themeColor).toBe(THEME_COLORS.light);
  });

  it("sets the dark theme-color when storage throws", () => {
    for (const s of ["throwing-getter", "throwing-read"] as const) {
      const r = run(s);
      expect(r.metas).toHaveLength(1);
      expect(r.themeColor).toBe(THEME_COLORS.dark);
    }
  });

  it("stays under 500 bytes", () => {
    expect(Buffer.byteLength(THEME_SCRIPT)).toBeLessThan(500);
  });
});
