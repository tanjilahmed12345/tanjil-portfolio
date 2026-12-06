# Tasks — Portfolio v2

Spec: [docs/specs/portfolio-v2.md](specs/portfolio-v2.md) (referred to as "spec" below). Visual source of truth: [docs/specs/design.md](specs/design.md). Branch: `redesign-v2`.
Statuses: PLANNED, IN_PROGRESS, IN_REVIEW, DONE, BLOCKED. The orchestrator updates status and "Current step"; coders never mark their own work DONE.
Pipeline per task: coder -> tester (qa-expert) -> reviewer (code-reviewer). Tier: all Standard unless noted. Every task must leave `npm run typecheck && npm run lint && npm test && npm run build` green and the site runnable (`npm run dev`).
Sequence: T1 -> T2 -> T3 -> (T4, T5, T6, T7, T8 in any order after T3; T6 before T9) -> T9 -> T10. Default order is numeric.
Common rules for every task: read the spec sections named in the task and the matching part of design.md first; follow section 8 contracts exactly; add the e2e specs listed; do not add dependencies not in spec section 2; never write secrets; run commands from the repo root.

---

## T1 — Scaffold Next.js/TS/Tailwind/tooling, remove CRA, tokens, fonts, layout shell
- Status: DONE
- Current step: APPROVED after 2 review rounds; committed
- Tier: Large (replaces the build system) | Coder: frontend-developer | Depends on: design.md exists
- Spec: sections 2, 3, 4, 7, 12, 13; design.md (tokens, type scale, shell)
- Scope (create/change):
  - `package.json` (new scripts per spec 12, deps per spec 2, `engines`), `package-lock.json` regenerated via `npm install`; delete `node_modules/react-scripts` by reinstalling.
  - Config: `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts` (node env, alias `@`), `playwright.config.ts` (3 projects, webServer on :3100), `.gitignore`, `.prettierignore`, `.env.example`, `vercel.json`.
  - `src/app/layout.tsx` (fonts via `next/font/google`: Bricolage Grotesque, Geist, Geist Mono with `--font-display/--font-sans/--font-mono`; `<html lang="en" data-theme suppressHydrationWarning>`; skip link; inline theme script from `src/lib/theme-script.ts`), `src/app/globals.css` (`@import "tailwindcss"`, `@theme` tokens and both theme blocks copied from design.md, reduced-motion base rules, `scroll-padding-top`), `src/app/page.tsx` (placeholder `<main id="main">` with `h1` and one visible line), `src/components/ui/Section.tsx`, `src/content/sections.ts`, `src/lib/contrast.ts` (`CONTRAST_PAIRS` from design.md).
  - Delete: `src/{App.jsx,index.jsx,components,context,data,hooks,styles,utils}`, `public/{index.html,manifest.json,robots.txt,sitemap.xml}`, local `build/`. The old content stays available via `git show main:src/data/<file>` for T2; do NOT port content in T1.
  - Tests: `tests/unit/theme-script.test.ts`, `tests/unit/contrast.test.ts`; `e2e/smoke.spec.ts` (page loads, one `h1`, no console errors), `e2e/helpers.ts`.
