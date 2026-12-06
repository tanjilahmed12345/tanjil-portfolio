import { ArrowUpRight } from "lucide-react";
import { RatingGraph, type RatingGraphData } from "@/components/interactive/RatingGraph";
import { Reveal } from "@/components/ui/Reveal";
import { RichText } from "@/components/ui/RichText";
import { achievements } from "@/content/achievements";
import ratingJson from "@/content/codeforces-rating.json";
import { codingProfiles } from "@/content/coding-profiles";
import {
  bandsInDomain,
  buildSeries,
  formatContestDate,
  projectPath,
  projectPoints,
  ratingStats,
  timeFraction,
  validateSnapshot,
  yearSummary,
  yearTicks,
} from "@/lib/rating";

// Plot units. The SVG stretches to the plot box (preserveAspectRatio none), so the line keeps its
// weight through `vector-effect: non-scaling-stroke`; every label and marker is HTML positioned in
// percent of the same box, which keeps text crisp at any width.
const W = 1000;
const H = 400;
const r1 = (n: number) => Math.round(n * 10) / 10;

const snapshot = validateSnapshot(ratingJson);
const series = buildSeries(snapshot);
const stats = ratingStats(series);
const [d0, d1] = series.domain;
const projected = projectPoints(series.points, W, H, 0, series.domain);
const linePath = projectPath(series.points, W, H, 0, series.domain);
const first = projected[0]!;
const last = projected[projected.length - 1]!;
const peak = projected[series.peakIndex]!;
const areaPath = `${linePath} L${last.x} ${H} L${first.x} ${H} Z`;
const yPct = (v: number) => r1((1 - (v - d0) / (d1 - d0)) * 100);
const yUnit = (v: number) => r1((1 - (v - d0) / (d1 - d0)) * H);
const xPct = (x: number) => r1((x / W) * 100);

const bands = bandsInDomain(series.domain);
const thresholds = bands.map((b) => b.from).filter((v) => v > d0);
const gridValues: number[] = [];
for (let v = Math.ceil(d0 / 200) * 200; v <= d1; v += 200) gridValues.push(v);
const ticks = yearTicks(first.t, last.t).map((tick) => ({
  ...tick,
  x: r1(timeFraction(tick.t, first.t, last.t) * W),
}));
const years = yearSummary(series.points);

const graphData: RatingGraphData = {
  w: W,
  h: H,
  x: projected.map((p) => p.x),
  y: projected.map((p) => p.y),
  t: projected.map((p) => p.t),
  rank: projected.map((p) => p.rank),
  oldRating: projected.map((p) => p.oldRating),
  rating: projected.map((p) => p.rating),
  name: projected.map((p) => p.contestName),
  peakIndex: series.peakIndex,
};

const TITLE = `Codeforces rating history: ${stats.contests} contests, ${stats.first} to ${stats.current}, peak ${stats.max}`;
const DESC = `Line chart of the rating after each rated contest, from ${formatContestDate(first.t)} to ${formatContestDate(last.t)}, drawn through the rank bands ${bands.map((b) => b.label).join(", ")}.`;
const profileUrl = `https://codeforces.com/profile/${snapshot.handle}`;
const snapshotDate = formatContestDate(Date.parse(snapshot.fetchedAt) / 1000);
const hostOf = (link: string) => new URL(link).hostname.replace(/^www\./, "");
const visibleProfiles = codingProfiles.filter((p) => p.link !== "");
// The peak pill is centred on the ring; near either edge it anchors to the ring instead so it
// never spills over the y-axis labels (left) or the band labels (right).
const peakAlign = xPct(peak.x) > 85 ? "end" : xPct(peak.x) < 15 ? "start" : undefined;
const latestIsPeak = series.peakIndex === series.points.length - 1;

/**
 * Section E (design.md 6.7): the rating graph, its text alternative (stat row, "Rating by year"
 * table, data note), the achievement cards and the profile links. The graph frame is server
 * rendered and complete without JS; `RatingGraph` is the only client island.
 */
