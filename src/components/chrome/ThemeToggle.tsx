"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { applyTheme, readServerTheme, readTheme, subscribeTheme } from "@/lib/theme";

/**
 * Icon swap is pure CSS keyed on <html data-theme>, so it can never mismatch on hydration. The
 * aria-label names the action and comes from useSyncExternalStore (server snapshot: dark).
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, readServerTheme);

  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="icon-btn theme-toggle"
      aria-label={`Switch to ${next} theme`}
      onClick={() => applyTheme(next)}
    >
      <Sun className="theme-icon theme-sun" size={20} strokeWidth={1.75} aria-hidden />
      <Moon className="theme-icon theme-moon" size={20} strokeWidth={1.75} aria-hidden />
    </button>
  );
}