- Out of scope: any real section content, header/footer, interactive features, metadata beyond a title, public asset cleanup.
- Acceptance criteria:
  1. `npm ls react-scripts three framer-motion emailjs-com react-icons` shows none installed; `grep -R "react-scripts\|framer-motion\|from \"three\"" package.json src` has no matches.
  2. `package.json` scripts match spec 12 exactly (keys and values); `typescript` resolves to 5.9.x and `eslint` to 9.x (`npm ls typescript eslint`).
  3. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` exit 0; build output shows route `/` as static.
  4. `npm run dev` serves `/` with HTTP 200 and the three font CSS variables defined on `<html>` (verified in e2e via `getComputedStyle`).
  5. Theme script unit tests: default dark with empty storage; stored `light` honoured; blocked storage (throwing getter) falls back to dark; sets `data-js="1"`.
  6. `contrast.test.ts` passes for every declared pair in both themes (>= 4.5:1 text, >= 3:1 UI).
  7. e2e `smoke` passes on `desktop` and `mobile` projects against `npm run build && npm run start`; `data-theme="dark"` is present at `domcontentloaded`; with `localStorage.theme="light"` pre-set it is `light` at `domcontentloaded`.
  8. Verified: `next/font` build succeeds (records whether the environment had network; if not, escalate per spec R1).
- Commands: `npm install && npm run typecheck && npm run lint && npm test && npm run build && npx playwright install chromium && npm run test:e2e`

## T2 — Typed content layer, parity tests, Codeforces snapshot script
- Status: DONE
- Current step: APPROVED after 2 review rounds; committed
- Tier: Large (all site data) | Coder: frontend-developer | Depends on: T1
- Spec: sections 5, 8.5 (data pipeline and transforms), 14
- Scope:
  - `src/content/{types,site,profile,about,experience,projects,skills,stack,achievements,coding-profiles,publications,education,activities,marquee}.ts` ported verbatim from `git show main:src/data/<file>`; `src/content/codeforces-rating.json` seeded by running `npm run cf:update`.
  - `src/lib/{slug,rich-text,duration,stats,stack,rating}.ts` (pure functions per spec).
  - `scripts/fetch-codeforces.mjs` and `package.json` scripts `cf:update`, `prebuild` (already declared in T1; implement the script here, T1 may stub it to exit 0).
  - `src/components/ui/RichText.tsx`, `src/components/ui/SkillIcon.tsx` (icon map, lucide).
  - Tests under `tests/unit/`: `content.integrity`, `stack`, `rating`, `duration`, `rich-text`, `stats`.
  - `e2e/parity.spec.ts` stub is added in the tasks that render each module (T4–T8); here only unit coverage.
- Out of scope: rendering any content on the page, components other than `RichText`/`SkillIcon`, the graph UI.
- Acceptance criteria:
  1. Counts match spec 14: 11 projects (5 personal/6 client), 33 highlights, 67 tech tokens, 4 source links; 9 skill groups/70 items (46 logo, 24 icon); 8 stack extras; 14 marquee words; 8 achievements (3 links); 7 coding profiles (4 linked); 2 publications; 3 education; 4 activities; 2 experience items (4+2 bullets); 3 about paragraphs, 4 stats, 4 facts; 8 sections A–H.
  2. Text fidelity: `richToPlain` of each of the 3 about paragraphs and 8 achievements equals the literal sentences in the source (test contains the literals); `&amp;` rendered as `&`; experience roles have no emoji.
  3. Every project `tech` token resolves via `normaliseStack`; an unknown token throws; `bKash / Nagad` and `i18n (EN / BN)` are not split; `nextjs` -> 5 projects (enjoying-mock, moneypilot, sunnah-cure, pharma-nest-bd, esmo-bd-group); `zod` -> enjoying-mock, pharma-nest-bd.
  4. Every project image and skill logo file exists; declared image dimensions match the file headers; all 45 files in `public/images/skills` are referenced; résumé PDFs in `public/` and `resume/` are byte-identical.
  5. `formatDuration("Aug 2024 – Jul 2026") === "2 yrs"`, `("May 2024 – Jul 2024") === "3 mos"`, `("Mar 2024 – Present", new Date(2026,10,1))` returns `"2 yrs 9 mos"` (inclusive months; corrected by orchestrator, Dec 2026 gives 10 mos), junk returns `""`.
  6. Codeforces: committed snapshot has 247 contests, first `newRating` 1398, last 1678, `maxRating` 1678, `rank` "expert"; `buildSeries` min 662/max 1678/domain `[600,1800]`; `validateSnapshot` rejects empty `contests`, non-increasing times and missing keys; `yearSummary` contest counts sum to 247.
  7. `node scripts/fetch-codeforces.mjs` with network disabled (e.g. `HTTPS_PROXY=http://127.0.0.1:9`) prints a warning, exits 0 and leaves the JSON file byte-unchanged (check with `git diff --exit-code src/content/codeforces-rating.json`); `--strict` exits 1; `npm run build` with `CF_REFRESH` unset makes no network call to codeforces.com.
  8. No `src/content` file imports React or `next/*`; `site.ts` is the only file reading `process.env`.
  9. `npm run typecheck`, `lint`, `test`, `build` pass.
