import type { RichText } from "@/content/types";

/** Joins the text of every segment (marks dropped). */
export function richToPlain(rt: RichText): string {
  return rt.map((segment) => (typeof segment === "string" ? segment : segment.text)).join("");
}
