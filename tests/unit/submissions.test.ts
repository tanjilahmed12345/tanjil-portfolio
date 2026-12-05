import { describe, expect, it } from "vitest";
import { projects } from "@/content/projects";
import { buildSubmissionRows, ordinal } from "@/lib/submissions";
import { getStackItems } from "@/lib/stack";

const items = [
  { id: "react", name: "React", layer: "client" as const },
  { id: "typescript", name: "TypeScript", layer: "foundation" as const },
  { id: "nextjs", name: "Next.js", layer: "client" as const },
];

describe("buildSubmissionRows", () => {
  it("prefers the first foundation skill, else the first stack item, else the first tech token", () => {
    const base = { slug: "a", name: "A", category: "personal" as const };
    const rows = buildSubmissionRows(
      [
        { ...base, stack: ["react", "typescript"], tech: ["React", "TypeScript"] },
        { ...base, slug: "b", stack: ["nextjs", "react"], tech: ["Next.js", "React"] },
        { ...base, slug: "c", stack: [], tech: ["Custom Theme"] },
      ],
      items,
    );
    expect(rows.map((r) => r.primaryTech)).toEqual(["TypeScript", "Next.js", "Custom Theme"]);
  });

  it("returns every real project in data order with no extra fields", () => {
    const rows = buildSubmissionRows(projects, getStackItems());
    expect(rows.map((r) => r.slug)).toEqual(projects.map((p) => p.slug));
    expect(rows).toHaveLength(11);
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(["category", "name", "primaryTech", "slug"]);
      expect(row.primaryTech).not.toBe("");
    }
  });
});

describe("ordinal", () => {
  it("zero-pads to two digits", () => {
    expect(ordinal(0)).toBe("#01");
    expect(ordinal(10)).toBe("#11");
  });
});