- Commands: `npm run cf:update && npm run typecheck && npm run lint && npm test && npm run build`

<!-- Carry-over from T1 review for T3: reuse the theme-script find-or-create contract for the single meta[name=theme-color] (never render it in JSX, never use viewport.themeColor); the 500-byte inline-script cap may be relaxed for the boot/failsafe logic; anchor offset comes only from html scroll-padding-top. -->
## T3 — Site chrome: header, section index, progress, theme, footer, reveal primitives, intro boot
- Status: DONE
- Current step: tester PASS round 2; reviewer round 2 confirmed all app fixes, its one required item (type error in a test QA was mid-edit on) verified resolved by orchestrator (typecheck + lint clean); committed
- Tier: Standard | Coder: frontend-developer | Depends on: T1, T2
- Spec: sections 6, 7, 8.6, 8.7; design.md (header, footer, boot)
- Scope:
  - `src/components/chrome/{Header,SectionIndex,ScrollProgress,ThemeToggle,PaletteTrigger,Boot,Footer}.tsx` (`PaletteTrigger` renders the button; its click is a no-op until T9 wires the palette, but it must not throw and must have a working accessible name), `src/components/ui/{Reveal,CountUp}.tsx`, `src/lib/reduced-motion.ts`.
  - `src/app/layout.tsx` (mount header, boot, footer, skip link target, `data-hydrated` flag, inline-script extensions: boot condition, failsafe timers), `src/app/page.tsx` renders all 8 empty `Section` shells (letter, title) in order so navigation can be tested.
  - Tests: `tests/unit/theme-script.test.ts` (extended for boot condition), `e2e/chrome.spec.ts`.
- Out of scope: real section content, palette dialog behaviour, hero canvas.
- Acceptance criteria:
  1. Header shows letters A–H linking to `#about … #contact`; clicking one scrolls the target into view and the matching link gets `aria-current="location"` within 500ms (desktop); the target `h2` is not obscured by the header.
  2. Mobile 390px: index is in a disclosure menu (`aria-expanded` toggles, Esc closes and returns focus to the menu button); no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`).
  3. Theme toggle: toggles `data-theme`, persists to `localStorage.theme`, survives reload without flash (assert at `domcontentloaded`), updates `meta[name=theme-color]`, `aria-label` names the action.
  4. Scroll progress bar width reaches ~100% at page bottom (`getBoundingClientRect` / transform check) and is `aria-hidden`.
  5. Boot: with `sessionStorage` empty, no hash, no reduced motion -> overlay visible, completes and is gone within 1.4s, sets `sessionStorage["boot-seen"]="1"`; Escape/click/Skip dismiss it immediately; second load in the same session shows no overlay; with a `#about` hash or `reducedMotion:"reduce"` or JS disabled no overlay; while active `#main` is `inert`; failsafe: with the client bundle blocked (`page.route("**/_next/static/**", abort)`) the overlay disappears by 2.7s.
  6. Reveal: elements below the fold with `data-reveal` get `data-revealed` after scrolling; with JS disabled all are visible; with the client bundle blocked, `data-reveal-all` is set by 3.2s and elements are visible; reduced motion shows everything immediately.
  7. `CountUp`: SSR HTML contains the final value string; in reduced motion no animation; no layout shift (`PerformanceObserver` layout-shift sum <= 0.01 across a scroll-through).
  8. Footer shows `footerSubtitle`, GitHub, LinkedIn, mailto and résumé links and a working back-to-top anchor.
  9. `npm run typecheck`, `lint`, `test`, `build`, `test:e2e` pass; no console errors.
- Commands: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

