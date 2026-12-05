"use client";

import { useEffect, useRef } from "react";

/**
 * 2px progress bar on the header's bottom edge plus the hairline that fades in after 8px of
 * scroll. Where `animation-timeline: scroll()` exists the CSS drives both (see globals.css) and
 * this component does nothing; elsewhere a passive, rAF-throttled scroll listener does. Both
 * elements are aria-hidden and exempt from the reduced-motion animation reset: they show data,
 * not motion (design.md 8.2).
 */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (CSS.supports("animation-timeline: scroll()")) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      if (bar.current)
        bar.current.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
      if (line.current) line.current.style.opacity = y > 8 ? "1" : "0";
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <>
      <div ref={line} aria-hidden="true" className="header-line scroll-driven" />
      <div ref={bar} aria-hidden="true" className="scroll-progress scroll-driven" />
    </>
  );
}
