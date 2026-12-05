import type { ReactNode } from "react";
import type { SectionMeta } from "@/content/types";

interface SectionProps {
  section: SectionMeta;
  children?: ReactNode;
}

/**
 * Lettered section shell. Below xl the letter is an inline chip beside the title; from xl the
 * outlined letter sits in a sticky rail (design.md 4.4). The h2 is the jump and focus target.
 */
export function Section({ section, children }: SectionProps) {
  const headingId = `${section.id}-title`;
  return (
    <section
      id={section.id}
      aria-labelledby={headingId}
      className="section border-t border-line py-[var(--section-y)]"
    >
      <div className="mx-auto w-full max-w-[var(--container)] px-[var(--gutter)] 3xl:max-w-[var(--container-3xl)] xl:grid xl:grid-cols-[var(--rail)_minmax(0,1fr)] xl:gap-[var(--rail-gap)]">
        <div aria-hidden="true" className="section-rail hidden xl:block">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-fg-3">
            Problem {section.letter}
          </p>
          <p className="section-rail-letter">{section.letter}</p>
        </div>
        <div className="min-w-0">
          <div className="mb-[var(--block-gap)] flex items-center gap-4">
            <span
              aria-hidden="true"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-control font-mono text-sm font-semibold text-accent xl:hidden"
            >
              {section.letter}
            </span>
            <h2 id={headingId} tabIndex={-1} className="font-display text-display-lg text-fg">
              {section.title}
            </h2>
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}
