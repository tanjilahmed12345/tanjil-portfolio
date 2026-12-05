"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  MODAL_OPEN_ATTR,
  closeAction,
  closeArgs,
  needsScrollRestore,
  openArgs,
  parseProjectHash,
  stepArgs,
  stepSlug,
  type ScrollPoint,
} from "@/lib/dialog-hash";
import type { ProjectDialog as ProjectDialogView, ProjectDialogData } from "./ProjectDialog";

const SYNC_EVENT = "project-dialog:sync";
const LINK_SELECTOR = 'a[href^="#project-"]';

function supportsModal(): boolean {
  return (
    typeof HTMLDialogElement !== "undefined" &&
    typeof HTMLDialogElement.prototype.showModal === "function"
  );
}

function emit() {
  window.dispatchEvent(new Event(SYNC_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener("hashchange", onChange);
  window.addEventListener(SYNC_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(SYNC_EVENT, onChange);
  };
}

/**
 * Always-loaded host for the project dialog (spec 8.3). Dialog state is derived from
 * `location.hash` ("#project-<slug>" for a known slug), read through `useSyncExternalStore`, so
 * Back, Forward, typed hashes and our own history writes all converge on one source of truth.
 * Every `a[href^="#project-"]` on the page (card Details, hero rows, Experience chips) is
 * enhanced by one delegated click listener; without JS or `showModal` they stay plain anchors
 * that jump to the card.
 */
export function ProjectDialogLoader({ projects }: { projects: readonly ProjectDialogData[] }) {
  const slugs = useMemo(() => projects.map((p) => p.slug), [projects]);
  const getSnapshot = useCallback(() => parseProjectHash(location.hash, slugs), [slugs]);
  const slug = useSyncExternalStore(subscribe, getSnapshot, () => null);
  // The dialog (markup, motion, image handling) is a separate chunk, requested the first time a
  // project link is hovered, focused or clicked, or when the URL already names a project. It is
  // imported by hand rather than with next/dynamic: a failed request (offline, deploy swap) must
  // leave the page usable and be retried by the next interaction, not throw into an error boundary.
  // One attempt per request: a failure is dropped silently and nothing retries in the background.
  const [View, setView] = useState<typeof ProjectDialogView | null>(null);
  const chunk = useRef<"idle" | "loading" | "done">("idle");
  const opener = useRef<HTMLElement | null>(null);
  const previous = useRef<string | null>(null);
  const openedAt = useRef<ScrollPoint | null>(null);
  const rootTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const backPending = useRef(false);
  const backTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const loadChunk = useCallback(() => {
    if (chunk.current !== "idle") return;
    chunk.current = "loading";
    import("./ProjectDialog").then(
      (m) => {
        chunk.current = "done";
        setView(() => m.ProjectDialog);
      },
      () => {
        chunk.current = "idle";
      },
    );
  }, []);

  // A URL that already names a project (deep link, Forward) needs the dialog right away.
  useEffect(() => {
    if (slug !== null) loadChunk();
  }, [slug, loadChunk]);

  useEffect(() => {
    const load = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest(LINK_SELECTOR)) loadChunk();
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest(LINK_SELECTOR) : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      const target = parseProjectHash(link.getAttribute("href") ?? "", slugs);
      if (!target || !supportsModal()) return;
      event.preventDefault();
      opener.current = link;
      loadChunk();
      if (parseProjectHash(location.hash, slugs) !== target) {
        // Push on top of the current URL (no fragment navigation, so no scroll): Back, which is
        // also our Close, returns to exactly this URL and scroll position.
        history.pushState(...openArgs(target));
        emit();
      }
    };
    document.addEventListener("pointerover", load, { passive: true });
    document.addEventListener("focusin", load);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("pointerover", load);
      document.removeEventListener("focusin", load);
      document.removeEventListener("click", click);
    };
  }, [slugs, loadChunk]);

  // Tell the rest of the page a modal is open (the hero panel freezes behind it). A plain
  // attribute on <html> keeps the two components independent; it is removed on close and unmount.
  const modalOpen = View !== null && slug !== null;
  useEffect(() => {
    if (!modalOpen) return;
    const root = document.documentElement;
    root.setAttribute(MODAL_OPEN_ATTR, "");
    return () => root.removeAttribute(MODAL_OPEN_ATTR);
  }, [modalOpen]);

  // `history.back()` is asynchronous: until popstate the URL still describes the open entry, so
  // a second close in that window would go back twice. The flag lasts until the traversal lands.
  useEffect(() => {
    const settled = () => {
      backPending.current = false;
      clearTimeout(backTimer.current);
    };
    window.addEventListener("popstate", settled);
    return () => {
      window.removeEventListener("popstate", settled);
      clearTimeout(backTimer.current);
    };
  }, []);
  useEffect(() => {
    if (slug === null) {
      backPending.current = false;
      clearTimeout(backTimer.current);
    }
  }, [slug]);

  // Remember where the page was when the dialog opened (before anything can move it).
  useLayoutEffect(() => {
    // Only for a dialog we pushed (click, or Forward onto our entry): a deep link has no "before"
    // to return to, and the browser is still smooth-scrolling to its card at that moment.
    if (slug && !previous.current && closeAction(history.state, slug) === "back") {
      openedAt.current = { x: window.scrollX, y: window.scrollY };
      // Back to a URL with a fragment makes the browser scroll to it, smoothly under the page's
      // scroll-behavior. Make that scroll instant while the dialog is open, so the restore below
      // overrides it within the same frame (scroll events run before paint) instead of fighting it.
      clearTimeout(rootTimer.current);
      document.documentElement.style.scrollBehavior = "auto";
    }
  }, [slug]);

  // After the dialog closes, put the page back where it was and hand focus back: to the control
  // that opened it, or to the section heading when there was none (deep link) or it is gone or
  // hidden (for example filtered out).
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let frame = 0;
    let stop = () => {};
    if (previous.current && !slug) {
      const el = opener.current;
      const saved = openedAt.current;
      opener.current = null;
      openedAt.current = null;
      // A Back traversal can scroll to the URL's fragment or restore the position late, after
      // popstate. Re-assert the position the dialog was opened from until the page settles,
      // unless the user starts scrolling themselves.
      const settle = () => {
        const now = { x: window.scrollX, y: window.scrollY };
        if (needsScrollRestore(saved, now))
          window.scrollTo({ left: saved!.x, top: saved!.y, behavior: "instant" });
      };
      const restoreFocus = () => {
        const usable = el && el.isConnected && el.getClientRects().length > 0;
        if (usable) el.focus({ preventScroll: true });
        else document.getElementById("projects-title")?.focus({ preventScroll: true });
      };
      const settleAll = () => {
        settle();
        restoreFocus();
      };
      settleAll();
      frame = requestAnimationFrame(settle);
      rootTimer.current = setTimeout(
        () => document.documentElement.style.removeProperty("scroll-behavior"),
        400,
      );
      // The router's own history handling can still drop focus to <body> a moment later; if so,
      // put it back once.
      timers.push(
        setTimeout(() => {
          settle();
          if (document.activeElement === document.body || !document.activeElement) restoreFocus();
        }, 100),
      );
      const cancel = () => {
        cancelAnimationFrame(frame);
        timers.forEach(clearTimeout);
      };
      window.addEventListener("wheel", cancel, { passive: true, once: true });
      window.addEventListener("touchmove", cancel, { passive: true, once: true });
      stop = () => {
        window.removeEventListener("wheel", cancel);
        window.removeEventListener("touchmove", cancel);
      };
    }
    previous.current = slug;
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      stop();
    };
  }, [slug]);

  const close = useCallback(() => {
    const current = parseProjectHash(location.hash, slugs);
    if (!current) return;
    if (closeAction(history.state, current) === "back") {
      if (backPending.current) return;
      backPending.current = true;
      clearTimeout(backTimer.current);
      backTimer.current = setTimeout(() => {
        backPending.current = false;
      }, 500);
      history.back();
    } else {
      history.replaceState(...closeArgs());
      emit();
    }
  }, [slugs]);

  const step = useCallback(
    (direction: 1 | -1) => {
      const current = parseProjectHash(location.hash, slugs);
      if (!current) return;
      history.replaceState(...stepArgs(history.state, stepSlug(slugs, current, direction)));
      emit();
    },
    [slugs],
  );

  if (!View) return null;
  return <View projects={projects} slug={slug} onClose={close} onStep={step} />;
}
