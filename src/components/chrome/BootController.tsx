"use client";

import { useEffect } from "react";

const INERT = "#main, .site-header, .site-footer, .skip-link";
const SKIP_FADE_MS = 160;
const MAX_MS = 1200;

/**
 * Hydration flag plus boot lifecycle. Every hydrated page sets <html data-hydrated> (which stops
 * the inline script's failsafes) and the `theme-ready` class (colour transitions switch on only
 * after hydration, so the first paint never animates). When the inline script armed the boot, this makes the page
 * inert, finishes when the CSS exit animation ends (or on skip: any key, click, Skip button), and
 * then removes data-boot, clears inert and records sessionStorage["boot-seen"].
 */
export function BootController() {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-hydrated", "");
    root.classList.add("theme-ready");
    const overlay = document.getElementById("boot");
    if (root.getAttribute("data-boot") !== "1" || !overlay) return;

    const targets = Array.from(document.querySelectorAll<HTMLElement>(INERT));
    targets.forEach((el) => el.setAttribute("inert", ""));
    overlay.querySelector<HTMLButtonElement>("[data-boot-skip]")?.focus({ preventScroll: true });

    let done = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      try {
        sessionStorage.setItem("boot-seen", "1");
      } catch {
        /* storage blocked: the head script already treats that as seen */
      }
      root.removeAttribute("data-boot");
      targets.forEach((el) => el.removeAttribute("inert"));
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && overlay.contains(focused)) focused.blur();
    };
    // True once the natural exit animation has begun: skipping then would swap animations and
    // bring the overlay back to full opacity, so it is a no-op.
    const fadingOut = () =>
      overlay.getAnimations().some((a) => {
        if ((a as CSSAnimation).animationName !== "boot-out") return false;
        const t = a.effect?.getComputedTiming();
        return !!t && Number(t.localTime ?? 0) >= Number(t.delay ?? 0); // past the start delay
      });
    /** Returns whether a skip was started. */
    const skip = (): boolean => {
      if (done || overlay.hasAttribute("data-leaving") || fadingOut()) return false;
      overlay.setAttribute("data-leaving", "");
      timers.push(setTimeout(finish, SKIP_FADE_MS));
      return true;
    };
    const onKey = (e: KeyboardEvent) => {
      // Leave browser shortcuts (reload, devtools, fullscreen, tab switching) alone.
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        /^F\d{1,2}$/.test(e.key) ||
        ["Shift", "Control", "Alt", "Meta"].includes(e.key)
      )
        return;
      if (skip()) e.preventDefault();
    };

    // Finish when the CSS exit animation completes; the timer is a ceiling, not the schedule.
    for (const anim of overlay.getAnimations()) {
      if ((anim as CSSAnimation).animationName === "boot-out") anim.finished.then(finish, () => {});
    }
    timers.push(setTimeout(finish, MAX_MS));
    const onClick = () => void skip();
    overlay.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      timers.forEach(clearTimeout);
      overlay.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      if (!done) {
        targets.forEach((el) => el.removeAttribute("inert"));
        overlay.removeAttribute("data-leaving");
      }
    };
  }, []);

  return null;
}
