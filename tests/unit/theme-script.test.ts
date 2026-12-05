import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  BOOT_FAILSAFE_MS,
  REVEAL_FAILSAFE_MS,
  THEME_COLORS,
  THEME_SCRIPT,
} from "@/lib/theme-script";

interface Meta {
  attrs: Record<string, string>;
  setAttribute: (k: string, v: string) => void;
}

interface Timer {
  ms: number;
  fn: () => void;
}

interface Harness {
  attrs: Record<string, string>;
  timers: Timer[];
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
    documentElement: {
      setAttribute: (k: string, v: string) => (attrs[k] = v),
      removeAttribute: (k: string) => void delete attrs[k],
      hasAttribute: (k: string) => k in attrs,
    },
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
interface BootEnv {
  /** sessionStorage["boot-seen"] value, or "throws" for blocked storage. */
  seen?: "1" | "throws";
  hash?: string;
  reduced?: boolean;
  matchMediaThrows?: boolean;
  /** performance.now() when the script runs (ms since navigation start). */
  elapsed?: number;
}

function run(
  storage: "empty" | "dark" | "light" | "invalid" | "throwing-getter" | "throwing-read",
  existingMeta = false,
  boot: BootEnv = {},
) {
  const attrs: Record<string, string> = {};
  const { doc, metas } = makeDocument(attrs, existingMeta);
  const timers: Timer[] = [];
  const sandbox: Record<string, unknown> = {
    document: doc,
    location: { hash: boot.hash ?? "" },
    performance: { now: () => boot.elapsed ?? 0 },
    setTimeout: (fn: () => void, ms: number) => void timers.push({ fn, ms }),
    sessionStorage:
      boot.seen === "throws"
        ? {
            getItem() {
              throw new Error("SecurityError");
            },
          }
        : { getItem: (k: string) => (k === "boot-seen" ? (boot.seen ?? null) : null) },
    matchMedia: (q: string) => {
      if (boot.matchMediaThrows) throw new Error("unsupported");
      return { matches: boot.reduced === true && q.includes("prefers-reduced-motion") };
    },
  };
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
  const result: Harness = { attrs, timers, metas, themeColor: metas[0]?.attrs.content ?? null };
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

  it("stays under 1000 bytes (cap raised from 500 for the boot condition and failsafes)", () => {
    expect(Buffer.byteLength(THEME_SCRIPT)).toBeLessThan(1000);
  });
});

describe("boot condition", () => {
  it("sets data-boot=1 with empty sessionStorage, no hash and motion allowed", () => {
    expect(run("empty").attrs["data-boot"]).toBe("1");
  });

  it("does not boot when boot-seen is set", () => {
    expect(run("empty", false, { seen: "1" }).attrs["data-boot"]).toBeUndefined();
  });

  it("does not boot when the URL has a hash", () => {
    expect(run("empty", false, { hash: "#about" }).attrs["data-boot"]).toBeUndefined();
  });

  it("does not boot under prefers-reduced-motion", () => {
    expect(run("empty", false, { reduced: true }).attrs["data-boot"]).toBeUndefined();
  });

  it("treats blocked sessionStorage as already seen", () => {
    expect(run("empty", false, { seen: "throws" }).attrs["data-boot"]).toBeUndefined();
  });

  it("does not boot when matchMedia throws, and never throws itself", () => {
    expect(() => run("empty", false, { matchMediaThrows: true })).not.toThrow();
    expect(run("empty", false, { matchMediaThrows: true }).attrs["data-boot"]).toBeUndefined();
  });

  it("keeps theme and data-js when the boot check fails", () => {
    const r = run("light", false, { seen: "throws" });
    expect(r.attrs["data-theme"]).toBe("light");
    expect(r.attrs["data-js"]).toBe("1");
    expect(r.themeColor).toBe(THEME_COLORS.light);
  });
});

describe("failsafe timers", () => {
  it("arms exactly the boot (2500ms) and reveal (3000ms) timers", () => {
    const r = run("empty");
    expect(r.timers.map((t) => t.ms)).toEqual([BOOT_FAILSAFE_MS, REVEAL_FAILSAFE_MS]);
    expect(BOOT_FAILSAFE_MS).toBe(2500);
    expect(REVEAL_FAILSAFE_MS).toBe(3000);
  });

  it("measures both deadlines from navigation start, not from script execution", () => {
    const r = run("empty", false, { elapsed: 180 });
    expect(r.timers.map((t) => t.ms)).toEqual([BOOT_FAILSAFE_MS - 180, REVEAL_FAILSAFE_MS - 180]);
  });

  it("without hydration: drops data-boot at the boot deadline and forces reveal-all at the reveal deadline", () => {
    const r = run("empty");
    expect(r.attrs["data-boot"]).toBe("1");
    r.timers[0]?.fn();
    expect(r.attrs["data-boot"]).toBeUndefined();
    expect(r.attrs["data-reveal-all"]).toBeUndefined();
    r.timers[1]?.fn();
    expect(r.attrs["data-reveal-all"]).toBe("");
  });

  it("after hydration both failsafes are no-ops", () => {
    const r = run("empty");
    r.attrs["data-hydrated"] = "";
    r.timers.forEach((t) => t.fn());
    expect(r.attrs["data-boot"]).toBe("1");
    expect(r.attrs["data-reveal-all"]).toBeUndefined();
  });
});