<!-- Carry-over for T4+: component CSS lives in @layer components / base in globals.css (keep it that way); optional nits left from T3 review: guard CountUp setShown after unmount, move BootController inert assignment after getAnimations(), active-section lock lasts up to 5s when clicking the already-visible section. -->
## T4 — Hero: statement, submissions panel, canvas field
- Status: DONE
- Current step: APPROVED after 2 review rounds, tester PASS round 2; committed
- Tier: Standard | Coder: frontend-developer | Depends on: T3
- Spec: sections 6, 8.1; design.md (hero, field, judge rows)
- Scope: `src/components/sections/Hero.tsx`, `src/components/interactive/{SubmissionsPanel,HeroField}.tsx`, `src/components/ui/Verdict.tsx`, hero tweaks in `globals.css`, `src/app/page.tsx` mounts Hero; `e2e/hero.spec.ts`.
- Out of scope: opening the project dialog (the row link targets the hash only; the dialog arrives in T6), stats/count-up in About.
- Acceptance criteria:
  1. SSR HTML (`curl` or `javaScriptEnabled:false`) contains exactly one `h1`, `heroTagline`, `heroSubline`, `availability`, the 5 first project names as links to `#project-<slug>`, and a résumé download link; verdict text "Accepted" on all 5 rows.
  2. With JS: a new row appears about every 2.6s showing "Running" then "Accepted" ~0.9s later; the list never exceeds 5 rows; rows cover all 11 projects in data order over a full cycle (test with `page.clock` fast-forward); the panel height is constant (bounding box before/after) and layout-shift sum <= 0.01.
  3. The panel pauses on hover, on focus-within, when scrolled out of view, when `document.hidden` (dispatch `visibilitychange` with a stubbed value), and when "Pause animation" is pressed (`aria-pressed="true"`); no row changes during a 6s fast-forward while paused.
  4. Panel has `role=region` with the label, is not `aria-live`, and no column shows runtime/memory/score values (test asserts the header cells equal the allowed set).
  5. `reduced-motion` project: static 5 rows, no timers advancing rows, zero `requestAnimationFrame` calls in 500ms (init-script spy), canvas draws once.
  6. Canvas: exists and sized to the hero on `desktop`; `aria-hidden="true"`; pointer move over the hero changes canvas pixels (compare `toDataURL()` hashes before/after a synthetic move, desktop only); after scrolling past the hero, rAF call count in 500ms is <= 2; theme toggle redraws with new colours; with `HTMLCanvasElement.prototype.getContext` stubbed to return null the page still renders with no console errors.
  7. Mobile 390px: no horizontal overflow; canvas count <= 60 particles (exposed via `data-particles` on the canvas); coarse pointer has no pointer listeners.
  8. Initial JS budget not exceeded: `npm run budget` still passes if `scripts/check-budget.mjs` exists, otherwise record the First Load JS sizes in the PR (script is created in T10).
  9. axe: zero serious/critical on the page (dark and light).
  10. `npm run typecheck`, `lint`, `test`, `build`, `test:e2e` pass.
- Commands: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

## T5 — About (A) and Experience (B)
- Status: DONE
- Current step: tester PASS, reviewer APPROVE round 1 (2 recommended CSS tweaks applied by orchestrator, build + section e2e re-run green); committed
- Tier: Standard | Coder: frontend-developer | Depends on: T3
- Spec: sections 5.5, 8.6 (CountUp, Reveal), 14 (about, experience); design.md (sections A, B)
- Scope: `src/components/sections/{About,Experience}.tsx`, additions to `e2e/parity.spec.ts`, `e2e/chrome.spec.ts` tweaks if needed, `src/app/page.tsx`.
- Out of scope: Hero, stack, any other section.
- Acceptance criteria:
  1. About renders eyebrow, heading, 3 paragraphs with marked segments as `<strong>`/mark spans (text equals `richToPlain` literals), 4 stats, 4 facts (label + value) with their icons `aria-hidden`.
  2. Stats count up once on first view (value text changes from lower numbers to the final within 1.5s), the final strings "2+", "11", "2,000+", "2" appear verbatim; in reduced motion and with JS disabled the final strings are present immediately; each stat has an accessible name containing label and final value.
  3. Experience renders both roles in order with organisation, duration, computed length ("2 yrs", "3 mos"), and all 6 bullets verbatim; emoji prefixes are absent; list semantics (`ul/li`) used.
  4. Section headings: `h2` with letters A and B, `id`s `about` and `experience`, `aria-labelledby` set.
  5. Parity spec asserts the About and Experience rows of spec 14 against rendered text.
  6. No horizontal overflow at 390px and 320px; axe zero serious/critical (dark, light, mobile).
  7. `npm run typecheck`, `lint`, `test`, `build`, `test:e2e` pass.
