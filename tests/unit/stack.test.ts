import { describe, expect, it } from "vitest";
import { projects, projectsBySkill } from "@/content/projects";
import { CATEGORY_LAYER, STACK_LAYERS, TOKEN_TO_SKILL } from "@/content/stack";
import { THEME_TOKENS, contrastRatio } from "@/lib/contrast";
import {
  buildProjectsBySkill,
  getStackItems,
  groupStackByLayer,
  normaliseStack,
} from "@/lib/stack";

describe("normaliseStack", () => {
  it("resolves every project tech token (67 across 11 projects)", () => {
    const tokens = projects.flatMap((p) => p.tech);
    expect(tokens).toHaveLength(67);
    for (const token of tokens) {
      expect(() => normaliseStack(token), token).not.toThrow();
    }
    const ids = new Set(getStackItems().map((i) => i.id));
    for (const p of projects)
      for (const id of p.stack) expect(ids.has(id), `${p.slug}:${id}`).toBe(true);
  });

  it("throws on an unknown token", () => {
    expect(() => normaliseStack("Next.js | Fortran")).toThrow(/Fortran/);
    expect(() => normaliseStack("Next.js | ")).not.toThrow();
  });

  it("splits on ' | ' only, never on '/'", () => {
    expect(normaliseStack("bKash / Nagad")).toEqual({
      tech: ["bKash / Nagad"],
      stack: ["bkash-nagad"],
    });
    expect(normaliseStack("i18n (EN / BN)")).toEqual({
      tech: ["i18n (EN / BN)"],
      stack: ["i18n"],
    });
    expect(normaliseStack("i18n (EN / DE) | i18n | i18n (EN / BN)").stack).toEqual(["i18n"]);
  });

  it("matches case-insensitively after trying exact", () => {
    expect(normaliseStack("next.js | POSTGRESQL").stack).toEqual(["nextjs", "postgresql"]);
  });

  it("skips null-mapped tokens in stack but keeps them in tech", () => {
    expect(normaliseStack("WordPress | Custom Theme | CSS")).toEqual({
      tech: ["WordPress", "Custom Theme", "CSS"],
      stack: ["wordpress", "css3"],
    });
  });

  it("de-duplicates in first-seen order", () => {
    expect(normaliseStack("ASP.NET MVC 5 | Razor | Bootstrap").stack).toEqual([
      "aspnet-mvc",
      "bootstrap",
    ]);
  });

  it("does not resolve object prototype keys", () => {
    expect(() => normaliseStack("constructor")).toThrow();
    expect(() => normaliseStack("toString")).toThrow();
  });

  it("derives project.stack from tech (never hand-typed)", () => {
    for (const p of projects) expect(p.stack).toEqual(normaliseStack(p.tech.join(" | ")).stack);
  });
});

describe("projectsBySkill", () => {
  it("nextjs -> 5 projects", () => {
    expect(projectsBySkill.nextjs).toEqual([
      "enjoying-mock",
      "moneypilot",
      "sunnah-cure",
      "pharma-nest-bd",
      "esmo-bd-group",
    ]);
  });

  it("zod -> enjoying-mock, pharma-nest-bd", () => {
    expect(projectsBySkill.zod).toEqual(["enjoying-mock", "pharma-nest-bd"]);
  });

  it("buildProjectsBySkill is pure over its input", () => {
    expect(
      buildProjectsBySkill([
        { slug: "a", stack: ["x", "y"] },
        { slug: "b", stack: ["y"] },
      ]),
    ).toEqual({ x: ["a"], y: ["a", "b"] });
  });
});

