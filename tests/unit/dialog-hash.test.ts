import { describe, expect, it } from "vitest";
import { projects } from "../../src/content/projects";
import {
  closeAction,
  closeArgs,
  needsScrollRestore,
  openArgs,
  parseProjectHash,
  projectHash,
  stepArgs,
  stepSlug,
} from "../../src/lib/dialog-hash";
import {
  displayHost,
  imageRatio,
  indexLabel,
  isTall,
  splitType,
  wideSlugs,
} from "../../src/lib/project-view";

const slugs = projects.map((p) => p.slug);

describe("parseProjectHash", () => {
  it("returns the slug for every real project", () => {
    for (const slug of slugs) expect(parseProjectHash(`#project-${slug}`, slugs)).toBe(slug);
  });
  it("ignores unknown slugs, other hashes, card ids and malformed escapes", () => {
    for (const hash of [
      "",
      "#",
      "#projects",
      "#project-",
      "#project-nope",
      "#project-moneypilot-card",
      "#Project-moneypilot",
      "#about",
      "#project-%E0%A4%A",
    ])
      expect(parseProjectHash(hash, slugs)).toBeNull();
  });
  it("decodes percent-escapes before matching", () => {
    expect(parseProjectHash("#project-money%70ilot", slugs)).toBe("moneypilot");
  });
});

describe("history args", () => {
  it("open pushes a tagged state and the project hash (never the section anchor)", () => {
    expect(openArgs("moneypilot")).toEqual([{ dialog: "moneypilot" }, "", "#project-moneypilot"]);
    expect(projectHash("x")).toBe("#project-x");
  });
  it("close args return to the section anchor with no state", () => {
    expect(closeArgs()).toEqual([null, "", "#projects"]);
  });
  it("close goes back only when the current entry is the one we pushed for that slug", () => {
    expect(closeAction({ dialog: "a" }, "a")).toBe("back");
    expect(closeAction({ dialog: "a" }, "b")).toBe("replace");
    expect(closeAction(null, "a")).toBe("replace");
    expect(closeAction(undefined, "a")).toBe("replace");
    expect(closeAction({ dialog: 3 }, "a")).toBe("replace");
  });
  it("prev/next keep a pushed entry tagged and never tag a deep-linked one", () => {
    expect(stepArgs({ dialog: "a" }, "b")).toEqual([{ dialog: "b" }, "", "#project-b"]);
    expect(stepArgs(null, "b")).toEqual([null, "", "#project-b"]);
  });
});

describe("needsScrollRestore", () => {
  it("is false when the open position is unknown", () => {
    expect(needsScrollRestore(null, { x: 0, y: 5000 })).toBe(false);
  });
  it("is false within the tolerance and true beyond it", () => {
    const saved = { x: 0, y: 2800 };
    expect(needsScrollRestore(saved, { x: 0, y: 2800 })).toBe(false);
    expect(needsScrollRestore(saved, { x: 0, y: 2801 })).toBe(false);
    expect(needsScrollRestore(saved, { x: 0, y: 2802 })).toBe(true);
    expect(needsScrollRestore(saved, { x: 0, y: 0 })).toBe(true);
    expect(needsScrollRestore(saved, { x: 3, y: 2800 })).toBe(true);
    expect(needsScrollRestore(saved, { x: 3, y: 2800 }, 4)).toBe(false);
  });
});

describe("stepSlug", () => {
  it("walks the full data order and wraps both ways", () => {
    expect(stepSlug(slugs, slugs[0]!, 1)).toBe(slugs[1]);
    expect(stepSlug(slugs, slugs[0]!, -1)).toBe(slugs[slugs.length - 1]);
    expect(stepSlug(slugs, slugs[slugs.length - 1]!, 1)).toBe(slugs[0]);
  });
  it("visits all 11 exactly once in 11 forward steps", () => {
    const seen: string[] = [];
    let current = slugs[0]!;
    for (let i = 0; i < slugs.length; i++) {
      seen.push(current);
      current = stepSlug(slugs, current, 1);
    }
    expect(seen).toEqual(slugs);
    expect(current).toBe(slugs[0]);
  });
  it("falls back to the first slug for an unknown current", () => {
    expect(stepSlug(slugs, "nope", 1)).toBe(slugs[0]);
  });
});

describe("project view helpers", () => {
  it("marks exactly the seven 1440x2600 captures as tall", () => {
    const tall = projects.filter((p) => isTall(p.image)).map((p) => p.slug);
    expect(tall).toEqual([
      "enjoying-mock",
      "sunnah-cure",
      "pharma-nest-bd",
      "esmo-bd-group",
      "netbios-tech",
      "onesuite",
      "dermaquest",
    ]);
    expect(imageRatio({ width: 1440, height: 2600 })).toBeCloseTo(1.8056, 3);
  });
  it("derives a display host", () => {
    expect(displayHost("https://enjoying-mock.vercel.app/")).toBe("enjoying-mock.vercel.app");
    expect(displayHost("https://www.example.com/a/b")).toBe("example.com");
    expect(displayHost("not a url")).toBe("not a url");
    for (const p of projects) expect(displayHost(p.deployedLink)).not.toMatch(/[/]|^www\./);
  });
  it("splits the project type at the first separator", () => {
    expect(splitType("Full Stack · IELTS Mock Test Platform")).toEqual([
      "Full Stack",
      " · IELTS Mock Test Platform",
    ]);
    expect(splitType("Solo")).toEqual(["Solo", ""]);
    expect(splitType("Client · USA · Shopify Storefront")[0]).toBe("Client");
    for (const p of projects) {
      const [head, rest] = splitType(p.projectType);
      expect(head + rest).toBe(p.projectType);
    }
  });
  it("labels C.01 to C.11 in data order", () => {
    expect(indexLabel(0)).toBe("C.01");
    expect(indexLabel(10)).toBe("C.11");
  });
  it("picks the wide card only for odd filter lists", () => {
    const wide = wideSlugs(projects, ["all", "personal", "client"]);
    expect(wide.all).toBe("dermaquest"); // 11 is odd
    expect(wide.personal).toBe("pharma-nest-bd"); // 5 is odd
    expect(wide.client).toBeNull(); // 6 is even
  });
});
