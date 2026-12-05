"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Decorative canvas behind the hero. The element is in the server HTML (so layout is known), the
 * engine is a separate chunk fetched once the browser is idle (1200ms ceiling). If a 2D context is
 * unavailable or the engine throws, the canvas unmounts silently and the hero is unaffected.
 */
export function HeroField() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    const hero = canvas?.closest<HTMLElement>("[data-hero]") ?? canvas?.parentElement;
    if (!canvas || !hero) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;

    const start = async () => {
      try {
        const { createField } = await import("./hero-field-engine");
        if (cancelled) return;
        const handle = createField(canvas, hero);
        if (handle) destroy = handle.destroy;
        else setFailed(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    let idle: number | undefined;
    let timer: number | undefined;
    if (typeof window.requestIdleCallback === "function") {
      idle = window.requestIdleCallback(() => void start(), { timeout: 1200 });
    } else {
      timer = window.setTimeout(() => void start(), 1200);
    }
    return () => {
      cancelled = true;
      if (idle !== undefined) window.cancelIdleCallback(idle);
      if (timer !== undefined) window.clearTimeout(timer);
      destroy?.();
    };
  }, []);

  if (failed) return null;
  return <canvas ref={ref} className="hero-canvas" aria-hidden="true" />;
}