describe("stack items and layers", () => {
  const items = getStackItems();

  it("has 78 items: 70 skills then 8 extras", () => {
    expect(items).toHaveLength(78);
    expect(items.filter((i) => i.extra)).toHaveLength(8);
    expect(items.slice(70).every((i) => i.extra === true)).toBe(true);
    expect(items.slice(70).map((i) => i.id)).toEqual([
      "vite",
      "html2canvas",
      "jquery",
      "apexcharts",
      "stripe",
      "bkash-nagad",
      "liquid",
      "wpforms",
    ]);
  });

  it("layers are in request-path order and every item has a known layer", () => {
    expect(STACK_LAYERS.map((l) => l.id)).toEqual([
      "client",
      "server",
      "data",
      "platform",
      "quality",
      "foundation",
    ]);
    expect(STACK_LAYERS.map((l) => l.order)).toEqual([1, 2, 3, 4, 5, 6]);
    const known = new Set(STACK_LAYERS.map((l) => l.id));
    for (const i of items) expect(known.has(i.layer), i.id).toBe(true);
    expect(Object.keys(CATEGORY_LAYER)).toHaveLength(9);
  });

  it("applies category defaults with the Zod exception", () => {
    const layer = (id: string) => items.find((i) => i.id === id)?.layer;
    expect(layer("typescript")).toBe("foundation");
    expect(layer("react")).toBe("client");
    expect(layer("zod")).toBe("server");
    expect(layer("django")).toBe("server");
    expect(layer("neon")).toBe("data");
    expect(layer("vercel")).toBe("platform");
    expect(layer("git")).toBe("platform");
    expect(layer("playwright")).toBe("quality");
    expect(layer("algorithms")).toBe("foundation");
    expect(layer("leadership")).toBe("foundation");
    expect(layer("stripe")).toBe("server");
    expect(layer("vite")).toBe("client");
    expect(layer("wpforms")).toBe("platform");
  });

  it("every TOKEN_TO_SKILL target is a stack item", () => {
    const ids = new Set(items.map((i) => i.id));
    for (const [token, id] of Object.entries(TOKEN_TO_SKILL)) {
      if (id !== null) expect(ids.has(id), token).toBe(true);
    }
  });
});

describe("groupStackByLayer", () => {
  const groups = groupStackByLayer();

  it("returns the six layers in request-path order holding all 78 items once", () => {
    expect(groups.map((g) => g.layer.label)).toEqual([
      "Interface",
      "Application & API",
      "Data",
      "Platform & delivery",
      "Quality (cross-cutting)",
      "Foundations",
    ]);
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toHaveLength(78);
    expect(new Set(ids).size).toBe(78);
    expect(groups.map((g) => g.items.length)).toEqual([21, 11, 7, 15, 4, 20]);
  });

  it("keeps every item in its own layer", () => {
    for (const g of groups) for (const i of g.items) expect(i.layer).toBe(g.layer.id);
  });

  it("places extras with the layer's first category and never starts a group on them", () => {
    const platform = groups.find((g) => g.layer.id === "platform")!.items.map((i) => i.id);
    expect(platform.indexOf("liquid")).toBe(platform.indexOf("wordpress") + 1);
    expect(platform.indexOf("wpforms")).toBe(platform.indexOf("liquid") + 1);
    for (const g of groups) for (const i of g.items) if (i.extra) expect(i.groupStart).toBe(false);
  });

  it("starts a group where the skills.ts category changes (Foundations: 3 groups)", () => {
    const foundation = groups.find((g) => g.layer.id === "foundation")!.items;
    expect(foundation.filter((i) => i.groupStart).map((i) => i.id)).toEqual([
      "data-structures",
      "problem-solving",
    ]);
    const server = groups.find((g) => g.layer.id === "server")!.items;
    expect(server[0]!.id).toBe("zod");
    expect(server.some((i) => i.groupStart)).toBe(false);
  });
});

describe("skill highlight contrast (spec 8.4)", () => {
  // Dimmed project cards keep their text colours (only the screenshot and chrome recede), so the
  // text tokens must hold 4.5:1 on the card surfaces in both themes.
  for (const theme of ["dark", "light"] as const) {
    it(`${theme}: text-1 and text-2 on the card surfaces are >= 4.5:1`, () => {
      const t = THEME_TOKENS[theme];
      for (const fg of ["--text-1", "--text-2"] as const)
        for (const bg of ["--surface-1", "--surface-2"] as const)
          expect(contrastRatio(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    });
  }
});
