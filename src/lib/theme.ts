import { THEME_COLORS } from "./theme-script";

export type Theme = "dark" | "light";

export function readTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

/** Server snapshot: the inline script has not run, so the default (dark) applies. */
export function readServerTheme(): Theme {
  return "dark";
}

/**
 * Re-render when the theme attribute changes (toggle, other tab, devtools). A `storage` event
 * for the `theme` key means another tab changed the choice: apply it here without re-persisting.
 */
export function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const onStorage = (e: StorageEvent) => {
    if (e.key !== "theme" || (e.newValue !== "light" && e.newValue !== "dark")) return;
    if (e.newValue !== readTheme()) setTheme(e.newValue);
  };
  window.addEventListener("storage", onStorage);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}

/** Attribute, the single theme-color meta (find-or-create) and the `themechange` event. */
function setTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", THEME_COLORS[theme]);
  window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
}

/**
 * Apply a theme: attribute, persisted choice and the single theme-color meta (find-or-create, the
 * same contract as the inline script). Dispatches `themechange` for the canvas to repaint.
 */
export function applyTheme(theme: Theme): void {
  setTheme(theme);
  try {
    localStorage.setItem("theme", theme);
  } catch {
    /* storage blocked: the choice lasts for this page view only */
  }
}
