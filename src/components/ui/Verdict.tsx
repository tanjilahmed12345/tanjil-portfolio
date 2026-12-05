import type { ReactNode } from "react";

export type VerdictKind = "accepted" | "running" | "live" | "error";

const LABEL: Record<VerdictKind, string> = {
  accepted: "Accepted",
  running: "Running",
  live: "Live",
  error: "Not sent",
};

interface VerdictProps {
  kind: VerdictKind;
  /** Overrides the default label; the text is always present so meaning never rides on colour. */
  children?: ReactNode;
  /** Plays the 160ms scale-in (used when a row flips to Accepted). */
  pop?: boolean;
  className?: string;
}

/** Verdict chip (design.md 5.2): mono 12px/600, 22px high, leading 12px inline-SVG glyph. */
export function Verdict({ kind, children, pop, className }: VerdictProps) {
  return (
    <span
      className={className ? `verdict ${className}` : "verdict"}
      data-verdict={kind}
      data-pop={pop ? "" : undefined}
    >
      {kind === "accepted" ? (
        <svg
          className="verdict-glyph"
          viewBox="0 0 12 12"
          width="12"
          height="12"
          aria-hidden="true"
        >
          <path
            d="M2.25 6.4 4.9 9l4.85-5.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : kind === "error" ? (
        <svg
          className="verdict-glyph"
          viewBox="0 0 12 12"
          width="12"
          height="12"
          aria-hidden="true"
        >
          <path
            d="M3 3l6 6M9 3 3 9"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <span className="verdict-dot" aria-hidden="true" />
      )}
      <span>{children ?? LABEL[kind]}</span>
    </span>
  );
}
