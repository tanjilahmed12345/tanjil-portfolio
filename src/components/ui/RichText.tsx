import { Fragment } from "react";
import type { Mark, RichText as RichTextData } from "@/content/types";

interface RichTextProps {
  value: RichTextData;
}

/** Mark -> element. Class names are the hooks named in spec 5.5; utilities follow design.md. */
const MARK_CLASS: Record<Exclude<Mark, "strong">, string> = {
  figure: "mark-figure font-mono text-[0.94em] font-medium text-fg",
  title: "mark-title font-semibold text-fg",
};

/**
 * Renders rich-text segments: strings as plain text, marked segments as `<strong>` (strong) or
 * `<span class="mark-figure|mark-title">`. Server component; the concatenated text is the old
 * sentence exactly.
 */
export function RichText({ value }: RichTextProps) {
  return (
    <>
      {value.map((segment, index) => {
        if (typeof segment === "string") return <Fragment key={index}>{segment}</Fragment>;
        if (segment.mark === "strong") return <strong key={index}>{segment.text}</strong>;
        return (
          <span key={index} className={MARK_CLASS[segment.mark]}>
            {segment.text}
          </span>
        );
      })}
    </>
  );
}
