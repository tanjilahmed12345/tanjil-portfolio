// Inline, synchronous head script. Runs before first paint, no network.
// Default theme is dark regardless of system preference (spec section 7).
// Reads localStorage["theme"] ("dark" | "light"); blocked storage falls back to dark.
// The theme-color meta is owned by this script (find-or-create), never rendered by React: React 19
// hoists <meta> and matches by content, so a JSX copy would be duplicated after hydration when the
// script changes its value. The theme toggle updates the same single node by querying for it.
//
// Boot condition (spec 8.7): data-boot="1" only if sessionStorage["boot-seen"] is unset (storage
// error = treat as seen), the hash is empty and reduced motion is not requested.
// Failsafes (spec 8.6, 8.7): unless <html data-hydrated> exists, at 2500ms the boot overlay is
// dropped and at 3000ms data-reveal-all forces every [data-reveal] element visible. Both deadlines
// are measured from navigation start (performance.now() is subtracted), not from script execution.

export const THEME_COLORS = { dark: "#0B0B0C", light: "#FAFAF8" } as const;

/** The boot and reveal failsafe deadlines, in milliseconds (spec 8.6, 8.7). */
export const BOOT_FAILSAFE_MS = 2500;
export const REVEAL_FAILSAFE_MS = 3000;

export const THEME_SCRIPT = `(function(){var d=document,e=d.documentElement,t="dark";try{var s=localStorage.getItem("theme");if(s==="light"||s==="dark")t=s}catch(x){}e.setAttribute("data-theme",t);e.setAttribute("data-js","1");var m=d.querySelector('meta[name="theme-color"]');if(!m){m=d.createElement("meta");m.setAttribute("name","theme-color");d.head.appendChild(m)}m.setAttribute("content",t==="light"?"${THEME_COLORS.light}":"${THEME_COLORS.dark}");try{if(!sessionStorage.getItem("boot-seen")&&!location.hash&&!matchMedia("(prefers-reduced-motion:reduce)").matches)e.setAttribute("data-boot","1")}catch(x){}var n=performance.now();setTimeout(function(){e.hasAttribute("data-hydrated")||e.removeAttribute("data-boot")},${BOOT_FAILSAFE_MS}-n);setTimeout(function(){e.hasAttribute("data-hydrated")||e.setAttribute("data-reveal-all","")},${REVEAL_FAILSAFE_MS}-n)})();`;
