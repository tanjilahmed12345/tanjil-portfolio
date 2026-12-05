"use client";

import { Search } from "lucide-react";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
const isApple = () => /Mac|iPhone|iPad|iPod/.test(navigator.platform);

/**
 * Opens the command palette. T9 wires the dialog: until then the click only dispatches a
 * `palette:open` window event nobody listens to, so it can never throw. The kbd hint renders as
 * "Ctrl K" on the server and swaps to the Apple glyph after hydration without shifting layout.
 */
export function PaletteTrigger() {
  const apple = useSyncExternalStore(noop, isApple, () => false);
  return (
    <button
      type="button"
      className="palette-trigger"
      aria-label={`Search ${apple ? "⌘ K" : "Ctrl K"}`}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      onClick={() => window.dispatchEvent(new CustomEvent("palette:open"))}
    >
      <Search size={18} strokeWidth={1.75} aria-hidden />
      <span className="palette-text">Search</span>
      <kbd className="kbd" aria-hidden="true">
        {apple ? "⌘ K" : "Ctrl K"}
      </kbd>
    </button>
  );
}
