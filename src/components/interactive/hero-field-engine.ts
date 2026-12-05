import { prefersReducedMotion } from "@/lib/reduced-motion";

/**
 * Pointer-reactive particle field for the hero (spec 8.1, design.md 6.2). Plain Canvas 2D, no
 * dependencies. Particles drift slowly around jittered home positions; near the pointer they are
 * pushed away, grow, turn accent-blue and link to their neighbours. The rAF loop runs only while
 * the hero is on screen, the tab is visible and motion is allowed; reduced motion paints once.
 */

export interface FieldHandle {
  destroy(): void;
}

type RGB = readonly [number, number, number];

const MAX_DPR = 1.5;
const AREA_PER_PARTICLE = 9000;
const MIN_PARTICLES = 30;
const MAX_PARTICLES = 140;
const MOBILE_MAX_PARTICLES = 60;
const MOBILE_BREAKPOINT = 768;
const REACH = 190; // pointer influence radius for particles, px
const PUSH = 30; // max particle displacement at the pointer, px
const LINK = 150; // max link length between energised particles, px
const PITCH = 28; // the CSS dot grid under the canvas (design.md 6.2)
const LENS_R = 200; // grid dots within this radius of the pointer react
const LENS_PUSH = 11;
const BAND_PERIOD_MS = 9000;
// spring-pointer preset (design.md 2.7): { stiffness: 140, damping: 20, mass: 0.8 }
const STIFFNESS = 140;
const DAMPING = 20;
const MASS = 0.8;
const FRAME_BUDGET_MS = 24;
const FRAME_SAMPLE = 60;
const TAU = Math.PI * 2;
const RAMP_STEPS = 32;

const FALLBACK_DOT: RGB = [138, 138, 148];
const FALLBACK_HOT: RGB = [92, 141, 255];

interface Particle {
  hx: number;
  hy: number;
  phase: number;
  speed: number;
  ax: number;
  ay: number;
  radius: number;
  alpha: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  e: number;
  ve: number;
  px: number;
  py: number;
}

