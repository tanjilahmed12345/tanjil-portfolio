// Active-section store shared by the header index, the mobile label and the section rail.
// One IntersectionObserver over section[id] (spec 8.6); the section inside the band is active,
// none before the first section. It never writes the URL hash.

type Listener = () => void;

const BAND_MARGIN = "-40% 0px -55% 0px";
// Click-lock release (no fixed short timer: a long smooth scroll must not outlive the lock).
const SETTLE_MS = 120; // scroll position unchanged this long = the scroll has settled
const SETTLE_POLL_MS = 30;
const LOCK_MAX_MS = 5000; // generous upper bound for every path

let active: string | null = null;
let lockedTo: string | null = null;
let lockTimer: ReturnType<typeof setInterval> | undefined;
const inBand = new Set<string>();
const listeners = new Set<Listener>();
let teardown: (() => void) | undefined;

function publish(next: string | null) {
  if (next === active) return;
  active = next;
  for (const el of document.querySelectorAll<HTMLElement>("section[id]")) {
    if (el.id === next) el.setAttribute("data-active", "");
    else el.removeAttribute("data-active");
  }
  listeners.forEach((l) => l());
}

/** Last section (document order) inside the band; null above the first section; else unchanged. */
function recompute() {
  if (lockedTo) return;
  const sections = Array.from(document.querySelectorAll<HTMLElement>("section[id]"));
  const hit = sections.filter((s) => inBand.has(s.id)).pop();
  if (hit) return publish(hit.id);
  const first = sections[0];
  if (!first || first.getBoundingClientRect().top > window.innerHeight * 0.4) publish(null);
}

function unlock() {
  clearInterval(lockTimer);
  lockedTo = null;
  recompute();
}

/** A header link was clicked: show the target as active now and hold it until the scroll settles. */
export function lockActiveSection(id: string) {
  lockedTo = id;
  publish(id);
  clearInterval(lockTimer);
  const began = performance.now();
  if (typeof (window as { onscrollend?: unknown }).onscrollend !== "undefined") {
    // The scrollend listener releases the lock; this is only the upper bound.
    lockTimer = setInterval(() => {
      if (performance.now() - began >= LOCK_MAX_MS) unlock();
    }, SETTLE_POLL_MS * 10);
    return;
  }
  // No scrollend (older Safari): release once the scroll position has been stable for SETTLE_MS.
  let lastY = window.scrollY;
  let stableSince = began;
  lockTimer = setInterval(() => {
    const now = performance.now();
    if (window.scrollY !== lastY) {
      lastY = window.scrollY;
      stableSince = now;
    }
    if (now - stableSince >= SETTLE_MS || now - began >= LOCK_MAX_MS) unlock();
  }, SETTLE_POLL_MS);
}

function start() {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).id;
        if (entry.isIntersecting) inBand.add(id);
        else inBand.delete(id);
      }
      recompute();
    },
    { rootMargin: BAND_MARGIN },
  );
  document.querySelectorAll("section[id]").forEach((s) => observer.observe(s));
  const release = () => lockedTo && unlock();
  window.addEventListener("scrollend", release);
  window.addEventListener("wheel", release, { passive: true });
  window.addEventListener("touchstart", release, { passive: true });
  window.addEventListener("keydown", release);
  return () => {
    observer.disconnect();
    inBand.clear();
    window.removeEventListener("scrollend", release);
    window.removeEventListener("wheel", release);
    window.removeEventListener("touchstart", release);
    window.removeEventListener("keydown", release);
    clearInterval(lockTimer);
    lockedTo = null;
  };
}

export function subscribeActiveSection(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) teardown = start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      teardown?.();
      teardown = undefined;
      active = null;
    }
  };
}

export const getActiveSection = (): string | null => active;
export const getServerActiveSection = (): string | null => null;
