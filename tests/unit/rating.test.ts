import { describe, expect, it } from "vitest";
import liveJson from "@/content/codeforces-rating.json";
import seedJson from "../fixtures/codeforces-rating.seed.json";
import type { RatingChange, RatingSnapshot } from "@/content/types";
import {
  RANK_BANDS,
  bandsInDomain,
  buildSeries,
  nearestPoint,
  projectPath,
  projectPoints,
  rankFor,
  validateSnapshot,
  yearSummary,
} from "@/lib/rating";

// Exact numeric assertions run against the frozen seed fixture (a byte copy of the snapshot as of
// the T2 build). `npm run cf:update` rewrites the live snapshot, so the live file only gets
// invariant checks.
const snapshot = validateSnapshot(seedJson);
const series = buildSeries(snapshot);
const live = validateSnapshot(liveJson);

function change(t: number, oldRating: number, newRating: number, contestId = t): RatingChange {
  return { contestId, contestName: `C${contestId}`, rank: 1, t, oldRating, newRating };
}
function snap(contests: RatingChange[]): RatingSnapshot {
  return {
    handle: "h",
    fetchedAt: "2026-01-01T00:00:00.000Z",
    rank: "expert",
    maxRank: "expert",
    rating: 1,
    maxRating: 1,
    contests,
  };
}

describe("live Codeforces snapshot (invariants only)", () => {
  const liveSeries = buildSeries(live);
  const liveRows = yearSummary(liveSeries.points);

  it("passes validateSnapshot and has at least as many contests as the seed", () => {
    expect(live.handle).toBe("tanjil-ahmed");
    expect(live.contests.length).toBeGreaterThanOrEqual(snapshot.contests.length);
    expect(Number.isNaN(Date.parse(live.fetchedAt))).toBe(false);
  });

  it("buildSeries yields one point per contest and a consistent rating and max", () => {
    expect(liveSeries.points).toHaveLength(live.contests.length);
    expect(live.rating).toBe(live.contests.at(-1)?.newRating);
    expect(live.maxRating).toBeGreaterThanOrEqual(liveSeries.max);
    expect(liveSeries.points[liveSeries.peakIndex]?.rating).toBe(liveSeries.max);
  });

  it("yearSummary counts sum to the contest count and years ascend", () => {
    expect(liveRows.reduce((sum, r) => sum + r.contests, 0)).toBe(live.contests.length);
    for (let i = 1; i < liveRows.length; i++) {
      expect(liveRows[i]!.year).toBeGreaterThan(liveRows[i - 1]!.year);
    }
  });

  it("projectPath has contests.length - 1 line segments", () => {
    const d = projectPath(liveSeries.points, 960, 360, 10, liveSeries.domain);
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/L/g)).toHaveLength(live.contests.length - 1);
    expect(d).not.toMatch(/NaN|Infinity/);
  });
});

describe("seed Codeforces snapshot fixture", () => {
  it("matches the observed seed values", () => {
    expect(snapshot.handle).toBe("tanjil-ahmed");
    expect(snapshot.contests).toHaveLength(247);
    expect(snapshot.contests[0]?.newRating).toBe(1398);
    expect(snapshot.contests.at(-1)?.newRating).toBe(1678);
    expect(snapshot.maxRating).toBe(1678);
    expect(snapshot.rank).toBe("expert");
    expect(snapshot.maxRank).toBe("expert");
    expect(Number.isNaN(Date.parse(snapshot.fetchedAt))).toBe(false);
  });

  it("limits contests to the six RatingChange fields", () => {
    for (const c of snapshot.contests) {
      expect(Object.keys(c).sort()).toEqual(
        ["contestId", "contestName", "newRating", "oldRating", "rank", "t"].sort(),
      );
    }
  });
});

