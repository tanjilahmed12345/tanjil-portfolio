"use client";

import { useEffect, useRef, useState, type CSSProperties, type FocusEvent } from "react";
import { ArrowRight, X } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { SkillIcon } from "@/components/ui/SkillIcon";

export interface ExplorerItem {
  id: string;
  name: string;
  logo?: string;
  icon?: string;
  /** Slugs of the projects that use this skill, in project order. */
  slugs: readonly string[];
  /** Starts a new skills.ts category inside its layer: a line break in the chip cloud. */
  groupStart: boolean;
}
export interface ExplorerLayer {
  id: string;
  label: string;
  blurb: string;
  order: number;
  items: readonly ExplorerItem[];
  /** Generic request-path label on the connector that follows this layer (decorative). */
  linkLabel: string | null;
}
export interface ExplorerProject {
  slug: string;
  name: string;
  category: string;
}

interface StackExplorerProps {
  layers: readonly ExplorerLayer[];
  projects: readonly ExplorerProject[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Quality (cross-cutting)" -> ["Quality", "(cross-cutting)"]; text content is unchanged. */
function splitLabel(label: string): string[] {
  const at = label.indexOf(" (");
  return at === -1 ? [label] : [label.slice(0, at), label.slice(at + 1)];
}

/**
 * Compact panel: the chips row scrolls sideways. Chrome's own focus scroll leaves a partly clipped
 * link where it is when focus moves backwards, so keyboard focus scrolls the row until the link is
 * whole and clear of the edge fade (the scroller's `scroll-padding-inline`). The jump is instant
 * (never smooth) and the row has no scroll-snap, so nothing pulls the link back afterwards.
 */
function revealInRow(event: FocusEvent<HTMLDivElement>) {
  const row = event.currentTarget;
  const target = event.target;
  if (!(target instanceof HTMLElement) || row.scrollWidth <= row.clientWidth) return;
  const style = getComputedStyle(row);
  const padStart = parseFloat(style.scrollPaddingInlineStart) || 0;
  const padEnd = parseFloat(style.scrollPaddingInlineEnd) || 0;
  const rowBox = row.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  if (box.left < rowBox.left + padStart) {
    row.scrollTo({
      left: row.scrollLeft - (rowBox.left + padStart - box.left),
      behavior: "instant",
    });
  } else if (box.right > rowBox.right - padEnd) {
    row.scrollTo({
      left: row.scrollLeft + (box.right - (rowBox.right - padEnd)),
      behavior: "instant",
    });
  }
}

/**
 * Keeps `data-fade-start` / `data-fade-end` on the scrolling row true: the edge fade is drawn only
 * on a side that has more to scroll to, so it never covers the first or last link at the ends.
 */
function trackFades(row: HTMLDivElement | null): (() => void) | void {
  if (!row) return;
  const update = () => {
    const max = row.scrollWidth - row.clientWidth;
    row.toggleAttribute("data-fade-start", row.scrollLeft > 1);
    row.toggleAttribute("data-fade-end", row.scrollLeft < max - 1);
  };
  update();
  row.addEventListener("scroll", update, { passive: true });
  const ro = new ResizeObserver(update);
  ro.observe(row);
  for (const child of Array.from(row.children)) ro.observe(child);
  return () => {
    row.removeEventListener("scroll", update);
    ro.disconnect();
  };
}

/** Skills whose evidence lives outside the project list: link on to the contests section. */
const COMPETITIVE_IDS: ReadonlySet<string> = new Set(["c", "cpp"]);

/**
 * Stack explorer (spec 8.4), the one client island of the Stack section. It renders the six layers
 * of the request path itself (all 78 items are in the server HTML; each is a toggle button that is
 * inert but readable without JS), keeps `selected: SkillId | null`, shows the results panel, and
 * writes `data-skill-match` / `data-skill-dim` on the existing Project cards (never re-rendering
 * that section). The attributes are cleared on deselect, Esc, Clear and unmount.
 */
export function StackExplorer({ layers, projects }: StackExplorerProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const items = layers.flatMap((layer) => layer.items);
  const current = selected ? (items.find((item) => item.id === selected) ?? null) : null;
  const matches = current
    ? current.slugs.flatMap((slug) => projects.find((p) => p.slug === slug) ?? [])
    : [];

  // Cross-section highlight: attributes on the existing cards, derived from data-uses.
  useEffect(() => {
    if (!current || current.slugs.length === 0) return;
    const cards = Array.from(document.querySelectorAll<HTMLElement>("#projects [data-uses]"));
    for (const card of cards) {
      const uses = (card.dataset.uses ?? "").split(" ");
      if (uses.includes(current.id)) card.setAttribute("data-skill-match", "true");
      else card.setAttribute("data-skill-dim", "true");
    }
    return () => {
      for (const card of cards) {
        card.removeAttribute("data-skill-match");
        card.removeAttribute("data-skill-dim");
      }
    };
  }, [current]);

  // Esc clears, from inside the section or anywhere else on the page; it never competes with an
  // open dialog or anything that already handled the key.
  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.documentElement.hasAttribute("data-project-dialog-open")) return;
      // An open mobile menu owns Esc: it closes itself and the selection stays.
      if (document.getElementById("section-sheet")?.hidden === false) return;
      if (event.target instanceof Element && event.target.closest("dialog, [role='dialog']"))
        return;
      setSelected(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected]);