- Commands: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

<!-- Carry-over for T6+: CountUp duration token is 1400ms vs spec 8.6 1100ms (accepted, design.md wins visually); dead CSS to remove in T10 cleanup: .badge:focus-visible rules, .about-badge-wrap class; Experience 'Related projects' chips link to #project-<slug> and must open the T6 dialog. -->
## T6 — Projects (C): filter, cards, dialog, deep link
- Status: DONE
- Current step: reviewer APPROVE (round 3); tester PASS (final run: 613 e2e passed x2, 208 unit); committed
- Tier: Standard | Coder: frontend-developer | Depends on: T3, T2
- Spec: sections 6, 8.3, 10 (images); design.md (section C, card, dialog)
- Scope: `src/components/sections/Projects.tsx`, `src/components/interactive/{ProjectFilter,ProjectDialog}.tsx`, `src/components/ui/Dialog.tsx`, `src/lib/dialog-hash.ts` (pure helpers: parse hash, build pushState args), `tests/unit/dialog-hash.test.ts`, `e2e/projects.spec.ts`, parity additions.
- Out of scope: stack highlighting (T7), palette "open project" (T9).
- Acceptance criteria:
  1. SSR HTML (JS disabled) contains all 11 project names, types, descriptions, 33 highlights, 67 tech chips, 11 live links, exactly 4 source links, and `next/image` `<img>` tags with `alt="Screenshot of the <name> website"`, width/height set; no filter bar visible without JS.
  2. Filter: All shows 11, Personal 5, Client 6 (visible cards counted); `aria-pressed` reflects the active filter; the status message updates; no console errors.
  3. Tall-capture hover: on `desktop`, hovering the Enjoying Mock card changes the image's computed transform to a negative translateY within 1s; keyboard focus inside the card does the same; `reduced-motion` project and mobile keep transform `none`.
  4. Dialog open via Details click: `dialog[open]` appears with the project name as `h3`, URL hash is `#project-<slug>`, focus is inside the dialog, background is inert (Tab 10 times keeps focus inside), Esc closes, hash returns to `#projects`, and `document.activeElement` is the Details control that opened it.
  5. Deep link: loading `/#project-moneypilot` opens the MoneyPilot dialog; `/#project-nope` opens nothing and logs no error; browser Back from an opened dialog closes it; prev/next cycle through all 11 in data order without adding history entries (`history.length` unchanged).
  6. Dialog shows large screenshot in a focusable scroll region with an accessible name, links to live site (and source when present) with `rel="noopener noreferrer"`; image error (route abort) shows the name fallback without a broken image.
  7. Lazy loading: the dialog chunk is not requested on initial load (network log) but is requested on first Details hover/click.
  8. All card images are lazy (`loading="lazy"`), none `priority`; a layout-shift sum <= 0.01 over a scroll-through.
  9. axe zero serious/critical with the grid, with a dialog open, dark and light, mobile 390px.
  10. `npm run typecheck`, `lint`, `test`, `build`, `test:e2e` pass.
- Commands: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

