import type { RatingChange, RatingSnapshot } from "@/content/types";

const SNAPSHOT_KEYS = [
  "handle",
  "fetchedAt",
  "rank",
  "maxRank",
  "rating",
  "maxRating",
  "contests",
] as const;
const CONTEST_NUMBER_KEYS = ["contestId", "rank", "t", "oldRating", "newRating"] as const;

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const isFiniteNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/**
 * Validates an unknown value (the parsed snapshot JSON) and returns it typed. Throws on a missing
 * key, a wrong type, an empty `contests` array, a non-finite number, or contest times that go
 * backwards. This is the build-time safety net for a missing or malformed snapshot.
 */
export function validateSnapshot(x: unknown): RatingSnapshot {
  if (!isRecord(x)) throw new Error("snapshot: expected an object");
  for (const key of SNAPSHOT_KEYS) {
    if (!(key in x) || x[key] === undefined || x[key] === null) {
      throw new Error(`snapshot: missing key "${key}"`);
    }
  }
  for (const key of ["handle", "fetchedAt", "rank", "maxRank"] as const) {
    if (typeof x[key] !== "string" || x[key] === "") {
      throw new Error(`snapshot: "${key}" must be a non-empty string`);
    }
  }
  for (const key of ["rating", "maxRating"] as const) {
    if (!isFiniteNumber(x[key])) throw new Error(`snapshot: "${key}" must be a finite number`);
  }
  const contests = x.contests;
  if (!Array.isArray(contests) || contests.length === 0) {
    throw new Error("snapshot: contests must be a non-empty array");
  }
  contests.forEach((c: unknown, index) => {
    if (!isRecord(c)) throw new Error(`snapshot: contest #${index + 1} is not an object`);
    if (typeof c.contestName !== "string" || c.contestName === "") {
      throw new Error(`snapshot: contest #${index + 1} is missing "contestName"`);
    }
    for (const key of CONTEST_NUMBER_KEYS) {
      if (!isFiniteNumber(c[key])) {
        throw new Error(`snapshot: contest #${index + 1} has an invalid "${key}"`);
      }
    }
    const previous: unknown = contests[index - 1];
    if (index > 0 && isRecord(previous) && (c.t as number) < (previous.t as number)) {
      throw new Error(`snapshot: contest times decrease at index ${index}`);
    }
  });
  return x as unknown as RatingSnapshot;
}

export interface SeriesPoint {
  i: number;
  t: number;
  rating: number;
  oldRating: number;
  delta: number;
  contestName: string;
  contestId: number;
  rank: number;
}

export interface Series {
  points: SeriesPoint[];
  min: number;
  max: number;
  /** Last occurrence of the max rating. */
  peakIndex: number;
  domain: [number, number];
}

/** Y-axis domain, rounded out to whole hundreds: [floor((min-50)/100)*100, ceil((max+100)/100)*100]. */
export function ratingDomain(min: number, max: number): [number, number] {
  return [Math.floor((min - 50) / 100) * 100, Math.ceil((max + 100) / 100) * 100];
}

export function buildSeries(s: RatingSnapshot): Series {
  const points: SeriesPoint[] = s.contests.map((c: RatingChange, i) => ({
    i,
    t: c.t,
    rating: c.newRating,
    oldRating: c.oldRating,
    delta: c.newRating - c.oldRating,
    contestName: c.contestName,
    contestId: c.contestId,
    rank: c.rank,
  }));
  let min = Infinity;
  let max = -Infinity;
  let peakIndex = 0;
  for (const p of points) {
    if (p.rating < min) min = p.rating;
    if (p.rating >= max) {
      max = p.rating;
      peakIndex = p.i;
    }
  }
  return { points, min, max, peakIndex, domain: ratingDomain(min, max) };
}

export interface RankBand {
  id: string;
  label: string;
  /** Inclusive lower bound. */
  from: number;
  /** Exclusive upper bound. */
  to: number;
}

/**
 * Codeforces rank thresholds. `to` is exclusive. The first and last bands use finite bounds (0 and
 * 4000) so the table stays JSON-serialisable for client props; `rankFor` is unbounded either way.
 */
export const RANK_BANDS: readonly RankBand[] = [
  { id: "newbie", label: "Newbie", from: 0, to: 1200 },
  { id: "pupil", label: "Pupil", from: 1200, to: 1400 },
  { id: "specialist", label: "Specialist", from: 1400, to: 1600 },
  { id: "expert", label: "Expert", from: 1600, to: 1900 },
  { id: "candidate-master", label: "Candidate Master", from: 1900, to: 2100 },
  { id: "master", label: "Master", from: 2100, to: 2300 },
  { id: "international-master", label: "International Master", from: 2300, to: 2400 },
  { id: "grandmaster", label: "Grandmaster", from: 2400, to: 2600 },
  { id: "international-grandmaster", label: "International Grandmaster", from: 2600, to: 3000 },
  { id: "legendary-grandmaster", label: "Legendary Grandmaster", from: 3000, to: 4000 },
];

export function rankFor(rating: number): RankBand {
  let found = RANK_BANDS[0] as RankBand;
  for (const band of RANK_BANDS) if (rating >= band.from) found = band;
  return found;
}

