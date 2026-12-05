import { describe, expect, it } from "vitest";
import { experience } from "@/content/experience";
import { formatDuration } from "@/lib/duration";

describe("formatDuration", () => {
  it("formats the two experience ranges", () => {
    expect(formatDuration("Aug 2024 – Jul 2026")).toBe("2 yrs");
    expect(formatDuration("May 2024 – Jul 2024")).toBe("3 mos");
    expect(experience.map((e) => formatDuration(e.duration))).toEqual(["2 yrs", "3 mos"]);
  });

  it("counts both ends inclusively and pluralises", () => {
    expect(formatDuration("Jan 2024 – Jan 2024")).toBe("1 mo");
    expect(formatDuration("Jan 2024 – Dec 2024")).toBe("1 yr");
    expect(formatDuration("Jan 2024 – Feb 2025")).toBe("1 yr 2 mos");
    expect(formatDuration("Feb 2023 – Feb 2024")).toBe("1 yr 1 mo");
  });

  it("accepts hyphen and em dash separators and full month names", () => {
    expect(formatDuration("Mar 2022 - Jan 2023")).toBe("11 mos");
    expect(formatDuration("Mar 2022 — Jan 2023")).toBe("11 mos");
    expect(formatDuration("February 2023 – April 2023")).toBe("3 mos");
  });

  it("uses the injected `now` for Present", () => {
    // Inclusive-month rule: Mar 2024 .. Nov 2026 is 33 months, Dec 2026 is 34.
    expect(formatDuration("Mar 2024 – Present", new Date(2026, 10, 1))).toBe("2 yrs 9 mos");
    expect(formatDuration("Mar 2024 – Present", new Date(2026, 11, 1))).toBe("2 yrs 10 mos");
    expect(formatDuration("Mar 2024 – present", new Date(2024, 2, 15))).toBe("1 mo");
  });

  it("returns an empty string for junk, one-sided or reversed ranges", () => {
    expect(formatDuration("")).toBe("");
    expect(formatDuration("junk")).toBe("");
    expect(formatDuration("Aug 2024")).toBe("");
    expect(formatDuration("soon – later")).toBe("");
    expect(formatDuration("Aug 2024 – Jul 2023")).toBe("");
    expect(formatDuration("A – B – C")).toBe("");
  });

  it("returns an empty string for unknown month names instead of assuming January", () => {
    expect(formatDuration("Foo 2024 – Bar 2025")).toBe("");
    expect(formatDuration("Foo 2024 – Dec 2024")).toBe("");
    expect(formatDuration("Jan 2024 – Bar 2025")).toBe("");
  });
});
