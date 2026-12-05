"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface MagneticProps {
  children: ReactNode;
  className?: string;
  /** Maximum travel on each axis, px. */
  max?: number;
}

const ZONE = 24; // active area: the button's bounds grown by this much (design.md 7.3)
const PULL = 0.28; // fraction of the pointer offset the button follows
// Easing comes from CSS tokens (--ease-spring overshoots slightly: the spring-back).
const FOLLOW = "transform 140ms var(--ease-out)";
const RETURN = "transform 520ms var(--ease-spring)";

/**
 * Magnetic hover for one primary button (design.md 7.3). The wrapper never moves, so the active
 * zone is stable; only the inner element translates (transform only, capped at `max` px). Fine
 * pointers only: nothing is attached for `(hover: none)`, touch pointers are ignored, and reduced
 * motion is re-checked on every move. Keyboard focus never moves anything.
 */
export function Magnetic({ children, className, max = 6 }: MagneticProps) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = outer.current;
    const el = inner.current;
    if (!host || !el || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const clamp = (v: number) => Math.max(-max, Math.min(max, v));
    let px = 0;
    let py = 0;
    let frame = 0;
    let applied = ""; // the transform last written; "" = at rest

    const write = (transform: string, transition: string) => {
      if (transform === applied) return; // nothing to paint
      applied = transform;
      el.style.transition = transition;
      el.style.transform = transform;
    };
    const release = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      write("", RETURN);
    };
    // One layout read and at most one style write per frame, whatever the pointer rate.
    const apply = () => {
      frame = 0;
      if (reduce.matches) return release();
      const r = host.getBoundingClientRect();
      const inside =
        px >= r.left - ZONE && px <= r.right + ZONE && py >= r.top - ZONE && py <= r.bottom + ZONE;
      if (!inside) return write("", RETURN);
      const dx = clamp((px - (r.left + r.width / 2)) * PULL);
      const dy = clamp((py - (r.top + r.height / 2)) * PULL);
      write(`translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`, FOLLOW);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || reduce.matches) return release();
      px = e.clientX;
      py = e.clientY;
      if (!frame) frame = requestAnimationFrame(apply);
    };

    // The active zone extends 24px beyond the button, so the element's own pointer events cannot
    // see the approach. Listen on the window instead, but only while the button is on screen.
    let listening = false;
    const attach = () => {
      if (listening) return;
      listening = true;
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", release);
    };
    const detach = () => {
      if (!listening) return;
      listening = false;
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", release);
      release();
    };
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              const last = entries[entries.length - 1];
              if (last?.isIntersecting) attach();
              else detach();
            },
            { rootMargin: `${ZONE}px` },
          );
    if (io) io.observe(host);
    else attach();

    return () => {
      io?.disconnect();
      detach();
      el.style.transform = "";
      el.style.transition = "";
    };
  }, [max]);

  return (
    <span ref={outer} className={className ? `magnetic ${className}` : "magnetic"}>
      <span ref={inner} className="magnetic-inner">
        {children}
      </span>
    </span>
  );
}
