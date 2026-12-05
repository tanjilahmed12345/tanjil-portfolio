"use client";

import { useState, type ReactNode } from "react";

export type FilterKey = "all" | "personal" | "client";

interface ProjectFilterProps {
  counts: Record<FilterKey, number>;
  /** The server-rendered card grid. Passed through untouched, so every card stays in the HTML. */
  children: ReactNode;
}

const FILTERS: readonly { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "personal", label: "Personal" },
  { key: "client", label: "Client" },
];

/**
 * Category filter (spec 8.3): toggle buttons with `aria-pressed`, the choice written to the grid
 * wrapper's `data-filter` so CSS alone hides non-matching cards (`display:none`, which also takes
 * their links out of the tab order). Cards are never unmounted. A polite status line announces
 * the new count. The bar is hidden without JS (every card is then visible). The choice is local
 * state, not persisted.
 */
export function ProjectFilter({ counts, children }: ProjectFilterProps) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [changed, setChanged] = useState(false);
  const index = FILTERS.findIndex((f) => f.key === filter);
  const shown = counts[filter];

  return (
    <div className="project-section">
      <div className="project-filter">
        <div
          role="group"
          aria-label="Filter projects"
          className="filter-group"
          style={{ "--filter-index": index } as React.CSSProperties}
        >
          <span aria-hidden="true" className="filter-pill" />
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className="filter-btn"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setChanged(true);
              }}
            >
              <span>{label}</span> {/* space keeps the accessible name "All 11" */}
              <span className="filter-count font-mono">{counts[key]}</span>
            </button>
          ))}
        </div>
        <p role="status" className="sr-only">
          Showing {shown} {shown === 1 ? "project" : "projects"}
        </p>
      </div>
      <div
        className="project-grid-wrap"
        data-filter={filter}
        data-changed={changed ? "" : undefined}
      >
        {children}
      </div>
    </div>
  );
}
