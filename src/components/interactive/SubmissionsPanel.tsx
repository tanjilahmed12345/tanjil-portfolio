"use client";

import { Pause, Play } from "lucide-react";
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { MODAL_OPEN_ATTR } from "@/lib/dialog-hash";
import { Verdict } from "@/components/ui/Verdict";
import { useReducedMotion } from "@/lib/reduced-motion";
import { ordinal, type SubmissionRow } from "@/lib/submissions";

/** Spec 8.1: 5 rows, a new one every 2600ms, Running for 900ms. */
const VISIBLE = 5;
const FIRST_DELAY_MS = 2600;
const RUNNING_MS = 900;
const CYCLE_MS = 2600;
const GHOST_MS = 420; // outlasts the 400ms stack shift; the viewport edge clips it meanwhile
const TOUCH_HOLD_MS = 5000;

interface Item {
  uid: number;
  idx: number;
}
interface State {
  /** Newest first, never more than VISIBLE. */
  items: Item[];
  phase: "running" | "accepted";
  /** The row that just fell off the bottom, kept for its exit animation only. */
  ghost: Item | null;
  uid: number;
}
type Action = { type: "push"; total: number } | { type: "accept" } | { type: "clearGhost" };

function init(total: number): State {
  const n = Math.min(VISIBLE, total);
  // Server and client render the same first five, newest (#05) on top.
  const items = Array.from({ length: n }, (_, i): Item => ({ uid: n - 1 - i, idx: n - 1 - i }));
  return { items, phase: "accepted", ghost: null, uid: n };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "push": {
      const head = state.items[0];
      const next: Item = { uid: state.uid, idx: head ? (head.idx + 1) % action.total : 0 };
      const all = [next, ...state.items];
      return {
        items: all.slice(0, VISIBLE),
        phase: "running",
        ghost: all[VISIBLE] ?? state.ghost,
        uid: state.uid + 1,
      };
    }
    case "accept":
      return { ...state, phase: "accepted" };
    case "clearGhost":
      return state.ghost ? { ...state, ghost: null } : state;
  }
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const readHidden = () => document.hidden;

const CATEGORY_LABEL = { personal: "Personal", client: "Client" } as const;

function Cells({ row, index, link }: { row: SubmissionRow; index: number; link: boolean }) {
  return (
    <>
      <span className="sub-n">{ordinal(index)}</span>
      {link ? (
        <a className="sub-name" href={`#project-${row.slug}`}>
          {row.name}
        </a>
      ) : (
        <span className="sub-name">{row.name}</span>
      )}
      <span className="sub-lang">{row.primaryTech}</span>
      <span className="sub-type">{CATEGORY_LABEL[row.category]}</span>
    </>
  );
}

/**
 * Live submissions panel. Server render, no-JS and reduced motion all show the same static five
 * rows (all Accepted). With motion allowed a timer chain pushes the next project every 2600ms
 * (Running, then Accepted 900ms later). Every timer is cleared while the panel is paused (pointer
 * over it, focus inside, a project dialog open, scrolled out of view, tab hidden, "Pause animation" pressed), and the
 * remaining wait is kept so it resumes where it stopped. Rows sit at fixed slots moved with
 * transform, so the panel never changes size. Deliberately not aria-live: updates are decorative.
 */