function readTriplet(style: CSSStyleDeclaration, name: string, fallback: RGB): RGB {
  const parts = style.getPropertyValue(name).trim().split(/\s+/).map(Number);
  const [r, g, b] = parts;
  return parts.length === 3 && [r, g, b].every((n) => Number.isFinite(n))
    ? [r as number, g as number, b as number]
    : fallback;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function createField(canvas: HTMLCanvasElement, hero: HTMLElement): FieldHandle | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  let reduced = prefersReducedMotion();

  let dot = FALLBACK_DOT;
  let hot = FALLBACK_HOT;
  let ground = "#0b0b0c";
  // dot-to-hot colour ramp, opaque; per-particle alpha goes through globalAlpha (no per-frame strings)
  let ramp: string[] = [];
  const readColours = () => {
    const style = getComputedStyle(document.documentElement);
    dot = readTriplet(style, "--canvas-dot", FALLBACK_DOT);
    hot = readTriplet(style, "--canvas-hot", FALLBACK_HOT);
    ground = style.getPropertyValue("--bg").trim() || ground;
    ramp = Array.from({ length: RAMP_STEPS + 1 }, (_, i) => {
      const e = i / RAMP_STEPS;
      const mix = (k: 0 | 1 | 2) => Math.round(dot[k] + (hot[k] - dot[k]) * e);
      return `rgb(${mix(0)},${mix(1)},${mix(2)})`;
    });
  };

  let w = 0;
  let h = 0;
  let particles: Particle[] = [];
  let budget = 1; // halved once if frames are slow, never regrown
  let degraded = false;
  const pointer = { x: -9999, y: -9999, on: false };
  // Eased copy of the pointer: grid dots follow it, and its strength fades in and out.
  const lens = { x: -9999, y: -9999, s: 0 };

  const build = () => {
    const base = clamp(Math.round((w * h) / AREA_PER_PARTICLE), MIN_PARTICLES, MAX_PARTICLES);
    const cap = window.innerWidth < MOBILE_BREAKPOINT ? MOBILE_MAX_PARTICLES : MAX_PARTICLES;
    const count = Math.max(8, Math.round(Math.min(base, cap) * budget));
    const rand = mulberry32(20240607);
    const cols = Math.max(1, Math.round(Math.sqrt((count * w) / h)));
    const rows = Math.ceil(count / cols);
    const cw = w / cols;
    const ch = h / rows;
    const cells = Array.from({ length: cols * rows }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [cells[i], cells[j]] = [cells[j] as number, cells[i] as number];
    }
    particles = cells.slice(0, count).map((cell): Particle => {
      const c = cell % cols;
      const r = Math.floor(cell / cols);
      const hx = (c + 0.15 + rand() * 0.7) * cw;
      const hy = (r + 0.15 + rand() * 0.7) * ch;
      return {
        hx,
        hy,
        phase: rand() * TAU,
        speed: 0.0003 + rand() * 0.0004,
        ax: 3 + rand() * 6,
        ay: 3 + rand() * 6,
        radius: 1 + rand() * 0.6,
        alpha: 0.3 + rand() * 0.18,
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
        e: 0,
        ve: 0,
        px: hx,
        py: hy,
      };
    });
    canvas.dataset.particles = String(particles.length);
  };

  /** Returns true when the canvas backing store changed. */
  const layout = (force = false): boolean => {
    const rect = canvas.getBoundingClientRect();
    const nw = Math.max(1, Math.round(rect.width));
    const nh = Math.max(1, Math.round(rect.height));
    if (!force && nw === w && nh === h) return false;
    w = nw;
    h = nh;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    return true;
  };

  const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

  const step = (t: number, dt: number, still: boolean) => {
    const live = pointer.on && !still;
    if (still) lens.s = 0;
    else {
      if (pointer.on) {
        const follow = lens.s < 0.02 ? 1 : 1 - Math.exp(-dt * 16);
        lens.x += (pointer.x - lens.x) * follow;
        lens.y += (pointer.y - lens.y) * follow;
      }
      lens.s += ((pointer.on ? 1 : 0) - lens.s) * (1 - Math.exp(-dt * (pointer.on ? 9 : 4)));
      if (!pointer.on && lens.s < 0.004) lens.s = 0;
    }
    const reach2 = REACH * REACH;
    for (const p of particles) {
      const bx = p.hx + (still ? 0 : Math.sin(t * p.speed + p.phase) * p.ax);
      const by = p.hy + (still ? 0 : Math.cos(t * p.speed * 0.83 + p.phase) * p.ay);
      let tx = 0;
      let ty = 0;
      let te = 0;
      if (live) {
        const ox = bx - pointer.x;
        const oy = by - pointer.y;
        const d2 = ox * ox + oy * oy;
        if (d2 < reach2) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / REACH) ** 1.6;
          tx = (ox / d) * f * PUSH;
          ty = (oy / d) * f * PUSH;
          te = f;
        }
      }
      if (still) {
        p.dx = p.dy = p.vx = p.vy = p.e = p.ve = 0;
      } else {
        p.vx += ((STIFFNESS * (tx - p.dx) - DAMPING * p.vx) / MASS) * dt;
        p.vy += ((STIFFNESS * (ty - p.dy) - DAMPING * p.vy) / MASS) * dt;
        p.ve += ((STIFFNESS * (te - p.e) - DAMPING * p.ve) / MASS) * dt;
        p.dx += p.vx * dt;
        p.dy += p.vy * dt;
        p.e = clamp(p.e + p.ve * dt, 0, 1);
      }
      p.px = bx + p.dx;
      p.py = by + p.dy;
    }
  };

  /** Dots of the CSS grid near the pointer: the original is painted out, a displaced hot one added. */
  const drawLens = () => {
    const r2 = LENS_R * LENS_R;
    const half = PITCH / 2;
    const i0 = Math.max(0, Math.floor((lens.x - LENS_R - half) / PITCH));
    const i1 = Math.ceil((lens.x + LENS_R - half) / PITCH);
    const j0 = Math.max(0, Math.floor((lens.y - LENS_R - half) / PITCH));
    const j1 = Math.ceil((lens.y + LENS_R - half) / PITCH);
    for (let i = i0; i <= i1; i++) {
      const nx = half + i * PITCH;
      if (nx > w) break;
      for (let j = j0; j <= j1; j++) {
        const ny = half + j * PITCH;
        if (ny > h) break;
        const ox = nx - lens.x;
        const oy = ny - lens.y;
        const d2 = ox * ox + oy * oy;
        if (d2 >= r2) continue;
        const d = Math.sqrt(d2) || 1;
        const f = (1 - d / LENS_R) ** 2 * lens.s;
        if (f < 0.025) continue;
        ctx.fillStyle = ground;
        ctx.beginPath();
        ctx.arc(nx, ny, 1.8, 0, TAU);
        ctx.fill();
        ctx.fillStyle = rgba(hot, 0.35 + 0.65 * f);
        ctx.beginPath();
        ctx.arc(nx + (ox / d) * f * LENS_PUSH, ny + (oy / d) * f * LENS_PUSH, 1 + f * 2.3, 0, TAU);
        ctx.fill();
      }
    }
  };

  const draw = (t: number, still: boolean) => {
    ctx.clearRect(0, 0, w, h);
    const diag = w + h;
    for (const p of particles) {
      const e = p.e;
      // Idle band: a slow diagonal swell of +0.1 alpha across the field.
      const band = still
        ? 0
        : Math.max(0, Math.cos((t / BAND_PERIOD_MS - (p.px + p.py) / diag) * TAU)) ** 6;
      const a = (p.alpha + 0.1 * band) * (1 - e) + 0.92 * e;
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.fillStyle = ramp[Math.round(e * RAMP_STEPS)] as string;
      ctx.beginPath();
      ctx.arc(p.px, p.py, p.radius + e * 1.5, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (still) return;
    if (lens.s > 0.01) drawLens();
    const energised = particles.filter((p) => p.e > 0.08);
    if (energised.length < 2) return;
    ctx.lineWidth = 1;
    for (let i = 0; i < energised.length; i++) {
      const a = energised[i] as Particle;
      for (let j = i + 1; j < energised.length; j++) {
        const b = energised[j] as Particle;
        const d = Math.hypot(a.px - b.px, a.py - b.py);
        if (d > LINK) continue;
        ctx.strokeStyle = rgba(hot, 0.55 * Math.min(a.e, b.e) * (1 - d / LINK));
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.stroke();
      }
    }
  };

  // Loop control ------------------------------------------------------------------------------
  let heroVisible = true;
  let tabVisible = !document.hidden;
  let raf = 0;
  let last = 0;
  let sum = 0;
  let samples = 0;
  const shouldRun = () => !reduced && heroVisible && tabVisible;

  const frame = (now: number) => {
    raf = 0;
    if (last) {
      const delta = now - last;
      sum += delta;
      samples += 1;
      if (samples === FRAME_SAMPLE) {
        if (!degraded && sum / FRAME_SAMPLE > FRAME_BUDGET_MS) {
          degraded = true;
          budget = 0.5;
          build();
        }
        sum = 0;
        samples = 0;
      }
    }
    const dt = last ? Math.min((now - last) / 1000, 0.032) : 0.016;
    last = now;
    step(now, dt, false);
    draw(now, false);
    if (shouldRun()) raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (raf || !shouldRun()) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const paintStatic = () => {
    step(0, 0, true);
    draw(0, true);
  };

  // Pointer (fine pointers only; coarse pointers get ambient drift and no listeners) ----------
  const onMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.on = true;
  };
  const onLeave = () => {
    pointer.on = false;
  };
  let listening = false;
  const attachPointer = () => {
    if (coarse || listening) return;
    listening = true;
    hero.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerleave", onLeave, { passive: true });
  };
  const detachPointer = () => {
    if (!listening) return;
    listening = false;
    hero.removeEventListener("pointermove", onMove);
    hero.removeEventListener("pointerleave", onLeave);
    pointer.on = false;
  };

  // Observers ---------------------------------------------------------------------------------
  const io = new IntersectionObserver(
    (entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      heroVisible = entry.isIntersecting;
      if (heroVisible) start();
      else stop();
    },
    { threshold: 0 },
  );
  const onVisibility = () => {
    tabVisible = !document.hidden;
    if (tabVisible) start();
    else stop();
  };
  let resizeRaf = 0;
  const ro = new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect();
    if (Math.round(rect.width) === w && Math.round(rect.height) === h) return;
    if (reduced) {
      if (layout()) paintStatic();
      return;
    }
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (layout() && !raf) draw(last, false);
    });
  });
  const onTheme = () => {
    readColours();
    if (!raf) {
      if (reduced) paintStatic();
      else draw(last, false);
    }
  };
  const themeObserver = new MutationObserver(onTheme);
  const onReducedChange = () => {
    reduced = mqReduce.matches;
    if (reduced) {
      stop();
      detachPointer();
      paintStatic();
    } else {
      attachPointer();
      start();
    }
  };

  readColours();
  layout(true);
  if (reduced) paintStatic();
  else {
    draw(0, false);
    attachPointer();
  }
  canvas.dataset.ready = "1";

  io.observe(hero);
  ro.observe(canvas);
  document.addEventListener("visibilitychange", onVisibility);
  // The data-theme attribute is the single trigger: it changes once per toggle, whoever sets it
  // (the `themechange` event fires for the same toggle, so listening to both redrew twice).
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  mqReduce.addEventListener("change", onReducedChange);
  start();

  return {
    destroy() {
      stop();
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
      detachPointer();
      io.disconnect();
      ro.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      mqReduce.removeEventListener("change", onReducedChange);
    },
  };
}