<!-- Carry-over for T7+: full e2e run is ~6.5 min at 4 workers (playwright.config.ts) - run targeted specs while developing and the full suite once at the end; never assert wall-clock budgets from navigation (measure in-page or use page.clock); when a test clicks something that may be mid-transition, don't compare scrollY read before the click (use clickRecordingScroll in e2e/helpers.ts); project dialogs open via #project-<slug> links anywhere on the page and the loader sets data-project-dialog-open on <html>. -->
## T7 — Stack (D): request-path layers, skill explorer, marquee
- Status: DONE
- Current step: reviewer APPROVE; tester PASS round 3 (743 e2e passed x2, 214 unit); committed. Deferred to T10: zustand.svg 123KB, client bundle budget check, revealInRow only on :focus-visible, dead space in results panel at 1024px with <=5 chips
- Tier: Standard | Coder: frontend-developer | Depends on: T6
- Spec: sections 5.3, 5.4, 8.4; design.md (section D, marquee)
- Scope: `src/components/sections/{Stack,Marquee}.tsx`, `src/components/interactive/StackExplorer.tsx`, `src/lib/stack.ts` additions (`projectsBySkill`, `getStackItems`), `tests/unit/stack.test.ts` extensions, `e2e/stack.spec.ts`, parity additions.
- Out of scope: Competitive programming section, palette.
- Acceptance criteria:
  1. SSR HTML contains 6 layers in order (Interface, Application & API, Data, Platform & delivery, Quality, Foundations) and all 78 stack items as buttons with text names; 45 distinct logo images load with width/height attributes and empty alt; 24+8 icon items render an `svg`.
  2. Clicking "Next.js" sets `aria-pressed="true"`, the results panel reads "used in 5 projects" with 5 chips, and exactly the 5 matching cards in `#projects` have `data-skill-match="true"` while the other 6 have `data-skill-dim="true"`; clicking again, Clear, or Esc removes all those attributes.
  3. Selecting a skill with 0 projects (e.g. "Mentoring") shows "Not used in a listed project." and dims nothing.
  4. Clicking a result chip opens that project's dialog (hash `#project-<slug>`).
  5. Item accessible names include the count (e.g. "React, used in 4 projects"); count badges match `projectsBySkill`.
  6. Marquee has 14 words visible to AT once (duplicate is `aria-hidden` and `inert`), animation pauses on hover/focus; `reduced-motion` project: animation `none`.
  7. Dimmed text contrast is >= 4.5:1 in both themes (computed in an e2e or unit check from tokens), or the implementation uses outline emphasis instead; documented in the PR.
  8. Mobile 390px: no horizontal overflow; items wrap; touch targets >= 24px.
  9. axe zero serious/critical (default, with a skill selected, dark/light, mobile).
  10. `npm run typecheck`, `lint`, `test`, `build`, `test:e2e` pass.
- Commands: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

## T8 — Competitive programming (E), Publications (F), Education & Leadership (G)
- Status: DONE
- Current step: reviewer APPROVE; tester round 4: no product defect, two load-sensitive older tests fixed by orchestrator (boot key test holds the CSS exit animation; count-up test drops the load-dependent 2000ms end-to-end bound, keeps the 1.5s motion bound); full desktop suite green afterwards; committed. Untested: Safari/Firefox rendering of the graph clip reveal (check on the Vercel preview)
- Tier: Standard | Coder: frontend-developer | Depends on: T3, T2
- Spec: sections 5, 8.5 (render), 14; design.md (sections E, F, G)
- Scope: `src/components/sections/{Competitive,Publications,EducationLeadership}.tsx`, `src/components/interactive/RatingGraph.tsx`, any `src/lib/rating.ts` additions needed by rendering (extend unit tests), `e2e/competitive.spec.ts`, parity additions.
- Out of scope: palette, contact, SEO.
- Acceptance criteria:
  1. Achievements: 8 cards with rich-text marks preserved; links only on #1, #2, #8 (`rel="noopener noreferrer"`); coding profiles: exactly 4 links rendered (GitHub, Codeforces, CodeChef, LightOJ) with icon images and names, no empty-href anchors.
  2. Graph SVG has `role="img"` and a `<title>` containing "247 contests", "1398", "1678"; the stat row and the "Rating by year" table are visible in SSR HTML (JS disabled); table year rows contest counts sum to 247; the snapshot date and a Codeforces API attribution link appear.
  3. Path draws on scroll: with JS and motion allowed the path's dashoffset decreases from ~1 toward 0 as it scrolls into view; at JS-disabled and `reduced-motion` the line is fully drawn (dashoffset 0 or no dasharray).
  4. Peak marker labelled "Peak 1678" is positioned at the max point (within 2px of the computed projection from `buildSeries`).
  5. Pointer scrub: moving the pointer across the plot updates the tooltip to the nearest contest (name, date, band, old -> new); tooltip stays within plot bounds; touch (mobile project) drag works; no layout shift.
  6. Keyboard: the `role="slider"` surface is focusable; ArrowRight/ArrowLeft change `aria-valuenow` by 1, PageDown/PageUp by 10, Home/End jump to 1 and 247; `aria-valuetext` contains contest name and ratings; Esc hides the tooltip.
  7. Rank bands rendered are exactly Newbie, Pupil, Specialist, Expert for the current data with text labels (not colour only).
  8. Publications: 2 entries with title, authors (the "Tanjil Ahmed" text highlighted), venue, IEEE links. Education: 3 entries; Activities: 4 entries with duration and description; section letters F and G; parity rows pass.
  9. 390px: graph scales without horizontal scroll and the table stays readable; axe zero serious/critical in all states including a focused slider.
  10. `npm run typecheck`, `lint`, `test`, `build`, `test:e2e` pass.