export function Competitive() {
  return (
    <div className="cp">
      <div className="cp-top">
        <Reveal className="rg-card">
          <div className="rg-card-head font-mono">
            <h3 className="text-mono-label">Codeforces rating</h3>
            <p className="text-mono-data rg-card-range">
              {stats.first} → {stats.current}
            </p>
          </div>
          <RatingGraph data={graphData}>
            <div className="rg-plot rg-static">
              <svg
                className="rg-svg"
                viewBox={`0 0 ${W} ${H}`}
                preserveAspectRatio="none"
                role="img"
                aria-labelledby="rg-title rg-desc"
                focusable="false"
              >
                <title id="rg-title">{TITLE}</title>
                <desc id="rg-desc">{DESC}</desc>
                <defs>
                  <linearGradient id="rg-area-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" style={{ stopColor: "var(--accent)", stopOpacity: 0.16 }} />
                    <stop offset="1" style={{ stopColor: "var(--accent)", stopOpacity: 0 }} />
                  </linearGradient>
                  {/* Draw-on-scroll reveal: the island sets this rect's x and width (attributes, so
                      every engine repaints the clip) to the scroll progress of the plot width. */}
                  <clipPath id="rg-reveal-clip" clipPathUnits="userSpaceOnUse">
                    <rect className="rg-reveal-rect" x={-8} y={-40} width={0} height={H + 80} />
                  </clipPath>
                </defs>
                {bands.map((b) => (
                  <rect
                    key={b.id}
                    className="rg-band"
                    data-band={b.id}
                    x={0}
                    width={W}
                    y={yUnit(b.to)}
                    height={r1(yUnit(b.from) - yUnit(b.to))}
                  />
                ))}
                {gridValues
                  .filter((v) => !thresholds.includes(v) && v !== d0 && v !== d1)
                  .map((v) => (
                    <line key={v} className="rg-grid" x1={0} x2={W} y1={yUnit(v)} y2={yUnit(v)} />
                  ))}
                {ticks.map((tick) => (
                  <line key={tick.year} className="rg-grid" x1={tick.x} x2={tick.x} y1={0} y2={H} />
                ))}
                {thresholds.map((v) => (
                  <line key={v} className="rg-guide" x1={0} x2={W} y1={yUnit(v)} y2={yUnit(v)} />
                ))}
                <line className="rg-axis" x1={0} x2={W} y1={H} y2={H} />
                <g className="rg-reveal">
                  <path className="rg-area" d={areaPath} fill="url(#rg-area-fill)" />
                  <path className="rg-line" d={linePath} />
                </g>
                <line className="rg-drop" x1={peak.x} x2={peak.x} y1={peak.y} y2={H} />
              </svg>

              {gridValues.map((v) => (
                <span
                  key={v}
                  className="rg-ylabel"
                  style={{ top: `${yPct(v)}%` }}
                  aria-hidden="true"
                >
                  {v}
                </span>
              ))}
              {bands.map((b) => (
                <span
                  key={b.id}
                  className="rg-band-label"
                  data-band={b.id}
                  style={{ top: `${yPct((b.from + b.to) / 2)}%` }}
                  aria-hidden="true"
                >
                  <span className="rg-band-dot" />
                  {b.label}
                </span>
              ))}
              {ticks.map((tick) => (
                <span
                  key={tick.year}
                  className="rg-xlabel"
                  style={{ left: `${xPct(tick.x)}%` }}
                  aria-hidden="true"
                >
                  {tick.year}
                </span>
              ))}
              {latestIsPeak ? null : (
                <span
                  className="rg-latest"
                  style={{ left: `${xPct(last.x)}%`, top: `${yPct(last.rating)}%` }}
                  aria-hidden="true"
                />
              )}
              <span
                className="rg-peak"
                data-align={peakAlign}
                style={{ left: `${xPct(peak.x)}%`, top: `${yPct(peak.rating)}%` }}
                aria-hidden="true"
              >
                <span className="rg-peak-ring" data-latest={latestIsPeak ? "" : undefined} />
                <span className="rg-peak-pill font-mono text-mono-chip">Peak {series.max}</span>
              </span>
            </div>
          </RatingGraph>
        </Reveal>

        <Reveal delay={60} className="rg-stats-wrap">
          <dl className="rg-stats">
            <div className="rg-stat">
              <dt className="text-mono-label">Current rating</dt>
              <dd>
                <span className="rg-stat-value font-mono">{stats.current}</span>
                <span className="rg-stat-rank font-mono text-mono-label">{stats.currentRank}</span>
              </dd>
            </div>
            <div className="rg-stat">
              <dt className="text-mono-label">Max rating</dt>
              <dd>
                <span className="rg-stat-value font-mono">{stats.max}</span>
              </dd>
            </div>
            <div className="rg-stat">
              <dt className="text-mono-label">Rated contests</dt>
              <dd>
                <span className="rg-stat-value font-mono">{stats.contests}</span>
              </dd>
            </div>
            <div className="rg-stat">
              <dt className="text-mono-label">First rating</dt>
              <dd>
                <span className="rg-stat-value font-mono">{stats.first}</span>
              </dd>
            </div>
          </dl>
        </Reveal>

        <Reveal className="rg-years-wrap">
          <div className="rg-table-scroll">
            <table className="rg-table font-mono text-mono-data">
              <caption className="text-mono-label">Rating by year</caption>
              <thead>
                <tr>
                  <th scope="col">Year</th>
                  <th scope="col">Contests</th>
                  <th scope="col">Start</th>
                  <th scope="col">End</th>
                  <th scope="col">Peak</th>
                </tr>
              </thead>
              <tbody>
                {years.map((row) => (
                  <tr key={row.year}>
                    <th scope="row">{row.year}</th>
                    <td>{row.contests}</td>
                    <td>{row.start}</td>
                    <td>{row.end}</td>
                    <td>{row.peak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>

        <Reveal delay={60} className="rg-note-wrap">
          <p className="rg-note font-mono text-mono-data">
            Data: Codeforces API, snapshot <time dateTime={snapshot.fetchedAt}>{snapshotDate}</time>
            .{" "}
            <a className="rg-note-link" href={profileUrl} target="_blank" rel="noopener noreferrer">
              {snapshot.handle} on Codeforces
              <ArrowUpRight aria-hidden="true" focusable="false" className="rg-note-arrow" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </Reveal>
      </div>

      <h3 className="cp-label text-mono-label">Achievements</h3>
      <ul role="list" className="ach-list">
        {achievements.map((item, index) => {
          const body = (
            <>
              <span className="ach-index font-mono text-mono-data">
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className="ach-text">
                <RichText value={item.text} />
              </p>
              {item.link ? (
                <span className="ach-host font-mono text-mono-data">
                  {hostOf(item.link)}
                  <ArrowUpRight aria-hidden="true" focusable="false" className="ach-arrow" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </span>
              ) : null}
            </>
          );
          return (
            <Reveal key={item.id} as="li" delay={(index % 2) * 60} className="ach-item">
              {item.link ? (
                <a className="ach-card" href={item.link} target="_blank" rel="noopener noreferrer">
                  {body}
                </a>
              ) : (
                <div className="ach-card">{body}</div>
              )}
            </Reveal>
          );
        })}
      </ul>

      <h3 className="cp-label text-mono-label">Profiles</h3>
      <ul role="list" className="prof-list">
        {visibleProfiles.map((profile, index) => (
          <Reveal key={profile.name} as="li" delay={index * 30}>
            <a className="prof-chip" href={profile.link} target="_blank" rel="noopener noreferrer">
              <span className="prof-tile" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element -- fixed 24px tile icon with explicit dimensions */}
                <img
                  src={profile.icon}
                  width={24}
                  height={24}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <span className="prof-name">{profile.name}</span>
              <ArrowUpRight aria-hidden="true" focusable="false" className="prof-arrow" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Reveal>
        ))}
      </ul>
    </div>
  );
}
