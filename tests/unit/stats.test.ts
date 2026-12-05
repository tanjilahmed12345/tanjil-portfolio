import { describe, expect, it } from "vitest";
import { about } from "@/content/about";
import { parseStat } from "@/lib/stats";

describe("parseStat", () => {
  it("parses the spec examples", () => {
    expect(parseStat("2,000+")).toEqual({ value: 2000, prefix: "", suffix: "+" });
    expect(parseStat("2+")).toEqual({ value: 2, prefix: "", suffix: "+" });
    expect(parseStat("11")).toEqual({ value: 11, prefix: "", suffix: "" });
    expect(parseStat("2")).toEqual({ value: 2, prefix: "", suffix: "" });
  });

  it("keeps prefixes and decimals and trims whitespace", () => {
    expect(parseStat("$1,250.5k")).toEqual({ value: 1250.5, prefix: "$", suffix: "k" });
    expect(parseStat(" 40 ")).toEqual({ value: 40, prefix: "", suffix: "" });
  });

  it("returns null when there is no number", () => {
    expect(parseStat("")).toBeNull();
    expect(parseStat("n/a")).toBeNull();
  });

  it("parses every About stat", () => {
    expect(about.stats.map((s) => parseStat(s.value)?.value)).toEqual([2, 11, 2000, 2]);
  });
});
