"use client";

import {
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { formatContestDate, nearestIndex, rankFor } from "@/lib/rating";
import { prefersReducedMotion } from "@/lib/reduced-motion";

/**
 * Compact numeric arrays for the island (spec 8.5). `x`/`y` are plot coordinates in a `w` x `h`
 * box (the same numbers the server used to draw the line), so a pointer position maps straight to
 * a contest. Index `i` is the same contest in every array.
 */
export interface RatingGraphData {
  w: number;
  h: number;
  x: number[];
  y: number[];
  t: number[];
  rank: number[];
  oldRating: number[];
  rating: number[];
  name: string[];
  peakIndex: number;
}

interface RatingGraphProps {
  data: RatingGraphData;
  /** The server-rendered frame: SVG, axes, band labels, peak marker. */
  children: ReactNode;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);
/** Clearance (px) between the marker centre and the floating readout. */
const MARKER_R = 9;
/** Offsets of the floating readout from the marker: sideways and above/below. */
const GAP_X = 10;
const GAP_Y = 10;
/** Half-size (px) of the box a finger hides on touch. */
const FINGER_R = 30;
/**
 * Reveal clip: the rect starts this many plot units left of the plot and, at full progress, ends
 * the same distance right of it, so the line's round caps are not cut at x=0 and x=1000.
 */
const CLIP_OVERSHOOT = 8;
/** Draw-on-scroll: the line starts when the graph top is at 92% of the viewport... */
const DRAW_START = 0.92;
/** ...and is complete once the plot is on screen: its box (incl. the 32px axis strip) is within this many px of the viewport bottom. */
const DRAW_END_INSET = 34;
/** Minimum scroll distance (px) of the draw, so a very short viewport still animates smoothly. */
const DRAW_MIN_SPAN = 40;

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

const overlaps = (a: Box, b: Box) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
/** Area (px squared) shared by two boxes; 0 when they do not touch. */
const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
  Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

/**
 * Where the floating readout goes (plot coordinates). It prefers above-right, then above-left,
 * then above or below shifted sideways, and finally beside the point, and takes the first spot that
 * is inside the plot and clear of the marker (and, on touch, of the finger). The CSS only floats the
 * readout on plots where such a spot exists for every contest. If none does (a plot this code was
 * not designed for), it takes the in-plot candidate that overlaps the marker least, then the finger
 * least, and never knowingly the one that covers the marker when another does not.
 */
function placeTip(
  px: number,
  py: number,
  tw: number,
  th: number,
  pw: number,
  ph: number,
  fingerY?: number,
): { left: number; top: number } {
  const midTop = clamp(py - th / 2, 0, Math.max(0, ph - th));
  // Above or below, shifted sideways just enough to stay inside the plot (the vertical gap keeps
  // the marker clear however far it shifts).
  const shiftedLeft = clamp(px + GAP_X, 0, Math.max(0, pw - tw));
  const spots: [number, number][] = [
    [px + GAP_X, py - GAP_Y - th],
    [px - GAP_X - tw, py - GAP_Y - th],
    [shiftedLeft, py - GAP_Y - th],
    [px + GAP_X, py + GAP_Y],
    [px - GAP_X - tw, py + GAP_Y],
    [shiftedLeft, py + GAP_Y],
    [px + MARKER_R + GAP_X, midTop],
    [px - MARKER_R - GAP_X - tw, midTop],
  ];
  const marker: Box = { l: px - MARKER_R, t: py - MARKER_R, r: px + MARKER_R, b: py + MARKER_R };
  const finger: Box | null =
    fingerY === undefined
      ? null
      : { l: px - FINGER_R, t: fingerY - FINGER_R, r: px + FINGER_R, b: fingerY + FINGER_R };
  const boxAt = ([l, t]: [number, number]): Box => ({ l, t, r: l + tw, b: t + th });
  const inside = ([l, t]: [number, number]) => l >= 0 && t >= 0 && l + tw <= pw && t + th <= ph;
  const clear = (c: [number, number], avoid: Box | null) => {
    const box = boxAt(c);
    return !overlaps(box, marker) && !(avoid && overlaps(box, avoid));
  };
  const best =
    spots.find((c) => inside(c) && clear(c, finger)) ??
    spots.find((c) => inside(c) && clear(c, null));
  if (best) return { left: best[0], top: best[1] };
  // No clear spot: clamp every candidate into the plot and keep the least bad one (the first of
  // equals, so the preference order above still decides ties).
  let pick: { left: number; top: number } | null = null;
  let cost = Infinity;
  for (const [l, t] of spots) {
    const c: [number, number] = [
      clamp(l, 0, Math.max(0, pw - tw)),
      clamp(t, 0, Math.max(0, ph - th)),
    ];
    const box = boxAt(c);
    // The marker outweighs the finger: 1e6 beats any possible finger area.
    const score = overlapArea(box, marker) * 1e6 + (finger ? overlapArea(box, finger) : 0);
    if (score < cost) {
      cost = score;
      pick = { left: c[0], top: c[1] };
    }
  }
  return pick ?? { left: 0, top: 0 };
}

interface Pending {
  clientX: number;
  clientY: number;
  touch: boolean;
}

/**
 * Behaviour layer for the rating graph. The frame (children) is complete without JS; this adds the
 * scroll-driven draw (the width of the SVG clip rect, 0 to 1 of the plot), pointer and touch scrub,
 * and the keyboard slider. The readout floats beside the marker on wide plots and is docked in a
 * reserved strip under the plot on narrow ones (a container query in CSS decides; `--rg-dock` on
 * the readout tells this code). Pointer moves are rAF-throttled and only write transforms and text
 * through refs, so React never re-renders while scrubbing.
 */
export function RatingGraph({ data, children }: RatingGraphProps) {
  const n = data.x.length;
  const wrap = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const cross = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const nameEl = useRef<HTMLParagraphElement>(null);
  const metaEl = useRef<HTMLParagraphElement>(null);
  const bandEl = useRef<HTMLParagraphElement>(null);
  const changeEl = useRef<HTMLParagraphElement>(null);
  const s = useRef({
    idx: n - 1,
    plot: { w: 0, h: 0 },
    off: { x: 0, y: 0 },
    docked: false,
    measured: false,
    hover: false,
    touch: false,
    raf: 0,
    pending: null as Pending | null,
  });
  const points = useMemo(() => data.x.map((x) => ({ x })), [data.x]);

  const valueText = (i: number) => {
    const old = data.oldRating[i] ?? 0;
    const now = data.rating[i] ?? 0;
    const when = formatContestDate(data.t[i] ?? 0);
    const range = old > 0 ? `rating ${old} to ${now}` : `first rated contest, rating ${now}`;
    return `${data.name[i]}, ${when}, ${range}`;
  };

  /** Plot box, its offset inside the wrapper and the readout mode. Read on mount and on resize only. */
  function measure() {
    const st = s.current;
    const surf = surface.current;
    const t = tip.current;
    if (!surf || !t) return;
    const box = surf.getBoundingClientRect();
    st.plot = { w: box.width, h: box.height };
    st.off = { x: surf.offsetLeft, y: surf.offsetTop };
    st.docked = getComputedStyle(t).getPropertyValue("--rg-dock").trim() === "1";
    st.measured = box.width > 0;
  }

  function setActive(on: boolean) {
    for (const node of [wrap.current, root.current]) node?.toggleAttribute("data-active", on);
  }

  function show(i: number, fingerY?: number, force = false) {
    const st = s.current;
    const el = {
      root: root.current,
      surface: surface.current,
      cross: cross.current,
      dot: dot.current,
      tip: tip.current,
    };
    if (!el.root || !el.surface || !el.cross || !el.dot || !el.tip) return;
    if (!st.measured) measure();
    const idx = clamp(i, 0, n - 1);
    if (!force && idx === st.idx && el.root.hasAttribute("data-active")) return;
    st.idx = idx;
    const px = ((data.x[idx] ?? 0) / data.w) * st.plot.w;
    const py = ((data.y[idx] ?? 0) / data.h) * st.plot.h;
    el.cross.style.transform = `translateX(${px}px)`;
    el.dot.style.transform = `translate(${px}px, ${py}px)`;

    const old = data.oldRating[idx] ?? 0;
    const now = data.rating[idx] ?? 0;
    const delta = now - old;
    if (nameEl.current) nameEl.current.textContent = data.name[idx] ?? "";
    if (metaEl.current) {
      metaEl.current.textContent = `${formatContestDate(data.t[idx] ?? 0)} · rank ${data.rank[idx]}`;
    }
    if (bandEl.current) bandEl.current.textContent = rankFor(now).label;
    if (changeEl.current) {
      changeEl.current.textContent =
        old > 0
          ? `${old} → ${now}  ${delta > 0 ? "▲ +" : delta < 0 ? "▼ −" : "± "}${Math.abs(delta)}`
          : `Unrated → ${now}`;
    }

    if (st.docked) {
      // Docked under the plot by CSS: nothing to position, the guide line and marker carry the place.
      el.tip.style.removeProperty("transform");
    } else {
      // Measured after the text is in: the name may wrap, so the height can differ per contest.
      const { left, top } = placeTip(
        px,
        py,
        el.tip.offsetWidth,
        el.tip.offsetHeight,
        st.plot.w,
        st.plot.h,
        fingerY,
      );
      el.tip.style.transform = `translate(${st.off.x + left}px, ${st.off.y + top}px)`;
    }

    setActive(true);
    el.root.setAttribute("data-index", String(idx + 1));
    el.surface.setAttribute("aria-valuenow", String(idx + 1));
    el.surface.setAttribute("aria-valuetext", valueText(idx));
  }

  function hide() {
    setActive(false);
    s.current.touch = false;
  }

  function apply() {
    const st = s.current;
    st.raf = 0;
    const p = st.pending;
    const el = surface.current;
    st.pending = null;
    if (!p || !el) return;
    const box = el.getBoundingClientRect();
    st.plot = { w: box.width, h: box.height };
    st.measured = box.width > 0;
    if (box.width <= 0 || !Number.isFinite(p.clientX)) return;
    const i = nearestIndex(points, ((p.clientX - box.left) / box.width) * data.w);
    if (i < 0) return;
    show(i, p.touch ? p.clientY - box.top : undefined);
  }

  function schedule(e: PointerEvent) {
    const st = s.current;
    st.pending = { clientX: e.clientX, clientY: e.clientY, touch: e.pointerType !== "mouse" };
    st.touch = st.pending.touch;
    if (!st.raf) st.raf = requestAnimationFrame(apply);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const i = s.current.idx;
    const big = e.shiftKey ? 10 : 1;
    let next: number;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = i + big;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = i - big;
        break;
      case "PageUp":
        next = i + 10;
        break;
      case "PageDown":
        next = i - 10;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = n - 1;
        break;
      case "p":
      case "P":
        next = data.peakIndex;
        break;
      case "Escape":
        hide();
        return;
      default:
        return;
    }
    e.preventDefault();
    show(next);
  }

  // Measure the plot and tooltip once and on resize (never per move).
  useEffect(() => {
    const el = surface.current;
    const t = tip.current;
    if (!el || !t || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      measure();
      if (root.current?.hasAttribute("data-active")) show(s.current.idx, undefined, true);
    });
    ro.observe(el);
    ro.observe(t);
    return () => ro.disconnect();
    // `show` reads refs only; it is stable in behaviour across renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw on scroll: progress goes 0 -> 1 (both ways) as the graph top travels from DRAW_START of the
  // viewport to the position where the whole graph box is visible, so the line is always complete
  // by the time the plot is fully in view, whatever the viewport size. The progress is written to
  // the `width` attribute of the SVG clip rect (an attribute change repaints the clip in every
  // engine; a transform or a custom property on a clipPath child does not in Safari and Firefox) and
  // mirrored as --rg-p on that rect only. Scroll and resize listeners and the ResizeObserver only
  // run while the graph is near the viewport (IntersectionObserver); layout shifts re-measure via
  // the ResizeObserver. Reduced motion pins it at 1 (CSS ignores the clip anyway).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const peakFrac = (data.x[data.peakIndex] ?? data.w) / data.w;
    let raf = 0;
    let live = false;
    let last = "";
    const riser = el.closest("[data-reveal]");
    const onRise = (e: Event) => {
      if (e.target === riser && (e as TransitionEvent).propertyName === "transform") request();
    };
    const clip = el.querySelector(".rg-reveal-rect");
    const update = () => {
      raf = 0;
      const vh = window.innerHeight || 1;
      const box = el.getBoundingClientRect();
      const end = clamp(vh - box.height + DRAW_END_INSET, vh * 0.1, vh);
      const start = Math.max(vh * DRAW_START, end + DRAW_MIN_SPAN);
      const p = prefersReducedMotion() ? 1 : clamp((start - box.top) / (start - end), 0, 1);
      const text = p.toFixed(4);
      if (text !== last) {
        last = text;
        if (clip) {
          // Right edge at p of the plot; at p=1 the rect overshoots both sides for the round caps.
          // Zero progress is a zero-width rect (clips everything), never a zero-size transform.
          clip.setAttribute("x", String(-CLIP_OVERSHOOT));
          clip.setAttribute(
            "width",
            p <= 0 ? "0" : String(p * data.w + CLIP_OVERSHOOT * (p >= 1 ? 2 : 1)),
          );
          (clip as SVGElement).style.setProperty("--rg-p", text);
        }
        el.toggleAttribute("data-peak", p >= peakFrac);
        el.toggleAttribute("data-end", p >= 1);
      }
    };
    const request = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(request);
    const attach = () => {
      if (live) return;
      live = true;
      window.addEventListener("scroll", request, { passive: true });
      window.addEventListener("resize", request);
      ro?.observe(el);
      ro?.observe(document.body);
      // The card rises into place with a transform (no layout change, so no ResizeObserver event):
      // measure again when that settles.
      riser?.addEventListener("transitionend", onRise);
    };
    const detach = () => {
      if (!live) return;
      live = false;
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      ro?.disconnect();
      riser?.removeEventListener("transitionend", onRise);
    };
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              const visible = entries[entries.length - 1]?.isIntersecting ?? true;
              if (visible) attach();
              else detach();
              request(); // on entry measure, on exit settle at 0 or 1
            },
            { rootMargin: "80px 0px" },
          );
    if (io) io.observe(el);
    else attach();
    return () => {
      io?.disconnect();
      detach();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [data.x, data.peakIndex, data.w]);

  // Touch tooltips persist until a tap outside or a page scroll.
  useEffect(() => {
    const onDown = (e: Event) => {
      if (s.current.touch && !surface.current?.contains(e.target as Node)) hide();
    };
    const onScroll = () => {
      if (s.current.touch) hide();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    const st = s.current;
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll);
      if (st.raf) cancelAnimationFrame(st.raf);
    };
    // `hide` reads refs only; it is stable in behaviour across renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={wrap} className="rg-wrap">
      <div ref={root} className="rg">
        {children}
        <div
          ref={surface}
          className="rg-plot rg-surface"
          role="slider"
          tabIndex={0}
          aria-label="Browse contests"
          aria-orientation="horizontal"
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={n}
          aria-valuetext={valueText(n - 1)}
          onKeyDown={onKeyDown}
          onFocus={() => {
            // A pointer press focuses the slider too; its own pending position wins, so skip the
            // stale index (it would flash for a frame before the pointer's contest replaces it).
            if (!s.current.pending) show(s.current.idx);
          }}
          onBlur={() => {
            if (!s.current.hover) hide();
          }}
          onPointerDown={(e) => {
            s.current.hover = e.pointerType === "mouse";
            schedule(e);
          }}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse") s.current.hover = true;
            schedule(e);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "mouse") return;
            s.current.hover = false;
            if (document.activeElement !== surface.current) hide();
          }}
        >
          <div ref={cross} className="rg-cross" aria-hidden="true" />
          <div ref={dot} className="rg-dot" aria-hidden="true" />
        </div>
      </div>
      <div ref={tip} className="rg-tip" aria-hidden="true">
        <span className="rg-tip-hint">
          <span className="rg-hint-touch">Drag across the graph</span>
          <span className="rg-hint-fine">Hover or use arrow keys</span>
        </span>
        <div className="rg-tip-body">
          <p ref={nameEl} className="rg-tip-name" />
          <p ref={metaEl} className="rg-tip-meta" />
          <p ref={bandEl} className="rg-tip-band" />
          <p ref={changeEl} className="rg-tip-change" />
        </div>
      </div>
    </div>
  );
}