/** Bands that intersect `domain`, clipped to it. */
export function bandsInDomain(domain: readonly [number, number]): RankBand[] {
  const [lo, hi] = domain;
  return RANK_BANDS.filter((b) => b.to > lo && b.from < hi).map((b) => ({
    ...b,
    from: Math.max(b.from, lo),
    to: Math.min(b.to, hi),
  }));
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface ProjectedPoint extends SeriesPoint {
  x: number;
  y: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Position of `t` within [t0, t1] as 0..1. A zero-length span (one contest) maps to 0, never NaN. */
export function timeFraction(t: number, t0: number, t1: number): number {
  return t1 === t0 ? 0 : (t - t0) / (t1 - t0);
}

function toPadding(pad: number | Padding): Padding {
  return typeof pad === "number" ? { top: pad, right: pad, bottom: pad, left: pad } : pad;
}

/**
 * Projects points into a w x h box. x is proportional to time `t` (inactivity gaps stay visible),
 * y is linear in rating over `domain` (defaults to the domain of the given points).
 */
export function projectPoints(
  points: readonly SeriesPoint[],
  w: number,
  h: number,
  pad: number | Padding,
  domain?: readonly [number, number],
): ProjectedPoint[] {
  if (points.length === 0) return [];
  const p = toPadding(pad);
  const ratings = points.map((pt) => pt.rating);
  const [d0, d1] = domain ?? ratingDomain(Math.min(...ratings), Math.max(...ratings));
  const t0 = (points[0] as SeriesPoint).t;
  const t1 = (points[points.length - 1] as SeriesPoint).t;
  const plotW = w - p.left - p.right;
  const plotH = h - p.top - p.bottom;
  return points.map((pt) => ({
    ...pt,
    x: round2(p.left + timeFraction(pt.t, t0, t1) * plotW),
    y: round2(p.top + (1 - (pt.rating - d0) / (d1 - d0)) * plotH),
  }));
}

/** SVG path `d` through the projected points with straight segments. "" for no points. */
export function projectPath(
  points: readonly SeriesPoint[],
  w: number,
  h: number,
  pad: number | Padding,
  domain?: readonly [number, number],
): string {
  return projectPoints(points, w, h, pad, domain)
    .map((pt, index) => `${index === 0 ? "M" : "L"}${pt.x} ${pt.y}`)
    .join(" ");
}

/**
 * Index of the projected point nearest to `xPx` (binary search on projected x, x ascending).
 * Returns -1 for no points or a non-finite coordinate.
 */
export function nearestIndex(points: readonly { x: number }[], xPx: number): number {
  if (points.length === 0 || !Number.isFinite(xPx)) return -1;
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((points[mid] as { x: number }).x < xPx) lo = mid + 1;
    else hi = mid;
  }
  const after = points[lo] as { x: number };
  const before = points[lo - 1];
  if (before && Math.abs(xPx - before.x) <= Math.abs(after.x - xPx)) return lo - 1;
  return lo;
}

/** Nearest projected point to `xPx`, or null for no points or a non-finite coordinate. */
export function nearestPoint<T extends { x: number }>(points: readonly T[], xPx: number): T | null {
  const i = nearestIndex(points, xPx);
  return i < 0 ? null : (points[i] as T);
}

export interface YearRow {
  year: number;
  contests: number;
  start: number;
  end: number;
  peak: number;
}

/**
 * Per-UTC-year summary, ascending, only years with contests. `start` is the first contest's
 * `oldRating` (its `newRating` when `oldRating` is 0, i.e. the very first rated contest);
 * `peak` is the highest of `start` and every `newRating` in the year.
 */
export function yearSummary(points: readonly SeriesPoint[]): YearRow[] {
  const rows = new Map<number, YearRow>();
  for (const p of points) {
    const year = new Date(p.t * 1000).getUTCFullYear();
    const row = rows.get(year);
    if (!row) {
      const start = p.oldRating === 0 ? p.rating : p.oldRating;
      rows.set(year, {
        year,
        contests: 1,
        start,
        end: p.rating,
        peak: Math.max(start, p.rating),
      });
    } else {
      row.contests += 1;
      row.end = p.rating;
      if (p.rating > row.peak) row.peak = p.rating;
    }
  }
  return [...rows.values()].sort((a, b) => a.year - b.year);
}

export interface RatingStats {
  current: number;
  currentRank: string;
  max: number;
  contests: number;
  /** `newRating` after the first rated contest. */
  first: number;
}

/** Headline numbers for the stat row, all derived from the series (never typed by hand). */
export function ratingStats(series: Series): RatingStats {
  const first = series.points[0];
  const last = series.points[series.points.length - 1];
  if (!first || !last) throw new Error("ratingStats: empty series");
  return {
    current: last.rating,
    currentRank: rankFor(last.rating).label,
    max: series.max,
    contests: series.points.length,
    first: first.rating,
  };
}

/** One tick per calendar year at 1 January 00:00 UTC, kept only when it falls inside [t0, t1]. */
export function yearTicks(t0: number, t1: number): { year: number; t: number }[] {
  const ticks: { year: number; t: number }[] = [];
  const startYear = new Date(t0 * 1000).getUTCFullYear();
  const endYear = new Date(t1 * 1000).getUTCFullYear();
  for (let year = startYear; year <= endYear; year++) {
    const t = Date.UTC(year, 0, 1) / 1000;
    if (t >= t0 && t <= t1) ticks.push({ year, t });
  }
  return ticks;
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** "Feb 23, 2020" (en-US, UTC) for a Unix time in seconds. */
export function formatContestDate(t: number): string {
  return DATE_FORMAT.format(new Date(t * 1000));
}
