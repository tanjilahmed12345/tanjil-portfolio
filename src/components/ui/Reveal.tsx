"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Tag = "div" | "p" | "li" | "section" | "span" | "ul" | "article";

interface RevealProps {
  children: ReactNode;
  className?: string;
  as?: Tag;
  /** Stagger in ms, capped at 240 (spec 8.6). */
  delay?: number;
  /** `wordmark` is the footer's larger, slower rise (design.md 6.11). */
  variant?: "default" | "wordmark";
  /** Visible fraction that triggers the reveal. */
  threshold?: number;
  /** IntersectionObserver rootMargin. The default shrinks the viewport's bottom edge by 8%. */
  rootMargin?: string;
  /** Passed through to the element (e.g. a name on a list item). */
  "aria-label"?: string;
}

const DEFAULT_MARGIN = "0px 0px -8% 0px";

// One observer per (threshold) shared by every Reveal; each element registers a once-callback.
const observers = new Map<string, IntersectionObserver>();
const callbacks = new WeakMap<Element, () => void>();

function observe(
  el: Element,
  threshold: number,
  rootMargin: string,
  onReveal: () => void,
): () => void {
  const key = `${threshold}|${rootMargin}`;
  let io = observers.get(key);
  if (!io) {
    io = new IntersectionObserver(
      (entries, self) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          callbacks.get(entry.target)?.();
          callbacks.delete(entry.target);
          self.unobserve(entry.target);
        }
      },
      { threshold, rootMargin },
    );
    observers.set(key, io);
  }
  callbacks.set(el, onReveal);
  io.observe(el);
  return () => {
    callbacks.delete(el);
    io.unobserve(el);
  };
}

/**
 * Scroll reveal. Visible by default; only under html[data-js] does CSS hide `[data-reveal]` until
 * `data-revealed` is set (once, never re-hidden). `html[data-reveal-all]` (hydration failsafe) and
 * reduced motion force everything visible, so no content depends on this island running.
 */
export function Reveal({
  children,
  className,
  as: As = "div",
  delay = 0,
  variant = "default",
  threshold = 0.15,
  rootMargin = DEFAULT_MARGIN,
  "aria-label": ariaLabel,
}: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observe(el, threshold, rootMargin, () => setRevealed(true));
  }, [threshold, rootMargin]);

  const style =
    delay > 0 ? ({ "--reveal-delay": `${Math.min(delay, 240)}ms` } as CSSProperties) : undefined;
  return (
    <As
      ref={ref as never}
      className={className}
      style={style}
      aria-label={ariaLabel}
      data-reveal={variant === "default" ? "" : variant}
      data-revealed={revealed ? "" : undefined}
    >
      {children}
    </As>
  );
}