export function SubmissionsPanel({ rows }: { rows: SubmissionRow[] }) {
  const total = rows.length;
  const [state, dispatch] = useReducer(reducer, total, init);
  const reduced = useReducedMotion();
  const hidden = useSyncExternalStore(subscribeVisibility, readHidden, () => false);
  const [inView, setInView] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touchHold, setTouchHold] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const remaining = useRef(FIRST_DELAY_MS);
  const touchTimer = useRef<number | undefined>(undefined);
  const firstUid = Math.min(VISIBLE, total);

  const active =
    total > VISIBLE &&
    !reduced &&
    !userPaused &&
    !hovered &&
    !focused &&
    !touchHold &&
    !modalOpen &&
    inView &&
    !hidden;

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1];
        if (last) setInView(last.isIntersecting);
      },
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // A project dialog open anywhere on the page freezes the rows, so closing it returns focus to
  // a link that still names the project it was opened from.
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setModalOpen(root.hasAttribute(MODAL_OPEN_ATTR));
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: [MODAL_OPEN_ATTR] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => () => window.clearTimeout(touchTimer.current), []);

  const phase = state.phase;
  useEffect(() => {
    if (!active) return;
    const startedAt = performance.now();
    let fired = false;
    const id = window.setTimeout(() => {
      fired = true;
      if (phase === "accepted") {
        remaining.current = RUNNING_MS;
        dispatch({ type: "push", total });
      } else {
        remaining.current = CYCLE_MS - RUNNING_MS;
        dispatch({ type: "accept" });
      }
    }, remaining.current);
    return () => {
      window.clearTimeout(id);
      if (!fired) {
        remaining.current = Math.max(0, remaining.current - (performance.now() - startedAt));
      }
    };
  }, [active, phase, total]);

  const ghost = state.ghost;
  useEffect(() => {
    if (!ghost) return;
    const id = window.setTimeout(() => dispatch({ type: "clearGhost" }), GHOST_MS);
    return () => window.clearTimeout(id);
  }, [ghost]);

  const ghostRow = ghost ? rows[ghost.idx] : undefined;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="Recent submissions"
      className="sub-panel"
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHovered(false);
      }}
      onPointerDown={(e) => {
        if (e.pointerType !== "touch") return;
        setTouchHold(true);
        window.clearTimeout(touchTimer.current);
        touchTimer.current = window.setTimeout(() => setTouchHold(false), TOUCH_HOLD_MS);
      }}
      onFocus={(e) => {
        // Focus on a row link holds the panel paused. Moving to the pause button (e.g. Shift+Tab
        // from a row) hands control to that button, so its pressed state is the only thing that
        // pauses: otherwise the panel would stay frozen while the button reads "not pressed".
        setFocused(!(e.target as HTMLElement).closest("[data-sub-pause]"));
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <div className="sub-top">
        <p className="sub-title">Submissions</p>
        <button
          type="button"
          className="sub-pause"
          data-sub-pause=""
          aria-pressed={userPaused}
          onClick={() => setUserPaused((p) => !p)}
        >
          {userPaused ? (
            <Play size={13} strokeWidth={2} aria-hidden />
          ) : (
            <Pause size={13} strokeWidth={2} aria-hidden />
          )}
          <span>Pause animation</span>
        </button>
      </div>
      <div className="sub-cols">
        <span>#</span>
        <span>Problem</span>
        <span>Lang</span>
        <span>Type</span>
        <span>Verdict</span>
      </div>
      <div className="sub-viewport">
        <div
          className="sub-stack"
          data-shift={state.uid > firstUid ? (state.uid % 2 ? "a" : "b") : undefined}
        >
          <ol className="sub-list">
            {state.items.map((item, slot) => {
              const row = rows[item.idx];
              if (!row) return null;
              const isNew = item.uid >= firstUid;
              const newest = slot === 0 && isNew;
              return (
                <li
                  key={item.uid}
                  className="sub-item"
                  data-new={isNew ? "" : undefined}
                  style={
                    {
                      transform: `translateY(calc(var(--sub-row) * ${slot}))`,
                      "--i": slot,
                    } as CSSProperties
                  }
                >
                  <div className="sub-row">
                    <Cells row={row} index={item.idx} link />
                    {newest && phase === "running" ? (
                      <Verdict key="running" kind="running" />
                    ) : (
                      <Verdict key="accepted" kind="accepted" pop={newest} />
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {ghostRow && ghost ? (
            <div key={ghost.uid} className="sub-row sub-ghost" aria-hidden="true">
              <Cells row={ghostRow} index={ghost.idx} link={false} />
              <Verdict kind="accepted" />
            </div>
          ) : null}
        </div>
      </div>
      <div className="sub-foot">
        <p>
          Showing {state.items.length} of {total}
        </p>
        <a className="sub-all" href="#projects">
          View all <span aria-hidden="true">→</span>
        </a>
      </div>
    </div>
  );
}
