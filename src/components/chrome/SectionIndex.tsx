"use client";

import { useSyncExternalStore } from "react";
import { SECTIONS } from "@/content/sections";
import { SHORT_NAMES } from "@/lib/section-names";
import {
  getActiveSection,
  getServerActiveSection,
  lockActiveSection,
  subscribeActiveSection,
} from "@/lib/active-section";

export function useActiveSection(): string | null {
  return useSyncExternalStore(subscribeActiveSection, getActiveSection, getServerActiveSection);
}

/**
 * Desktop section index: letters A-H from md, letters plus names from xl. Hidden below md, where
 * the disclosure menu takes over. Native anchors do the scrolling; the click only pins the active
 * state so it does not flicker through the sections in between.
 */
export function SectionIndex() {
  const active = useActiveSection();
  return (
    <nav aria-label="Sections" className="section-index">
      <ul>
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-label={`${s.letter} ${s.label}`}
              aria-current={active === s.id ? "location" : undefined}
              data-active={active === s.id ? "" : undefined}
              data-tip={s.label}
              className="index-link"
              onClick={() => lockActiveSection(s.id)}
            >
              <span aria-hidden="true" className="index-letter">
                {s.letter}
              </span>{" "}
              <span aria-hidden="true" className="index-name">
                {SHORT_NAMES[s.id] ?? s.label}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Below md: the live "letter · name" of the active section. Visual only; the nav is the source. */
export function ActiveSectionLabel() {
  const active = useActiveSection();
  const section = SECTIONS.find((s) => s.id === active);
  return (
    <p aria-hidden="true" className="active-label">
      {section ? (
        <>
          <span className="text-accent">{section.letter}</span>
          <span className="text-fg-3"> · </span>
          <span>{SHORT_NAMES[section.id] ?? section.label}</span>
        </>
      ) : null}
    </p>
  );
}
