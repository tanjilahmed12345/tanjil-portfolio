"use client";

import { useEffect, useRef, useState } from "react";
import { parseStat } from "@/lib/stats";
import { prefersReducedMotion } from "@/lib/reduced-motion";

interface CountUpProps {
  /** Final display value: a number, or a string such as "2,000+". */
  value: number | string;
  className?: string;
}

const EASE_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const DURATION_S = 1.4; // --dur-count

/**
 * Count-up (design.md 7.2). The final string is always in the DOM: the server renders it, no-JS
 * and reduced motion keep it, and an sr-only copy carries it for screen readers. The animated
 * node is aria-hidden and stacked on a hidden copy of the final text in one grid cell, so the
 * box is always final-sized and nothing shifts.
 */
export function CountUp({ value, className }: CountUpProps) {
  const final = typeof value === "number" ? value.toLocaleString("en-US") : value;
  const [shown, setShown] = useState(final);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current;
    const parsed = parseStat(final);
    if (!el || !parsed || prefersReducedMotion()) return;
    const { prefix, suffix, value: target } = parsed;
    const decimals = /\.(\d+)/.exec(final)?.[1]?.length ?? 0;
    const format = (n: number) =>
      prefix +
      n.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }) +
      suffix;

    let started = false;
    let stop: (() => void) | undefined;
    let cancelled = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (started) return;
        if (!entries.some((e) => e.isIntersecting)) {
          setShown(format(0)); // below the fold: arm at zero until it is 60% visible
          return;
        }
        started = true;
        io.disconnect();
        import("motion")
          .then(({ animate }) => {
            if (cancelled) return setShown(final);
            const controls = animate(0, target, {
              duration: DURATION_S,
              ease: EASE_EXPO,
              onUpdate: (n) => setShown(format(n)),
              onComplete: () => setShown(final),
            });
            stop = () => controls.stop();
          })
          .catch(() => setShown(final)); // chunk failed to load (offline, stale deploy)
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      stop?.();
    };
  }, [final]);

  return (
    <span ref={root} className={`count-up tnum${className ? ` ${className}` : ""}`}>
      <span className="sr-only">{final}</span>
      <span aria-hidden="true" className="count-up-stack">
        <span className="count-up-ghost">{final}</span>
        <span>{shown}</span>
      </span>
    </span>
  );
}
