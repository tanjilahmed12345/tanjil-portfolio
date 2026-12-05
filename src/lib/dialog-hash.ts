// Pure helpers for the project dialog's URL state (spec 8.3). The dialog is open exactly when
// location.hash is "#project-<slug>" for a known slug; these functions never touch `window`, so
// the island does the I/O and the rules stay unit-testable.

const PREFIX = "#project-";

/** The hash a closed deep-linked dialog leaves behind (the section anchor). */
export const SECTION_HASH = "#projects";

/** Attribute on <html> while a project dialog is open; other components may observe it. */
export const MODAL_OPEN_ATTR = "data-project-dialog-open";

/** History state written by a push we made; lets Close know a Back would undo exactly our entry. */
export interface DialogState {
  dialog: string;
}

/** Arguments for `history.pushState` / `replaceState`. */
export type HistoryArgs = [data: DialogState | null, unused: "", url: string];

export function projectHash(slug: string): string {
  return `${PREFIX}${slug}`;
}

/** The slug a hash points at, or null when it is not a dialog hash or the slug is unknown. */
export function parseProjectHash(hash: string, slugs: readonly string[]): string | null {
  if (!hash.startsWith(PREFIX)) return null;
  let slug = hash.slice(PREFIX.length);
  try {
    slug = decodeURIComponent(slug);
  } catch {
    return null;
  }
  return slugs.includes(slug) ? slug : null;
}

/**
 * Opening pushes one history entry on top of whatever URL the page had, so Back closes the dialog
 * and lands on exactly the URL (and scroll position) it was opened from. `pushState` never scrolls.
 */
export function openArgs(slug: string): HistoryArgs {
  return [{ dialog: slug }, "", projectHash(slug)];
}

/** Prev/next replace the entry, so the history length never grows while browsing. */
export function stepArgs(currentState: unknown, slug: string): HistoryArgs {
  return [isDialogState(currentState) ? { dialog: slug } : null, "", projectHash(slug)];
}

/**
 * Closing a dialog we pushed goes Back (one entry, restoring the previous URL); one that was
 * deep-linked has nothing to go back to inside the page, so it replaces its hash with the section.
 */
export function closeAction(currentState: unknown, slug: string): "back" | "replace" {
  return isDialogState(currentState) && currentState.dialog === slug ? "back" : "replace";
}

export function closeArgs(): HistoryArgs {
  return [null, "", SECTION_HASH];
}

export interface ScrollPoint {
  x: number;
  y: number;
}

/**
 * Whether the page has drifted from where the dialog was opened (a Back traversal can scroll to
 * the fragment or restore late). `saved` is null when the open position is unknown.
 */
export function needsScrollRestore(saved: ScrollPoint | null, now: ScrollPoint, tolerance = 1) {
  return (
    saved !== null &&
    (Math.abs(saved.y - now.y) > tolerance || Math.abs(saved.x - now.x) > tolerance)
  );
}

/** The slug before (-1) or after (+1) `slug` in data order, wrapping around the full list. */
export function stepSlug(slugs: readonly string[], slug: string, direction: 1 | -1): string {
  const index = slugs.indexOf(slug);
  if (index < 0 || slugs.length === 0) return slugs[0] ?? slug;
  return slugs[(index + direction + slugs.length) % slugs.length]!;
}

function isDialogState(value: unknown): value is DialogState {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { dialog?: unknown }).dialog === "string"
  );
}