describe("validateSnapshot", () => {
  const good = () => snap([change(100, 0, 1400), change(200, 1400, 1500)]);

  it("accepts a valid snapshot and returns it", () => {
    const s = good();
    expect(validateSnapshot(s)).toBe(s);
  });

  it("allows equal consecutive times (non-decreasing)", () => {
    expect(() =>
      validateSnapshot(snap([change(100, 0, 1400, 1), change(100, 1400, 1500, 2)])),
    ).not.toThrow();
  });

  it("rejects an empty contests array", () => {
    expect(() => validateSnapshot({ ...good(), contests: [] })).toThrow(/non-empty/);
  });

  it("rejects decreasing times", () => {
    expect(() =>
      validateSnapshot(snap([change(200, 0, 1400, 1), change(100, 1400, 1500, 2)])),
    ).toThrow(/decrease/);
  });

  it("rejects missing top-level keys", () => {
    for (const key of [
      "handle",
      "fetchedAt",
      "rank",
      "maxRank",
      "rating",
      "maxRating",
      "contests",
    ]) {
      const broken: Record<string, unknown> = { ...good() };
      delete broken[key];
      expect(() => validateSnapshot(broken), key).toThrow(new RegExp(key));
    }
  });

  it("rejects missing or non-finite contest fields", () => {
    for (const key of ["contestId", "rank", "t", "oldRating", "newRating"]) {
      const broken: Record<string, unknown> = { ...change(100, 0, 1400) };
      delete broken[key];
      expect(() => validateSnapshot({ ...good(), contests: [broken] }), key).toThrow(
        new RegExp(key),
      );
    }
    expect(() =>
      validateSnapshot({ ...good(), contests: [{ ...change(1, 0, 1), newRating: Infinity }] }),
    ).toThrow(/newRating/);
    expect(() =>
      validateSnapshot({ ...good(), contests: [{ ...change(1, 0, 1), contestName: "" }] }),
    ).toThrow(/contestName/);
  });

  it("rejects non-objects", () => {
    for (const bad of [null, undefined, 5, "x", [], { contests: "no" }]) {
      expect(() => validateSnapshot(bad)).toThrow();
    }
  });
});

describe("buildSeries", () => {
  it("covers the committed data: min 662, max 1678, domain [600, 1800]", () => {
    expect(series.points).toHaveLength(247);
    expect(series.min).toBe(662);
    expect(series.max).toBe(1678);
    expect(series.domain).toEqual([600, 1800]);
    expect(series.points[series.peakIndex]?.rating).toBe(1678);
    expect(series.points[0]).toMatchObject({ i: 0, rating: 1398, oldRating: 0, delta: 1398 });
  });

  it("uses the last occurrence of the max for peakIndex", () => {
    const s = buildSeries(snap([change(1, 0, 1500), change(2, 1500, 1400), change(3, 1400, 1500)]));
    expect(s.peakIndex).toBe(2);
    expect(s.points.map((p) => p.delta)).toEqual([1500, -100, 100]);
  });

  it("rounds the domain out to whole hundreds", () => {
    expect(buildSeries(snap([change(1, 0, 1000), change(2, 1000, 1250)])).domain).toEqual([
      900, 1400,
    ]);
  });
});

describe("rank bands", () => {
  it("lists the Codeforces thresholds", () => {
    expect(RANK_BANDS.map((b) => [b.label, b.from])).toEqual([
      ["Newbie", 0],
      ["Pupil", 1200],
      ["Specialist", 1400],
      ["Expert", 1600],
      ["Candidate Master", 1900],
      ["Master", 2100],
      ["International Master", 2300],
      ["Grandmaster", 2400],
      ["International Grandmaster", 2600],
      ["Legendary Grandmaster", 3000],
    ]);
  });

  it("rankFor is inclusive at the lower bound", () => {
    expect(rankFor(1199).label).toBe("Newbie");
    expect(rankFor(1200).label).toBe("Pupil");
    expect(rankFor(1399).label).toBe("Pupil");
    expect(rankFor(1400).label).toBe("Specialist");
    expect(rankFor(1678).label).toBe("Expert");
    expect(rankFor(1899).label).toBe("Expert");
    expect(rankFor(1900).label).toBe("Candidate Master");
    expect(rankFor(3000).label).toBe("Legendary Grandmaster");
    expect(rankFor(4500).label).toBe("Legendary Grandmaster");
    expect(rankFor(-5).label).toBe("Newbie");
  });

  it("bandsInDomain returns the intersecting bands clipped to the domain", () => {
    const bands = bandsInDomain([600, 1800]);
    expect(bands.map((b) => [b.label, b.from, b.to])).toEqual([
      ["Newbie", 600, 1200],
      ["Pupil", 1200, 1400],
      ["Specialist", 1400, 1600],
      ["Expert", 1600, 1800],
    ]);
    expect(bandsInDomain([1900, 2100]).map((b) => b.label)).toEqual(["Candidate Master"]);
  });
});

