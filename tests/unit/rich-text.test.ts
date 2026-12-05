import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichText } from "@/components/ui/RichText";
import { ICON_MAP, SkillIcon } from "@/components/ui/SkillIcon";
import type { RichText as RichTextData } from "@/content/types";
import { richToPlain } from "@/lib/rich-text";

const sample: RichTextData = [
  "Qualified for the ",
  { text: "ICPC", mark: "title" },
  " in ",
  { text: "2023", mark: "figure" },
  " with ",
  { text: "grit", mark: "strong" },
  " & flair.",
];

describe("richToPlain", () => {
  it("joins segment text and drops marks", () => {
    expect(richToPlain(sample)).toBe("Qualified for the ICPC in 2023 with grit & flair.");
    expect(richToPlain([])).toBe("");
    expect(richToPlain(["only text"])).toBe("only text");
  });
});

describe("<RichText>", () => {
  const html = renderToStaticMarkup(createElement(RichText, { value: sample }));

  it("renders strong, figure and title marks with the spec hooks", () => {
    expect(html).toContain("<strong>grit</strong>");
    expect(html).toMatch(/<span class="mark-figure[^"]*">2023<\/span>/);
    expect(html).toMatch(/<span class="mark-title[^"]*">ICPC<\/span>/);
  });

  it("renders plain strings as text and escapes the ampersand once", () => {
    expect(html.startsWith("Qualified for the <span")).toBe(true);
    expect(html).toContain(" &amp; flair.");
    expect(html).not.toContain("&amp;amp;");
  });
});

describe("<SkillIcon>", () => {
  it("renders a decorative svg tinted by color", () => {
    const html = renderToStaticMarkup(createElement(SkillIcon, { icon: "zod-missing" }));
    expect(html).toBe("");
    const svg = renderToStaticMarkup(
      createElement(SkillIcon, { icon: "check-check", color: "#2563eb", size: 24 }),
    );
    expect(svg).toContain("<svg");
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('width="24"');
    expect(svg).toContain("#2563eb");
  });

  it("maps every key to a component", () => {
    for (const [key, Icon] of Object.entries(ICON_MAP)) {
      expect(Icon, key).toBeDefined();
    }
  });
});
