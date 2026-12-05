// Inline, synchronous head script. Runs before first paint, no network.
// Default theme is dark regardless of system preference (spec section 7).
// Reads localStorage["theme"] ("dark" | "light"); blocked storage falls back to dark.
// The theme-color meta is owned by this script (find-or-create), never rendered by React: React 19
// hoists <meta> and matches by content, so a JSX copy would be duplicated after hydration when the
// script changes its value. The theme toggle updates the same single node by querying for it.
// T3 extends this with the boot condition and the failsafe timers (spec 8.6, 8.7).

export const THEME_COLORS = { dark: "#0B0B0C", light: "#FAFAF8" } as const;

export const THEME_SCRIPT = `(function(){var d=document,e=d.documentElement,t="dark";try{var s=localStorage.getItem("theme");if(s==="light"||s==="dark")t=s}catch(x){}e.setAttribute("data-theme",t);e.setAttribute("data-js","1");var m=d.querySelector('meta[name="theme-color"]');if(!m){m=d.createElement("meta");m.setAttribute("name","theme-color");d.head.appendChild(m)}m.setAttribute("content",t==="light"?"${THEME_COLORS.light}":"${THEME_COLORS.dark}")})();`;