- Commands: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

## T9 — Command palette and Contact (H)
- Status: PLANNED
- Current step: (empty)
- Tier: Standard | Coder: frontend-developer | Depends on: T6, T7, T8 (needs all sections, projects dialog and header trigger)
- Spec: sections 8.2, 8.8; design.md (palette, contact)
- Scope: `src/components/interactive/{CommandPalette,ContactForm}.tsx`, `src/components/sections/Contact.tsx`, `src/lib/{palette,mailto,emailjs}.ts`, wire `PaletteTrigger`, `.env.example` check, tests `tests/unit/{palette,mailto,emailjs}.test.ts`, `e2e/{palette,contact}.spec.ts`.
- Out of scope: SEO/metadata, README, perf pass.
- Acceptance criteria:
  1. `Ctrl+K` (and `Meta+K` on a macOS user agent) opens the palette; the header trigger opens it too; the input is focused and empty; Esc closes and focus returns to the previously focused element; the palette chunk is not requested until first trigger hover/focus/shortcut/idle 3s.
  2. ARIA: input has `role=combobox`, `aria-expanded="true"`, `aria-controls`, and `aria-activedescendant` pointing at an existing `role=option` with `aria-selected="true"`; groups are labelled; the result-count `role=status` text updates.
  3. Filtering unit tests pass for `git`, `res`, `resume`, `mock`, `zzzz`, empty query ordering, stable ties, cap 40; e2e typing "git" selects GitHub first; "zzzz" shows "No results".
  4. Keyboard: ArrowDown/Up wrap, PageDown/Up by 5, Enter runs; Tab x10 keeps focus within the dialog; page does not scroll while open and layout does not shift on open/close.
  5. Actions: each Section item scrolls to its section and focuses its `h2`; each Project item opens that project's dialog; "Copy email" copies the address (Playwright `clipboard-read` permission) and announces "Email copied"; with `navigator.clipboard` removed it falls back and announces success or shows the address; "Download résumé" triggers a download of a PDF named `Tanjil_Ahmed_Resume.pdf`; theme item toggles theme; GitHub/LinkedIn items open the exact URLs in a new tab with `noopener`.
  6. Contact form validation: empty submit shows 4 field errors with `aria-invalid` and `aria-describedby`, an alert summary, focus on the first invalid field; invalid email, short message and boundary lengths (2/80, 3/120, 10/2000) behave per spec; errors clear on correction.
  7. Fallback path (keys absent, as in the production build): valid submit sets the status `data-mailto` to a `mailto:` URL for `profile.email` whose subject and body decode to the entered values, length <= 1800 even for a 2000-char message, and shows the fallback message with the address and a working copy button; fields are preserved.
  8. Honeypot: setting `company_website` (or submitting within 1.5s of load) sends nothing (no `window.location` change, no `fetch`) yet shows success UI.
  9. EmailJS path (unit tests with stubbed `fetch`): payload equals `{service_id, template_id, user_id, template_params:{user_name,user_email,subject,message}}` at `https://api.emailjs.com/api/v1.0/email/send`; HTTP 200 -> `sent`; 400/network error/timeout -> `error` with the "Open mail app instead" action and preserved fields.
  10. JS disabled: Contact shows the mailto link, résumé, GitHub, LinkedIn, availability, and the form posts via `action="mailto:…"`.
  11. axe zero serious/critical with palette open, form errors shown, dark/light, mobile.
  12. `npm run typecheck`, `lint`, `test`, `build`, `test:e2e` pass.
- Commands: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