describe("projection", () => {
  const W = 960;
  const H = 360;
  const PAD = { top: 20, right: 24, bottom: 36, left: 48 };
  const projected = projectPoints(series.points, W, H, PAD, series.domain);

  it("x is proportional to time and spans the plot", () => {
    expect(projected[0]?.x).toBe(PAD.left);
    expect(projected.at(-1)?.x).toBe(W - PAD.right);
    const first = series.points[0]!;
    const last = series.points.at(-1)!;
    const mid = projected.find((p) => p.i === 100)!;
    const expected =
      PAD.left + ((mid.t - first.t) / (last.t - first.t)) * (W - PAD.left - PAD.right);
    expect(mid.x).toBeCloseTo(expected, 1);
    for (let i = 1; i < projected.length; i++) {
      expect(projected[i]!.x).toBeGreaterThanOrEqual(projected[i - 1]!.x);
    }
  });

  it("y maps the domain onto the plot height (high rating = small y)", () => {
    const top = projectPoints(
      [{ ...series.points[0]!, rating: 1800 }],
      W,
      H,
      PAD,
      series.domain,
    )[0]!;
    const bottom = projectPoints(
      [{ ...series.points[0]!, rating: 600 }],
      W,
      H,
      PAD,
      series.domain,
    )[0]!;
    expect(top.y).toBe(PAD.top);
    expect(bottom.y).toBe(H - PAD.bottom);
  });

  it("accepts a numeric pad and defaults the domain from the points", () => {
    const a = projectPoints(series.points, W, H, 10);
    expect(a[0]?.x).toBe(10);
    expect(a.at(-1)?.x).toBe(W - 10);
    expect(projectPoints(series.points, W, H, 10).map((p) => p.y)).toEqual(
      projectPoints(series.points, W, H, 10, series.domain).map((p) => p.y),
    );
  });

  it("projectPath is one M then straight L segments", () => {
    const d = projectPath(series.points, W, H, PAD, series.domain);
    expect(d.startsWith(`M${PAD.left} `)).toBe(true);
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/L/g)).toHaveLength(246);
    expect(d).not.toMatch(/NaN|Infinity/);
    expect(projectPath([], W, H, PAD)).toBe("");
  });

  it("a single point does not produce NaN", () => {
    const one = projectPoints([series.points[0]!], W, H, PAD)[0]!;
    expect(Number.isFinite(one.x) && Number.isFinite(one.y)).toBe(true);
  });

  it("nearestPoint binary-searches the projected x", () => {
    expect(nearestPoint(projected, -500)?.i).toBe(0);
    expect(nearestPoint(projected, 99999)?.i).toBe(246);
    for (const idx of [0, 1, 57, 123, 246]) {
      const p = projected[idx]!;
      expect(nearestPoint(projected, p.x)?.x).toBe(p.x);
    }
    const a = projected[10]!;
    const b = projected[11]!;
    const nearA = nearestPoint(projected, a.x + (b.x - a.x) * 0.4)!;
    expect(nearA.x).toBe(a.x);
    expect(nearestPoint(projected, Number.NaN)).toBeNull();
    expect(nearestPoint(projected, Number.POSITIVE_INFINITY)).toBeNull();
    expect(nearestPoint([], 5)).toBeNull();
  });
});

describe("yearSummary", () => {
  const rows = yearSummary(series.points);

  it("seed contest counts sum to 247 and years ascend", () => {
    expect(rows.reduce((sum, r) => sum + r.contests, 0)).toBe(247);
    for (let i = 1; i < rows.length; i++) expect(rows[i]!.year).toBeGreaterThan(rows[i - 1]!.year);
    expect(rows[0]?.year).toBe(2020);
    expect(rows.at(-1)?.year).toBe(2025);
  });

  it("first year starts at the first newRating (oldRating is 0); last year ends at 1678", () => {
    expect(rows[0]?.start).toBe(1398);
    expect(rows.at(-1)?.end).toBe(1678);
    expect(Math.max(...rows.map((r) => r.peak))).toBe(1678);
    for (const r of rows) expect(r.peak).toBeGreaterThanOrEqual(Math.max(r.start, r.end));
  });

  it("peak includes the year's start when the first contest loses rating", () => {
    const utc = (iso: string) => Date.parse(iso) / 1000;
    const r = yearSummary(
      buildSeries(
        snap([
          change(utc("2022-02-01T00:00:00Z"), 1500, 1400, 1),
          change(utc("2022-03-01T00:00:00Z"), 1400, 1450, 2),
        ]),
      ).points,
    );
    expect(r).toEqual([{ year: 2022, contests: 2, start: 1500, end: 1450, peak: 1500 }]);
  });

  it("groups by UTC year with start/end/peak", () => {
    const utc = (iso: string) => Date.parse(iso) / 1000;
    const r = yearSummary(
      buildSeries(
        snap([
          change(utc("2020-12-31T23:59:59Z"), 0, 1400, 1),
          change(utc("2021-01-01T00:00:00Z"), 1400, 1500, 2),
          change(utc("2021-06-01T00:00:00Z"), 1500, 1450, 3),
        ]),
      ).points,
    );
    expect(r).toEqual([
      { year: 2020, contests: 1, start: 1400, end: 1400, peak: 1400 },
      { year: 2021, contests: 2, start: 1400, end: 1450, peak: 1500 },
    ]);
  });
});
