import type { ReactNode } from "react";
import type { SectionMeta } from "@/content/types";
import { Reveal } from "./Reveal";

interface SectionProps {
  section: SectionMeta;
  /** Right-aligned mono-label meta in the section header (design.md 4.4); hidden below sm. */
  meta?: ReactNode;
  children?: ReactNode;
}

/**
 * Lettered section shell. Below xl the letter is an inline chip beside the title; from xl the
 * outlined letter sits in a sticky rail (design.md 4.4). The h2 is the jump and focus target.
 * The header sequence reveals chip, title, meta at 0 / 60 / 120ms.
 */
export function Section({ section, meta, children }: SectionProps) {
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
          <div className="mb-[var(--block-gap)] flex items-end justify-between gap-6">
            <div className="flex min-w-0 items-center gap-4">
              <Reveal as="span" className="inline-flex xl:hidden">
                <span
                  aria-hidden="true"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-control font-mono text-sm font-semibold text-accent"
                >
                  {section.letter}
                </span>
              </Reveal>
              <Reveal delay={60} className="min-w-0">
                <h2 id={headingId} tabIndex={-1} className="font-display text-display-lg text-fg">
                  {section.title}
                </h2>
              </Reveal>
            </div>
            {meta ? (
              <Reveal
                delay={120}
                className="hidden shrink-0 pb-2 font-mono text-mono-label text-fg-3 sm:block"
              >
                {meta}
              </Reveal>
            ) : null}
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}