## T10 — SEO/OG/manifest/sitemap, README, vercel.json, perf and a11y pass, asset cleanup
- Status: PLANNED
- Current step: (empty)
- Tier: Standard | Coder: frontend-developer | Depends on: T1–T9
- Spec: sections 9, 10, 11, 13, 16
- Scope:
  - `src/app/layout.tsx` metadata and JSON-LD, `src/lib/seo.ts`, `src/app/{manifest.ts,sitemap.ts,robots.ts,opengraph-image.tsx,icon.svg,apple-icon.png,not-found.tsx}`, `assets/og/*.ttf`, `tests/unit/seo.test.ts`, `e2e/{seo,nojs,a11y}.spec.ts`.
  - `scripts/check-budget.mjs`, `scripts/lighthouse.mjs`, `npm run budget`, `npm run lighthouse`.
  - `README.md` rewrite, `vercel.json` (framework nextjs), `.env.example`, `.github/workflows/screenshots.yml` (Node 22, `npm ci`, drop playwright pin).
  - Asset cleanup: delete `public/vendor/`, `public/images/tech-globe/`, `public/og-image.png`; regenerate `public/logo192.png`/`logo512.png` only if design.md changes the mark; remove unused dependencies and files; final grep gates.
  - Fixes arising from the Lighthouse/axe runs (small, targeted).
- Out of scope: deployment, new features, content changes.
- Acceptance criteria:
  1. Rendered `/` HTML contains every tag in spec 9: exact title, description, keywords, canonical `https://tanjilahmed.vercel.app/`, 2 `rel=me`, robots containing `index`, `follow`, `max-image-preview:large`, the full OG set (`og:site_name` "Tanjil Ahmed Portfolio", `og:type` profile, `profile:first_name`, `profile:last_name`, title, description, url, image with width 1200/height 630/alt) and Twitter set; `meta[name=theme-color]` present.
  2. JSON-LD parses and matches the old Person object field for field plus the 3 added `sameAs` links; `<` is escaped in the serialised script.
  3. `/sitemap.xml` lists only `https://tanjilahmed.vercel.app/`; `/robots.txt` allows all and references that sitemap; `/manifest.webmanifest` is valid with 192/512 icons; the OG image URL returns 200 `image/png` at 1200x630 and builds with no network.
  4. JS disabled (`nojs.spec.ts`): every parity row (spec 14) is present as visible text; all external links have `rel` including `noopener`; résumé link returns 200 `application/pdf`.
  5. `npm run budget` passes (initial JS <= 150 KB gzip, CSS <= 30 KB, lazy chunks each < 40 KB) and prints a table; zero third-party requests on load (Playwright request log, excluding same-origin).
  6. `npm run lighthouse`: desktop Performance >= 95, mobile >= 90, Accessibility 100, Best Practices 100, SEO 100 (medians of 3), CLS <= 0.01, with the intro boot active. Record the scores in the PR. If a target is missed, fix or document the measured cause in the PR and mark the task BLOCKED for the orchestrator rather than lowering the target.
  7. axe (`wcag2a/aa`, 21, 22) zero serious/critical on: home dark, home light, palette open, dialog open, skill selected, mobile 390px; moderate/minor findings fixed or listed with justification.
  8. Layout-shift sum <= 0.01 and no console/page errors across the full-page scroll-through on `desktop`, `mobile` and `reduced-motion` projects.
  9. Cleanup: `grep -RIl "react-scripts\|framer-motion\|emailjs-com\|react-icons\|fontawesome\|tech-globe\|REACT_APP_" . --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git --exclude=package-lock.json` returns nothing (docs excluded only where they describe the migration); `public/vendor`, `public/images/tech-globe`, `public/og-image.png` do not exist; every file under `public/images/**` is referenced by code or content (script or test).
  10. `vercel.json` equals `{"$schema":"https://openapi.vercel.sh/vercel.json","framework":"nextjs"}`; README documents scripts, structure, content editing, Codeforces refresh, EmailJS setup, screenshots workflow, `npm run verify`; the screenshots workflow file parses as YAML and uses Node 22 with `npm ci`.
  11. `npm run format:check` passes.
  12. `npm run verify` exits 0 from a clean clone state (`rm -rf node_modules .next && npm ci && npx playwright install chromium && npm run verify`).
- Commands: `npm run verify && npm run lighthouse && npm run format:check`