  // The panel sticks to the bottom once a skill is selected: bring the chip that was just chosen
  // clear of it (scroll-margin on the chips reserves the room).
  useEffect(() => {
    if (!selected) return;
    rootRef.current
      ?.querySelector<HTMLElement>(`button[data-skill="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  // The connector "packets" only travel while the path is on screen.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) root.setAttribute("data-inview", "");
      else root.removeAttribute("data-inview");
    });
    io.observe(root);
    return () => io.disconnect();
  }, []);

  const count = current?.slugs.length ?? 0;

  return (
    <div ref={rootRef} className="stack-explorer" data-selected={current ? "" : undefined}>
      <ol
        className="stack-path"
        aria-label="A request through the stack, from interface to foundations"
      >
        {layers.map((layer, index) => {
          const headingId = `stack-layer-${layer.id}`;
          return (
            <Reveal as="li" key={layer.id} className="stack-layer" threshold={0.05}>
              <div
                className="stack-node"
                data-layer={layer.id}
                role="group"
                aria-labelledby={headingId}
              >
                <div className="stack-head">
                  <span className="stack-index font-mono" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 id={headingId} className="stack-title font-display text-heading">
                    {splitLabel(layer.label).map((part, i) =>
                      i === 0 ? (
                        part
                      ) : (
                        <span key={part} className="stack-title-note font-mono">
                          {" "}
                          {part}
                        </span>
                      ),
                    )}
                  </h3>
                  <p className="stack-count font-mono text-mono-data">
                    {plural(layer.items.length, "skill", "skills")}
                  </p>
                  <p className="stack-blurb text-body-sm">{layer.blurb}</p>
                </div>
                <ul role="list" className="stack-items" aria-label={`${layer.label} skills`}>
                  {layer.items.flatMap((item) => {
                    const n = item.slugs.length;
                    const pressed = item.id === selected;
                    const chip = (
                      <li key={item.id} className="stack-item">
                        <button
                          type="button"
                          className="stack-chip"
                          aria-pressed={pressed}
                          data-skill={item.id}
                          data-used={n > 0 ? "" : undefined}
                          onClick={() => setSelected(pressed ? null : item.id)}
                        >
                          <span
                            className="stack-tile"
                            data-kind={item.logo ? "logo" : "icon"}
                            aria-hidden="true"
                          >
                            {item.logo ? (
                              // eslint-disable-next-line @next/next/no-img-element -- spec 5.4: plain <img> with explicit dimensions
                              <img
                                src={`/images/skills/${item.logo}.svg`}
                                width={18}
                                height={18}
                                alt=""
                                loading="lazy"
                                decoding="async"
                              />
                            ) : item.icon ? (
                              <SkillIcon icon={item.icon} size={18} />
                            ) : null}
                          </span>
                          <span className="stack-chip-name">
                            {item.name}
                            {/* The count joins the accessible name as inline text (WCAG 2.5.3 label in name). */}
                            {n > 0 ? (
                              <span className="stack-sr">
                                , used in {plural(n, "project", "projects")}
                              </span>
                            ) : null}
                          </span>
                          {n > 0 ? (
                            <span className="stack-chip-count font-mono" aria-hidden="true">
                              ×{n}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                    return item.groupStart
                      ? [
                          <li
                            key={`${item.id}-break`}
                            className="stack-break"
                            aria-hidden="true"
                          />,
                          chip,
                        ]
                      : [chip];
                  })}
                </ul>
              </div>
              {layer.linkLabel ? (
                <div
                  className="stack-link"
                  aria-hidden="true"
                  style={{ "--link-i": index } as CSSProperties}
                >
                  <span className="stack-link-line" />
                  <span className="stack-packet" />
                  <span className="stack-link-label font-mono text-mono-label">
                    {layer.linkLabel}
                  </span>
                </div>
              ) : null}
            </Reveal>
          );
        })}
      </ol>

      <div
        className="stack-panel"
        data-state={current ? (count > 0 ? "results" : "none") : "empty"}
      >
        <div className="stack-panel-main">
          {/* The live region is the summary sentence only: a change announces one line, not every link. */}
          <p role="status" className={current ? "stack-panel-line" : "stack-panel-hint"}>
            {current ? (
              <>
                <strong className="stack-panel-skill">{current.name}</strong>{" "}
                {count > 0 ? (
                  <span>is used in {plural(count, "project", "projects")}</span>
                ) : (
                  <span className="stack-panel-none">Not used in a listed project.</span>
                )}
              </>
            ) : (
              "Select a skill to see where it ships."
            )}
          </p>
          {current && (count > 0 || COMPETITIVE_IDS.has(current.id)) ? (
            <div className="stack-panel-scroll" ref={trackFades} onFocus={revealInRow}>
              {count > 0 ? (
                <ul role="list" className="stack-results" key={current.id}>
                  {matches.map((project, i) => (
                    <li key={project.slug} style={{ "--i": i } as CSSProperties}>
                      <a className="stack-result" href={`#project-${project.slug}`}>
                        <span className="stack-result-name">{project.name}</span>
                        <span className="stack-result-cat font-mono text-mono-label">
                          {project.category}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="stack-panel-links">
                {count > 0 ? (
                  <a className="stack-panel-link" href="#projects">
                    View in Projects
                    <ArrowRight aria-hidden="true" focusable="false" />
                  </a>
                ) : null}
                {COMPETITIVE_IDS.has(current.id) ? (
                  <a className="stack-panel-link" href="#competitive-programming">
                    See competitive programming
                    <ArrowRight aria-hidden="true" focusable="false" />
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
        {current ? (
          <button type="button" className="stack-clear" onClick={() => setSelected(null)}>
            <X aria-hidden="true" focusable="false" />
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}
