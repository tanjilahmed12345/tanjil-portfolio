# Portfolio v2 ("Accepted.") — Architecture & Feature Spec

Status: PLANNED. Branch: `redesign-v2`. Visual source of truth: `docs/specs/design.md` (tokens, type scale, per-section layout, motion timings). This spec owns architecture, data, behaviour contracts, quality gates and the task breakdown (`docs/tasks.md`). On visual questions design.md wins; on behaviour/architecture this spec wins.

Notation: `EMAIL` = the value of `profile.email` (copied verbatim from `src/data/profile.js` on `main`). The address is deliberately not repeated in docs; code reads it from the content module.

## 1. Goals and non-goals

Goals
- Replace the CRA/framer-motion/three.js site with a fast, accessible, highly interactive single-page portfolio on Next.js App Router, statically rendered.
- Concept "Accepted.": online-judge verdict motif; dark-first with a light theme; one "Expert blue" accent; verdict green for status only.
- Every fact in `src/data/*` survives (section 14 parity checklist).
- Core content (text, links, résumé) is usable with JavaScript disabled.
- Lighthouse: Performance >= 95 desktop / >= 90 mobile; Accessibility, Best Practices, SEO = 100. WCAG 2.2 AA. CLS <= 0.01.

Non-goals
- No backend, database, CMS, auth, analytics, cookies or third-party scripts. The only runtime third-party request is the optional EmailJS call on form submit (not active in production today). Google Fonts are self-hosted by `next/font` at build.
- No three.js/WebGL, no i18n, no blog, no extra routes, no deployment automation (human triggers Vercel).
- No invented content: no fabricated metrics (runtime, memory, test counts, visitor numbers), including in the judge-row motif.

Fixed by the owner (not reopened): Next.js latest stable + App Router + `src/app`; TypeScript strict; Tailwind v4; `motion`; `next/font/google` (Bricolage Grotesque, Geist, Geist Mono); Canvas 2D only; typed content modules; default theme dark.

## 2. Dependency policy and verified versions

Verified with `npm view` on 2026-12-05. Use caret ranges, commit `package-lock.json`, set `engines.node: ">=22.19"` (lighthouse needs >=22.19, vitest 5 needs >=22.12). Re-run `npm view <pkg> version` at T1 and take the then-current stable except where a pin applies.

| Package | Verified | Policy |
| --- | --- | --- |
| next | 16.5.0 | `^16.5.0`. Turbopack default; `next lint` no longer exists, so lint runs `eslint .`. |
| react, react-dom | 19.3.1 | `^19.3.1` |
| typescript | `latest` tag is 7.0.2 | **Pin `~5.9.3`.** `eslint-config-next@16.5.0` peer is `typescript >=4.8.4 <6.1.0`. Revisit when that widens. |
| tailwindcss, @tailwindcss/postcss | 4.3.5 | `^4.3.5`; CSS-first config (`@theme` in `globals.css`), no `tailwind.config.*`. |
| motion | 15.0.1 | `^15`; import from `motion/react`; use `LazyMotion` + `m.*` with `domAnimation`. Verify import paths against installed types. |
| lucide-react | 1.88.0 | `^1.88`; named imports only. No brand glyphs; use generic icons (5.4). |
| eslint | `latest` is 10.16.0; 9.x is 9.39.5 | **Pin `^9.39`.** `eslint-plugin-react` peer range stops at `^9.7`. |
| eslint-config-next | 16.5.0 | `^16.5.0`. Flat exports confirmed: `eslint-config-next/core-web-vitals`, `eslint-config-next/typescript`. |
| prettier | 3.10.2 | `^3`, keep existing `.prettierrc.json`. |
| vitest | 5.1.2 | `^5.1`; `environment: "node"` only (all unit-tested code is pure TS; no jsdom/RTL). |
| @playwright/test | 1.65.2 | `^1.65`; also supplies `playwright` for `scripts/screenshots.mjs`. |
| @axe-core/playwright | 4.14.1 | `^4.14` |
| lighthouse | 13.7.0 | `^13.7` devDependency, driven by `scripts/lighthouse.mjs`. |
| @types/node, @types/react, @types/react-dom | 26.6.11 / 19.3.3 | `@types/node@^22` (engines floor), `@types/react@^19`, `@types/react-dom@^19`. |

Runtime dependencies (final): `next react react-dom motion lucide-react`. Everything else is dev. Removed: `react-scripts framer-motion three react-icons emailjs-com @babel/plugin-proposal-private-property-in-object`. EmailJS is called with `fetch` (no SDK).

## 3. Directory layout (target)

```
/
  .env.example                       NEXT_PUBLIC_EMAILJS_{SERVICE_ID,TEMPLATE_ID,PUBLIC_KEY}=   CF_REFRESH=
  .github/workflows/screenshots.yml  kept (updated in T10)
  eslint.config.mjs  next.config.ts  postcss.config.mjs  tsconfig.json  vitest.config.ts  playwright.config.ts
  vercel.json                        framework nextjs
  docs/ specs/{portfolio-v2.md,design.md}  tasks.md
  e2e/                               *.spec.ts, helpers.ts
  tests/unit/                        *.test.ts
  scripts/ screenshots.mjs (kept)  fetch-codeforces.mjs  check-budget.mjs  lighthouse.mjs
  resume/                            untouched (PDF + .tex)
  assets/og/                         committed OFL font files for the OG image (no build-time network)
  public/ Tanjil_Ahmed_Resume.pdf  favicon.ico  images/{profile.jpg,logo.png,projects/*,coding-profiles/*,skills/*}
  src/
    app/        layout.tsx page.tsx globals.css manifest.ts sitemap.ts robots.ts opengraph-image.tsx icon.svg apple-icon.png not-found.tsx
    content/    types.ts site.ts profile.ts about.ts experience.ts projects.ts skills.ts stack.ts achievements.ts
                coding-profiles.ts publications.ts education.ts activities.ts marquee.ts sections.ts codeforces-rating.json
    lib/        rich-text.ts slug.ts duration.ts stack.ts rating.ts palette.ts mailto.ts emailjs.ts stats.ts seo.ts theme-script.ts contrast.ts
    components/
      chrome/       Header SectionIndex ScrollProgress ThemeToggle PaletteTrigger Boot Footer
      sections/     Hero About Experience Projects Stack Marquee Competitive Publications EducationLeadership Contact
      interactive/  SubmissionsPanel HeroField CommandPalette ProjectFilter ProjectDialog StackExplorer RatingGraph ContactForm
      ui/           Section RichText Reveal CountUp SkillIcon Verdict Dialog
```
Deleted in T1: `src/{App.jsx,index.jsx,components,context,data,hooks,styles,utils}`, `public/{index.html,manifest.json,robots.txt,sitemap.xml}`, untracked `build/`, CRA `eslintConfig`/`browserslist`/`homepage` in package.json. `public/logo192.png` and `logo512.png` stay until T10 decides on regenerated icons. Deleted in T10: `public/vendor/`, `public/images/tech-globe/`, `public/og-image.png` (after a grep proves no references). The old content stays readable via `git show main:src/data/<file>`; T2's coder ports from there, because T1 removes it from the working tree.

## 4. Rendering architecture

- One route `/` (`src/app/page.tsx`, `export const dynamic = "force-static"`). `sitemap.ts`, `robots.ts`, `manifest.ts`, `opengraph-image.tsx` are generated statically. No Route Handlers, Server Actions or middleware.
- Server Components by default. `"use client"` only for state, effects, refs/DOM or `motion`. Client islands never import whole content modules; server parents pass minimal serialisable props (section 6). No barrel `src/content/index.ts`.
- The build needs no network except Google Fonts (R1). Codeforces data is a committed JSON snapshot.
- Hash-only deep linking (`#project-<slug>`) keeps the route fully static (no `useSearchParams`).
- `next.config.ts`: `images.formats = ["image/avif","image/webp"]`, `poweredByHeader:false`, `reactStrictMode:true`, `headers()` with `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Frame-Options: DENY`. A strict CSP is Advisory (inline theme script and JSON-LD would need hashes); skip unless cheap.

## 5. Content data model (`src/content/*.ts`)

All modules export typed `const` data: no JSX, no React imports, no `process.env` except in `site.ts`. Types live in `src/content/types.ts`. Text is copied **verbatim** from `src/data/*` on `main` (en dashes, "·", "⭐" preserved; `&amp;` becomes `&`).

### 5.1 Types

```ts
export type Mark = "strong" | "figure" | "title";   // strong = old <b>; figure = .highlight1 (numbers); title = .highlight2 (names/titles)
export type RichSegment = string | { text: string; mark: Mark };
export type RichText = readonly RichSegment[];       // concatenated text == old sentence exactly

export type IconKey = string;                        // key into the SkillIcon lucide map (5.4)

export interface Profile { name: string; firstName: string; initials: string; title: string; footerSubtitle: string;
  heroTagline: string; heroSubline: string; availability: string; email: string; github: string; linkedin: string;
  resume: string; photo: string; logo: string }      // asset paths root-relative, e.g. "/images/profile.jpg"

export interface AboutContent { eyebrow: string; heading: string; paragraphs: readonly RichText[];
  stats: readonly { value: string; label: string }[];                  // value kept as display string, e.g. "2,000+"
  facts: readonly { icon: IconKey; label: string; value: string }[] }

export interface ExperienceItem { id: string; role: string; organization: string; duration: string; details: readonly string[] }
  // role: decorative emoji prefix stripped; duration verbatim, e.g. "Aug 2024 – Jul 2026"

export type ProjectCategory = "personal" | "client";
export interface Project { slug: string; name: string; category: ProjectCategory; projectType: string; description: string;
  highlights: readonly string[];                     // 3 per project today
  tech: readonly string[];                           // old `languages` split on " | ", order and exact text preserved
  stack: readonly SkillId[];                         // DERIVED in projects.ts via normaliseStack(); never hand-typed
  image: { src: string; width: number; height: number; alt: string };
  deployedLink: string; sourceCodeLink: string | null }

export type SkillId = string;
export type LayerId = "client" | "server" | "data" | "platform" | "quality" | "foundation";
export interface SkillItem { id: SkillId; name: string; logo?: string /* file stem in public/images/skills */; icon?: IconKey; color?: string }
export interface SkillGroup { category: string; items: readonly SkillItem[] }   // 9 groups, 70 items, order preserved
export interface StackLayer { id: LayerId; label: string; blurb: string; order: number }
export interface StackItem extends SkillItem { layer: LayerId; extra?: true }    // extra = not in skills.ts

export interface Achievement { id: string; text: RichText; link: string | null }
export interface CodingProfile { name: string; link: string; icon: string }      // link "" = hidden in UI but kept in data
export interface Publication { title: string; authors: string; venue: string; link: string }
export interface Education { institute: string; location: string; degree: string; year: string }
export interface Activity { role: string; organization: string; duration: string; icon: IconKey; description: string }
export interface SectionMeta { id: string; letter: "A"|"B"|"C"|"D"|"E"|"F"|"G"|"H"; label: string; title: string }

export interface RatingChange { contestId: number; contestName: string; rank: number; t: number /* epoch s */; oldRating: number; newRating: number }
export interface RatingSnapshot { handle: string; fetchedAt: string /* ISO */; rank: string; maxRank: string; rating: number; maxRating: number; contests: RatingChange[] }
```

### 5.2 Slug rule and ids
`slugify(s)`: NFKD-normalise, lowercase, replace each run of non-`[a-z0-9]` with `-`, trim `-`. Project slugs (asserted by test): `enjoying-mock, moneypilot, uni-cover-page-generator, sunnah-cure, pharma-nest-bd, esmo-bd-group, netbios-tech, greysheet, onesuite, bmboo-lighting, dermaquest`. Card anchor ids are `project-<slug>-card`; the dialog deep link is `#project-<slug>`. Experience ids: `technext-junior`, `technext-intern`. Achievement ids: `a1`..`a8` in source order. Skill ids are explicit in `skills.ts`, following `slugify` except: `C++`->`cpp`, `C#`->`csharp`, `Next.js`->`nextjs`, `Node.js`->`nodejs`, `React.js`->`react`, `Express.js`->`express`, `Tailwind CSS`->`tailwindcss`, `CSS3`->`css3`, `HTML5`->`html5`, `NextUI / HeroUI`->`heroui`, `SCSS / Sass`->`sass`, `GSAP / Motion`->`gsap`, `Prisma ORM`->`prisma`, `ASP.NET MVC / Razor`->`aspnet-mvc`, `JWT / SimpleJWT`->`jwt`, `Django REST Framework`->`django-rest-framework`, `Shopify / Liquid`->`shopify`, `axe-core (Accessibility)`->`axe-core`, `Internationalisation (i18n)`->`i18n`, `Django ORM`->`django-orm`. Ids are unique across skills plus stack extras (test).

### 5.3 Stack normalisation (`src/content/stack.ts` table, `src/lib/stack.ts` function)

`normaliseStack(languages: string): { tech: string[]; stack: SkillId[] }`: split on `" | "` only (never on `/`, because of "bKash / Nagad" and "i18n (EN / BN)"); trim; look up each token in `TOKEN_TO_SKILL` (exact, then case-insensitive); an unknown token **throws** (so content errors fail tests and the build); tokens mapped to `null` are skipped; the result is de-duplicated, first-seen order.

| Raw token | Skill id | Layer |
| --- | --- | --- |
| Next.js | nextjs | client |
| React | react | client |
| Astro | astro | client |
| Tailwind CSS | tailwindcss | client |
| Bootstrap | bootstrap | client |
| Zustand | zustand | client |
| jsPDF | jspdf | client |
| CSS | css3 | client |
| GSAP | gsap | client |
| Vite | vite | client, extra |
| html2canvas | html2canvas | client, extra |
| jQuery | jquery | client, extra |
| ApexCharts | apexcharts | client, extra |
| TypeScript | typescript | foundation |
| JavaScript | javascript | foundation |
| PHP 8.1 | php | foundation |
| i18n, i18n (EN / BN), i18n (EN / DE) | i18n | foundation |
| Django REST Framework | django-rest-framework | server |
| JWT | jwt | server |
| Zod | zod | server (API-boundary validation; skills.ts lists it under Frontend) |
| ASP.NET MVC 5, Razor | aspnet-mvc | server |
| Stripe | stripe | server, extra |
| bKash / Nagad | bkash-nagad | server, extra |
| PostgreSQL | postgresql | data |
| Neon | neon | data |
| Supabase | supabase | data |
| Prisma | prisma | data |
| WordPress | wordpress | platform |
| Shopify | shopify | platform |
| Liquid | liquid | platform, extra |
| WPForms | wpforms | platform, extra |
| Playwright | playwright | quality |
| axe-core | axe-core | quality |
| Custom Theme | `null` (descriptive, not a technology; still shown as a `tech` chip) | none |

All 67 raw tokens across the 11 projects must resolve (the test enumerates them). `EXTRA_STACK_ITEMS` has 8 entries (`vite, html2canvas, jquery, apexcharts, stripe, bkash-nagad, liquid, wpforms`) with display names Vite, html2canvas, jQuery, ApexCharts, Stripe, "bKash / Nagad", Liquid, WPForms and generic lucide icons.

Layer defaults for `skills.ts` items by category: Languages -> foundation; Frontend -> client (except `zod` -> server); Backend -> server; Databases & ORM -> data; DevOps & Platforms -> platform; Developer Tools -> platform; Testing -> quality; Concepts & Practices -> foundation; Soft Skills -> foundation. `getStackItems()` = skills items (with layer) plus extras (78 items). `projectsBySkill: Record<SkillId, slug[]>` is derived from `Project.stack`.

`STACK_LAYERS` in request-path order: `client` Interface, `server` Application & API, `data` Data, `platform` Platform & delivery, `quality` Quality (cross-cutting), `foundation` Foundations (languages, CS concepts, soft skills). Short blurbs are original UI copy written per design.md, not facts about the owner.

### 5.4 Icons
Keep the 45 SVG brand marks in `public/images/skills/` (`logo` = file stem; `django` and `django-orm` share `django.svg`). Render as plain `<img>` with width/height, `loading="lazy"`, `decoding="async"`, `alt=""` (the adjacent label names it). The 24 former Font Awesome skills become `icon` keys mapped in `components/ui/SkillIcon.tsx` to lucide icons, keeping their `color`: shadcn/ui `boxes`, Zod `check-check`, Recharts `line-chart`, jsPDF `file-text`, Supabase Auth/RLS `shield-check`, REST API Design `plug`, Cloudflare Workers `cloud`, cPanel `server`, Vitest `flask-conical`, Playwright `drama`, pytest `flask-round`, axe-core `accessibility`, Data Structures `network`, Algorithms `git-branch`, System Design `workflow`, Software Architecture `layers`, Technical SEO `search-check`, i18n `languages`, Web Accessibility `accessibility`, AI API Integration `bot`, Problem Solving `puzzle`, Team Collaboration `handshake`, Mentoring `presentation`, Leadership `compass`. About facts: `map-pin`, `graduation-cap`, `languages`, `trophy`. Activities: `code-2`, `users`, `presentation`, `gavel`. If a name does not exist in lucide 1.88, use the nearest and note it in the file. A unit test asserts every `icon` key resolves. `color` values are used only on decorative glyphs beside text and may be replaced by theme tokens if design.md requires.

### 5.5 Rich text
`richToPlain(rt)` joins segment text. `<RichText>` renders strings as text and marked segments as `<strong>` (strong), `<span class="mark-figure">` (figure), `<span class="mark-title">` (title); styling per design.md. Porting rule: `<b>` -> strong; `.highlight1` -> figure; `.highlight2` -> title; `{" "}` -> a literal space on the neighbouring string. Test: `richToPlain` of each about paragraph and achievement equals the expected sentence (literals copied from the source into the test).

### 5.6 Other modules
- `site.ts`: `SITE_URL="https://tanjilahmed.vercel.app"`; `SITE_TITLE="Tanjil Ahmed | Full-Stack Software Engineer"`; `SITE_DESCRIPTION` and `SITE_KEYWORDS` copied exactly from old `public/index.html`; `EMAILJS` (`serviceId/templateId/publicKey` from `process.env.NEXT_PUBLIC_EMAILJS_*`, default `""`) and `emailjsEnabled`.
- `sections.ts` (`SECTIONS`, fixed order): A `about` About; B `experience` Experience; C `projects` Projects; D `stack` Stack; E `competitive-programming` Competitive programming; F `publications` Publications; G `education` Education & Leadership; H `contact` Contact. Drives header index, palette, section wrappers.
- `marquee.ts`: the 14 `tapeWords`, verbatim.
- `coding-profiles.ts`: 7 entries, icon paths `/images/coding-profiles/<file>`; UI renders only entries with a non-empty `link` (4).
- `projects.ts` image `width/height` equal the real files: 1440x2600 for dermaquest, enjoying-mock, esmo-bd-group, netbios-tech, onesuite, pharma-nest-bd, sunnah-cure; 1440x900 moneypilot; 1440x1088 cover-page-generator; 1200x760 greysheet and bmboo-lighting. A unit test parses each file header and asserts the dimensions.
- `lib/duration.ts` `formatDuration(range, now = new Date())`: port of the old util with injectable `now`; "Aug 2024 – Jul 2026" -> `2 yrs`; "May 2024 – Jul 2024" -> `3 mos`; "Present" uses `now`; unparsable -> `""`. Inclusive-month rule as before. Static rendering would freeze a "Present" range at build time; none exists today.
- `lib/stats.ts` `parseStat("2,000+") -> { value: 2000, prefix: "", suffix: "+" }` (also "2+", "11", "2").

## 6. Component map

| Component | Kind | Notes |
| --- | --- | --- |
| `app/layout.tsx` | Server | fonts, `<html lang="en" data-theme suppressHydrationWarning>`, inline script, `rel=me` links, JSON-LD, skip link, metadata |
| `app/page.tsx` | Server | composes sections in `SECTIONS` order inside `<main id="main">` |
| `ui/Section`, `RichText`, `SkillIcon`, `Verdict` | Server | `Section` renders `<section id aria-labelledby>`, letter badge, `h2` (`tabIndex=-1`, jump/focus target) |
| `ui/Reveal`, `ui/CountUp`, `ui/Dialog` | Client | `Dialog` = shared native-`<dialog>` wrapper (palette, project dialog) |
| `chrome/Header` | Server shell | contains client `SectionIndex`, `ScrollProgress`, `ThemeToggle`, `PaletteTrigger`, mobile menu |
| `chrome/Boot` | Server markup + client `BootController` | CSS-driven (8.7) |
| `chrome/Footer` | Server | `profile.footerSubtitle`, links, year, back-to-top |
| `sections/Hero` | Server | statement, subline, availability, CTAs rendered on server; embeds `SubmissionsPanel` and `HeroField` islands |
| `sections/About, Experience, Publications, EducationLeadership, Marquee` | Server | `CountUp`/`Reveal` islands inside |
| `sections/Projects` | Server | renders every card with all text; islands `ProjectFilter`, `ProjectDialog` (lazy) |
| `sections/Stack` | Server | layers and items; island `StackExplorer` |
| `sections/Competitive` | Server | achievements, profiles, summary table; island `RatingGraph` (path precomputed server-side) |
| `sections/Contact` | Server | links and `ContactForm` client island |
| `interactive/CommandPalette` | Client, `next/dynamic` | code-split; trigger is eager and tiny |
| `interactive/HeroField` | Client, `dynamic({ ssr:false })` after idle | |

Props crossing server -> client are plain JSON: `PaletteSeed { sections: {id,letter,label}[]; projects: {slug,name,projectType,stack:string[]}[]; email; resume; github; linkedin }`; `ProjectDialogData[]` (slug, name, projectType, category, description, highlights, tech, image, deployedLink, sourceCodeLink); `SubmissionRow[]` (slug, name, category, primaryTech); `RatingGraphData` (8.5); `StackExplorerData { items:{id,name,layer}[]; projectsBySkill; projects:{slug,name}[] }`.

## 7. Theming

- `data-theme="dark"|"light"` on `<html>`; CSS sets `color-scheme` per theme. Tokens (`--color-*`, spacing, radii, fonts, shadows, rank bands, verdict colours) live in `globals.css` under `@theme` and `:root[data-theme=...]` exactly as in design.md. Tailwind variant: `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));`.
- Inline script (first child of `<head>`, synchronous, under 500 bytes, no network), source in `src/lib/theme-script.ts` and unit-tested with stubbed `document`/`localStorage`/`matchMedia`: reads `localStorage["theme"]` (`"dark"|"light"`, try/catch for blocked storage); **default is dark regardless of system preference**; sets `data-theme`; sets `data-js="1"`; evaluates the boot condition (8.7); sets `<meta name="theme-color">` content to the token value for the theme; arms the two failsafe timers (8.6, 8.7).
- Toggle: `<button>` whose `aria-label` names the action ("Switch to light theme" / "Switch to dark theme"); reads current theme with `useSyncExternalStore` from `document.documentElement.dataset.theme` (server snapshot "dark") to avoid hydration mismatch; writes `localStorage["theme"]`, the attribute and the theme-color meta; dispatches a `themechange` window event (the canvas listens). Colour transitions (<= 200ms) enable only after hydration (`theme-ready` class) and never under reduced motion.
- No flash: e2e sets stored `light`, loads, and asserts `data-theme="light"` is present at `domcontentloaded` (before hydration).

## 8. Behaviour contracts

Common rules. (a) Reduced motion = `matchMedia("(prefers-reduced-motion: reduce)")`, observed live. (b) Motion uses `transform`/`opacity` only. (c) Every control is a real `<button>`/`<a>` with a visible `:focus-visible` ring per design.md and a target >= 24x24 CSS px (WCAG 2.5.8; aim 44px on touch). (d) No feature may throw: e2e fails on any `pageerror` or `console.error`.

### 8.1 Hero: submissions panel and canvas field
Submissions panel (`SubmissionsPanel`, client)
- Input `rows: SubmissionRow[]` = all 11 projects in `projects.ts` order. Columns: ordinal `#01`..`#11`, project name (link to `#project-<slug>`), `primaryTech` (first `foundation` skill label in the project's stack, else first stack item), category label (Personal/Client), verdict. **No runtime/memory/score columns.**
- State: `visible` (max 5 rows, newest first), `phase` of the newest row (`"running" | "accepted"`), `paused`.
- Server render, no-JS and reduced motion: first 5 rows, all `Accepted`, static.
- Cycle (motion allowed): every 2600ms push the next row (wrapping) with verdict `Running` (pulse), flip to `Accepted` after 900ms. Entry animates `transform/opacity`; rows have fixed height so the panel never resizes (CLS 0).
- Paused (no timer ticks) while: pointer over panel, focus within panel, panel off-screen (IntersectionObserver, threshold 0.1), tab hidden, reduced motion, or the user pressed the panel's visible **"Pause animation"** `button[aria-pressed]` (WCAG 2.2.2). Resumes where it stopped.
- A11y: `role="region" aria-label="Recent submissions"`; rows in an `<ol>`; **not** `aria-live`; row links keyboard reachable; verdict is text, not colour alone.
- Row click/Enter sets the dialog hash (8.3).
- Failure: empty `rows` renders nothing (a build-time assert prevents it).

Canvas field (`HeroField`, client, loaded after `requestIdleCallback` with a 1200ms timeout fallback)
- `<canvas aria-hidden="true">` behind hero content, `pointer-events:none`; pointer tracked on the hero `<section>` (`pointermove`, passive).
- Particle/grid field per design.md; DPR capped at 1.5; count `clamp(round(area/9000), 30, 140)`, at most 60 below 768px viewport width; colours read from CSS custom properties on mount and on `themechange`.
- Pointer reactivity (repel/attract radius per design.md) is disabled for `(pointer: coarse)`, which gets slow ambient drift only.
- The rAF loop runs only while the hero intersects AND the tab is visible AND motion is allowed. Reduced motion: draw one static frame, no rAF, no pointer listeners. `ResizeObserver` resizes the canvas (coalesced to rAF).
- Adaptive quality: mean frame time over 60 frames > 24ms halves the particle count once; never re-grows.
- Failure: `getContext("2d")` null or init exception unmounts the canvas silently; hero text and panel are unaffected.
- Tests: e2e asserts the canvas exists on desktop; with an `addInitScript` rAF counter it asserts about zero rAF calls over 500ms after scrolling past the hero, and zero in the reduced-motion project.

### 8.2 Command palette (`CommandPalette`, client, lazy)
- Open: `Cmd+K` (macOS) / `Ctrl+K` (others) anywhere (`preventDefault`), or the header `PaletteTrigger` (`aria-haspopup="dialog"`, label "Search"). The `<kbd>` hint is added after mount from `navigator.platform`/`userAgent` (SSR renders only the label). Palette code loads on the first of: trigger `pointerenter`/`focus`, first shortcut keydown, or 3s idle.
- Container: native `<dialog>` + `showModal()` (focus trap, inert background, Esc closes), `aria-label="Command palette"`. On close, focus returns to the element focused before opening (stored `document.activeElement`, restored in the `close` event). Page scroll locked while open (`html[data-scroll-lock]` with `scrollbar-gutter: stable`, no shift).
- ARIA 1.2 combobox: `<input type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant aria-autocomplete="list" aria-label="Search commands" autocomplete="off" spellcheck="false">`; `<ul id="palette-list" role="listbox">` of `role="group"` (labelled) containing `role="option"` items with ids and `aria-selected`; a visually hidden `role="status"` announces "N results" / "No results" (debounced 200ms).
- Items `PaletteItem { id; group: "Actions"|"Sections"|"Projects"|"Links"; label; hint?; keywords: string[]; kind; payload }`, built client-side from `PaletteSeed`:
  - Sections (8): "Go to A About" .. "Go to H Contact". Action: close, scroll to the section (instant under reduced motion), focus its `h2`.
  - Projects (11): "Open project: <name>", keywords = projectType words plus stack labels. Action: close, set the dialog hash.
  - Actions: "Copy email" (`navigator.clipboard.writeText(email)`; on rejection or missing API fall back to a hidden `<textarea>` + `document.execCommand("copy")`; if that fails show the address selected with a `mailto:` link; always announce via `role="status"`: "Email copied" / "Copy failed, address shown"); "Download résumé" (programmatic `<a href="/Tanjil_Ahmed_Resume.pdf" download>` click); "Toggle theme" (hint shows the current theme).
  - Links: "Open GitHub", "Open LinkedIn" (new tab, `rel="noopener noreferrer"`), "Send email" (`mailto:`).
- Filtering: pure `filterPalette(items, query): PaletteItem[]` in `lib/palette.ts`. Normalise = NFKD, strip combining marks, lowercase, collapse whitespace. Empty query: all items in group order (Actions, Sections, Projects, Links). Otherwise split into tokens; every token must score > 0 or the item is excluded; per-token score on `label` then `keywords`: label prefix 100; label word-start 80; label substring 60; keyword word-start 50; keyword substring 40; in-order subsequence of the label 20. Sum scores, sort descending, ties by original index (stable), cap 40. Examples under test: `"git"` -> GitHub first; `"res"` -> Download résumé first; `"mock"` -> Enjoying Mock first; `"resume"` matches "résumé" (accent folding); `"zzzz"` -> `[]`.
- Keyboard: ArrowDown/ArrowUp move selection with wrap; PageDown/PageUp move by 5 (Home/End stay as text-caret keys); Enter runs the selected item; Esc closes (native); typing always stays in the input; hover sets selection; click runs. Selection resets to the first result when the query changes; the selected option scrolls into view (`block:"nearest"`).
- Focus: on open the input is focused and empty; Tab/Shift+Tab never leave the dialog (e2e presses Tab 10 times and asserts focus stays inside).
- Reduced motion: no open/close animation. Failure: if `HTMLDialogElement.prototype.showModal` is missing, render nothing and hide the trigger.

### 8.3 Projects: filter, cards, dialog, deep link
Filter (`ProjectFilter`, client)
- A `role="group" aria-label="Filter projects"` of toggle buttons (`aria-pressed`): All (11), Personal (5), Client (6); counts rendered from data. Default All. The choice is written to the grid's `data-filter`; CSS hides non-matching cards (`[data-filter=personal] [data-category=client]{display:none}`), so cards remain server-rendered. A visually hidden `role="status"` says "Showing N projects". Without JS the filter bar is hidden (`html:not([data-js]) .filter-bar{display:none}`) and every card shows. The filter is not persisted in the URL. The grid has a `min-height` so the page does not collapse when the filter shrinks the list.

Cards (server-rendered `<article id="project-<slug>-card" data-project-slug data-category data-uses="<space-separated stack ids>">`)
- In server HTML and not `display:none` in the default state: name, projectType, description, all 3 highlights, `tech` chips, "Live site" link (`deployedLink`, `target=_blank`, `rel="noopener noreferrer"`), "Source" link when non-null, and a "Details" control (`<a href="#project-<slug>">` enhanced to open the dialog). Visual density of the highlights (clamp, reveal on hover) is design.md's call; the DOM text stays accessible.
- Image: `next/image` with explicit `width`/`height` from data, `sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"`, `quality={70}`, lazy, no `priority`, `alt="Screenshot of the <name> website"`. Frame: fixed aspect ratio per design.md, `overflow:hidden`, `container-type:size`, image `object-position: top`.
- Tall captures (height/width > 1.2; 7 of 11): on card `:hover` and `:focus-within` the image translates `translateY(calc(-100% + 100cqh))` with `transition: transform calc(var(--img-ratio) * 2.4s) linear` (pure CSS; `--img-ratio` = height/width inline); on leave it returns in 400ms. Reduced motion and `(hover: none)`: no scrolling, static top crop. Short captures (moneypilot, cover page, greysheet, bmboo): `object-fit: cover`.

Dialog (`ProjectDialog`, client, `next/dynamic`; loads on first "Details" `pointerenter`/click, on a matching hash at load, or on idle)
- Native `<dialog>` + `showModal()` via `ui/Dialog`; `aria-labelledby` = `h3` project name, `aria-describedby` = description. Content: larger screenshot in a scrollable region (`tabIndex=0`, `role="region"`, `aria-label="<name> screenshot, scrollable"`), type, description, highlights, tech chips, links, previous/next buttons (wrap, always across all 11 in data order), close button (`aria-label="Close project details"`).
- State derives from `location.hash === "#project-<slug>"` for an existing slug. Opening from a card, hero row, palette or stack chip calls `history.pushState({ dialog: slug }, "", "#project-<slug>")` then syncs; listeners on `popstate` and `hashchange`. Closing via button/Esc/backdrop: if `history.state?.dialog === slug` call `history.back()`, else `history.replaceState(null, "", "#projects")`. Prev/next use `replaceState`. An unknown slug in the hash is ignored silently.
- Focus: on open, focus the dialog title (`tabIndex=-1`); on close, return to the invoking element (stored before open). On deep-link load there is no invoker, so focus the `#projects` heading. e2e: open from card, Esc, assert `document.activeElement` is the same Details control.
- Esc, backdrop click and the close button close; Tab cycles inside.
- Reduced motion: no scale/translate transition.
- Failure: image `onError` hides the image and shows the project name in the frame. Missing `showModal`: Details links fall through to the card anchor.

### 8.4 Stack explorer
- Server renders the 6 layers in `STACK_LAYERS` order as an `<ol>` (request path) of layers, each a `<ul>` of items, all text present without JS. Each item is a `<button type="button" aria-pressed="false">` (inert but readable without JS).
- State `selected: SkillId | null`. Select via click/Enter/Space; selecting the same item, the "Clear" button, or Esc (focus inside the section) clears.
- Effects: (1) item `aria-pressed="true"` plus accent style; (2) a results panel (`role="status" aria-live="polite"`) reads "<Skill> is used in N project(s)" followed by chips linking to `#project-<slug>` (opening the dialog), or "Not used in a listed project." for N=0; (3) in `#projects`, cards whose `data-uses` includes the id get `data-skill-match="true"` and all others `data-skill-dim="true"` (set with `querySelectorAll`, cleared on deselect and unmount). Dimming is reduced opacity only (never hides); dimmed text must still meet 4.5:1, otherwise design.md must switch to outline emphasis on matches. With N=0 nothing is dimmed.
- Each layer header shows "N skills"; an item used by projects shows a count badge; its accessible name includes it ("React, used in 4 projects").
- Reduced motion: no staggered entrance; selection changes are instant.
- Keyboard: Tab through items in DOM order (no roving tabindex).
- Marquee (server, after Stack): 14 words from `marquee.ts`; one visible `<ul>` plus an `aria-hidden="true" inert` duplicate for the seamless loop (`animation: marquee 40s linear infinite`, paused on `:hover`/`:focus-within`); reduced motion: no animation, items wrap statically.

### 8.5 Codeforces rating graph
Data pipeline
- `scripts/fetch-codeforces.mjs` (ESM, Node >= 22, global `fetch`): GET `https://codeforces.com/api/user.rating?handle=tanjil-ahmed` and `https://codeforces.com/api/user.info?handles=tanjil-ahmed`, each with `AbortSignal.timeout(10000)` and up to 3 attempts (1s/2s backoff). Validate: both `status === "OK"`; `result` is a non-empty array; times non-decreasing; ratings finite. Write `src/content/codeforces-rating.json` atomically (temp file + rename), 2-space JSON, shape `RatingSnapshot` with `contests` limited to the six `RatingChange` fields, and print a before/after summary. On **any** failure: print a warning, leave the committed file untouched, exit **0** (exit 1 only with `--strict`).
- `"cf:update": "node scripts/fetch-codeforces.mjs"`; `"prebuild": "node scripts/fetch-codeforces.mjs --if-env=CF_REFRESH"`, where the script exits 0 immediately unless `process.env.CF_REFRESH === "1"`. Default builds are offline and deterministic.
- Seed (T2 runs `npm run cf:update`; observed 2026-12-05): 247 contests, first `newRating` 1398 (2020-02-23), last `newRating` 1678 (2025-10-10), `maxRating` 1678, lowest `newRating` 662, `rank` "expert", `maxRank` "expert". If the live API is unreachable during T2, the coder records the blocker and uses the values above only as test expectations, never fabricating contests.
- If the committed file is missing or malformed the build fails (`validateSnapshot` throws; unit-tested). That is the intended safety net.

Transforms (`src/lib/rating.ts`, pure, unit-tested)
- `validateSnapshot(x): RatingSnapshot`.
- `buildSeries(s)` -> `{ points: {i,t,rating,oldRating,delta,contestName,contestId,rank}[]; min; max; peakIndex; domain: [number, number] }`. **x is proportional to time `t`** (inactivity gaps stay visible); `domain = [floor((min-50)/100)*100, ceil((max+100)/100)*100]` = `[600, 1800]` for current data; `peakIndex` = last occurrence of the max.
- `RANK_BANDS` (Codeforces thresholds): Newbie < 1200; Pupil 1200-1399; Specialist 1400-1599; Expert 1600-1899; Candidate Master 1900-2099; Master 2100-2299; International Master 2300-2399; Grandmaster 2400-2599; International Grandmaster 2600-2999; Legendary Grandmaster >= 3000. `bandsInDomain(domain)` returns intersecting bands clipped to the domain (currently Newbie, Pupil, Specialist, Expert). Colours come from rank-band tokens in design.md; if absent, add `--rank-*` tokens to `globals.css` and note it in the PR.
- `rankFor(rating)`, `projectPath(points, w, h, pad)` -> SVG `d` (straight segments), `nearestPoint(points, xPx)` (binary search on projected x), `yearSummary(points)` -> rows `{year, contests, start, end, peak}` (UTC years; the first year's start is the first `oldRating` or first `newRating` when `oldRating` is 0).
Render (`RatingGraph`, client; the server precomputes path, ticks, bands, points)
- SVG with `viewBox` (about 960x360), fluid width, `role="img"` and `<title>`/`<desc>` ("Codeforces rating history: 247 contests, 1398 to 1678, peak 1678"); the interactive layer is a separate focusable surface.
- Scroll-drawn line: `pathLength="1"`, dasharray/dashoffset progress 1 -> 0 as the graph scrolls through the viewport (IntersectionObserver gate plus rAF progress, or CSS `animation-timeline: view()` where supported). **The default state (no JS, reduced motion, hydration failure) is fully drawn**; the undrawn start state applies only when JS is active and motion is allowed.
- Peak marker: ring and label "Peak 1678" at `peakIndex`.
- Scrub tooltip: pointer/touch move snaps to the nearest contest (`touch-action: pan-y`), shows a vertical guide, dot and tooltip (contest name, date as `en-US` "Mon D, YYYY", rank band, `old -> new (+/-delta)`). The surface is `tabIndex=0 role="slider" aria-label="Browse contests" aria-valuemin=1 aria-valuemax=<n> aria-valuenow aria-valuetext="<contest>, <date>, rating <old> to <new>"`; Left/Right = +/-1, PageUp/PageDown = +/-10, Home/End = first/last, Esc hides the tooltip; focus shows it. The tooltip itself is `aria-hidden`, absolutely positioned and clamped to the plot (no layout shift).
- Visible text alternative (server-rendered, not sr-only): stat row (current rating 1678 "Expert", max rating 1678, contests 247, first rating 1398), a `<table>` with caption "Rating by year" and columns Year / Contests / Start / End / Peak, and a note "Data: Codeforces API, snapshot <date>" linking to the profile.
- Failure: fewer than 2 points renders only the text summary; invalid pointer coordinates are ignored.

### 8.6 Chrome
- Header: sticky, fixed height per design.md (`scroll-margin-top`/`scroll-padding-top` use the token so focus is never obscured, WCAG 2.4.11). Contains monogram link to `#top`, `SectionIndex` (`<nav aria-label="Sections">`, letters A-H; labels hidden below `lg`), `PaletteTrigger`, `ThemeToggle`, résumé link. Below 768px the index moves into a disclosure menu (`aria-expanded`, `aria-controls`; Esc closes and returns focus to the button; non-modal, no trap).
- Active section: `IntersectionObserver` over `section[id]` with `rootMargin: "-40% 0px -55% 0px"`; the section in that band is active; sets `aria-current="location"` and `data-active` on its index link; none before the first section. It does not write the URL hash (reserved for the dialog). Anchor navigation is native; `scroll-behavior: smooth` only inside `@media (prefers-reduced-motion: no-preference)`.
- Scroll progress: 2px fixed bar, `transform: scaleX(p)`; CSS `animation-timeline: scroll(root)` under `@supports`, else a passive scroll listener throttled with rAF; `aria-hidden`.
- Skip link: first focusable element, "Skip to content" -> `#main`.
- Reveal (`Reveal`): visible by default (no JS). Under `html[data-js]`, `[data-reveal]` starts at `opacity:0; transform:translateY(12px)`; an IntersectionObserver (threshold 0.15, `rootMargin:"0px 0px -8% 0px"`, once) sets `data-revealed`; stagger via inline `--reveal-delay` (max 240ms). Failsafe: if `<html data-hydrated>` is not set within 3s, the inline script sets `data-reveal-all`, forcing everything visible. Reduced motion: visible immediately. Hero content is never reveal-gated.
- Count-up (`CountUp`): the **final string is always in the DOM** (SSR, no JS, reduced motion, screen readers). When the element first reaches 60% visibility and motion is allowed, it animates 0 -> value over 1100ms ease-out (`motion` `animate`), writing text with `Intl.NumberFormat("en-US")`, `font-variant-numeric: tabular-nums`, container `min-width: <final length>ch`; the animated node is `aria-hidden` and an `sr-only` span carries the final value.
- Footer: back-to-top anchor `#top` (`id="top"` on the page wrapper).

### 8.7 Intro boot
- Purpose: at most 1.2s, skippable, once per browser session. Content: text from design.md plus `profile.name`/`profile.title`, ending in an `Accepted.` verdict; no fake stats.
- Markup: `<div id="boot" aria-hidden="true">` rendered by the server **hidden by default** (`display:none`). The inline head script sets `data-boot="1"` on `<html>` only if ALL hold: script ran (JS on), `sessionStorage["boot-seen"]` unset (storage error = treat as seen), `location.hash` empty, reduced motion not requested. CSS: `html[data-boot="1"] #boot { display:grid; position:fixed; inset:0; z-index:<top> }`. No JS means no overlay and no hidden content. e2e suppresses the boot with `addInitScript` setting `sessionStorage["boot-seen"]="1"`, except in its dedicated boot test (`navigator.webdriver` is not used).
- `BootController` (client): on mount with `data-boot="1"`, runs the sequence; at <= 1200ms or on skip (any key, click/tap on the overlay, or a visible "Skip" button) it removes the attribute (fade <= 200ms, opacity only) and sets `sessionStorage["boot-seen"]="1"`. While active, `#main` and the header are `inert` so keyboard users cannot reach hidden UI; cleared on finish.
- Failsafe: if `BootController` has not hydrated within 2500ms, the inline script's timer clears `data-boot` and any `inert` (never trap the user).
- LCP guard: boot text <= 24px so it is not the LCP element; Lighthouse is run with the boot active.

### 8.8 Contact form (`ContactForm`, client; `lib/emailjs.ts`, `lib/mailto.ts` pure)
- Fields, with visible labels, `autocomplete` (`name`, `email`) and `aria-required`: `name` (trim, 2-80), `email` (trim, <= 254, `^[^\s@]+@[^\s@]+\.[^\s@]+$`), `subject` (trim, 3-120), `message` (trim, 10-2000, live counter `n/2000`). `<form noValidate>`.
- Honeypot: `<input name="company_website" tabindex="-1" autocomplete="off">` in a wrapper positioned off-screen with `aria-hidden="true"` (not `display:none`). If non-empty, or if submitted < 1500ms after mount, send nothing and show the normal success UI (silent drop).
- Validation: first submit validates all fields, shows per-field error text (`id="<field>-error"`, `aria-describedby`, `aria-invalid="true"`), a summary `role="alert"` ("Please fix N fields"), and focuses the first invalid field. Afterwards fields re-validate on `blur` and `input`. Errors are text, not colour alone.
- Mode: `emailjsEnabled` = all three `NEXT_PUBLIC_EMAILJS_*` non-empty at build. Production today: **false**, so the mailto path ships.
  - EmailJS: `POST https://api.emailjs.com/api/v1.0/email/send`, `Content-Type: application/json`, body `{ service_id, template_id, user_id: <publicKey>, template_params: { user_name, user_email, subject, message } }`, `AbortController` timeout 15000ms, success = HTTP 200. States: `idle -> sending` (button disabled, `aria-busy`, "Sending…") `-> sent` (`role="status"` message, form reset, focus to the status) or `-> error` (`role="alert"` "Couldn't send. Try again or email me directly." with an "Open mail app instead" button running the mailto fallback; fields preserved).
  - mailto fallback: `buildMailto({name,email,subject,message})` -> `mailto:EMAIL?subject=<enc(subject)>&body=<enc("Name: …\nEmail: …\n\n" + message)>`, message truncated (with "…") so the whole URL <= 1800 chars; navigate with `window.location.href`. State `fallback`: `role="status"` "Your mail app should open with the message filled in. If nothing happens, email me at EMAIL." with the address visible next to a copy button; fields preserved. The built URL is also exposed as `data-mailto` on the status element so e2e can assert it (Playwright cannot follow `mailto:`).
- No-JS: `<form action="mailto:EMAIL" method="post" encType="text/plain">` with the same field names; JS calls `preventDefault`.
- The Contact section always shows EMAIL (mailto link plus copy button), résumé download, GitHub, LinkedIn and `profile.availability`.
- Tests: unit (`buildMailto`, validators, EmailJS payload builder and success/failure/timeout with a stubbed `fetch`); e2e fallback path via `data-mailto`. The EmailJS path is covered by unit tests only.

## 9. SEO, metadata, structured data, OG
- `layout.tsx` metadata (Next Metadata API) carries **every** tag from old `public/index.html`: title and description (exact), keywords (exact), authors/creator "Tanjil Ahmed", robots `index, follow` with `max-image-preview:large` (the e2e fetches the rendered HTML and asserts the final `<meta name="robots">` content contains all three), canonical `https://tanjilahmed.vercel.app/` (`metadataBase` + `alternates.canonical`), `<link rel="me">` for GitHub and LinkedIn (rendered manually in `<head>`), Open Graph (`og:site_name` "Tanjil Ahmed Portfolio", `og:type` profile, `profile:first_name` Tanjil, `profile:last_name` Ahmed, title, description, url, image 1200x630 with alt "Tanjil Ahmed, Full-Stack Software Engineer"), Twitter `summary_large_image` with title, description and image, `theme-color` from design.md tokens (dark default, updated by the theme script), viewport `width=device-width, initial-scale=1`, `<html lang="en">`. Icons: `favicon.ico`, `icon.svg`, `apple-icon.png`.
- JSON-LD: one `<script type="application/ld+json">` (serialised with `<` escaped as `<`) from `buildPersonJsonLd()` in `lib/seo.ts`: `Person` with all old fields (`name`, `url`, `image` = `https://tanjilahmed.vercel.app/images/profile.jpg`, `email`, `jobTitle "Software Engineer"`, `alumniOf` CollegeOrUniversity "Sylhet Engineering College", `address` Sylhet/BD, `knowsAbout` [Next.js, React, Node.js, Django REST Framework, PostgreSQL, Prisma, TypeScript, Algorithms], `sameAs` GitHub and LinkedIn) plus the non-empty coding-profile links (Codeforces, CodeChef, LightOJ) appended to `sameAs`, and an `@id`. Unit-tested; e2e parses the script and checks required keys.
- `sitemap.ts`: one URL `https://tanjilahmed.vercel.app/`, `lastModified` = build time, `priority 1`. `robots.ts`: `allow /`, `sitemap: https://tanjilahmed.vercel.app/sitemap.xml`. Indexing stays ON (as on the old site).
- `manifest.ts`: name "Tanjil Ahmed — Portfolio", short_name "Tanjil Ahmed", `start_url "/"`, `display "standalone"`, `theme_color`/`background_color` from design.md dark tokens, icons 192 and 512 PNG (regenerate if design.md changes the mark; otherwise reuse `public/logo192.png`, `logo512.png`) plus the favicon.
- OG image: `src/app/opengraph-image.tsx` (`next/og` `ImageResponse`, `dynamic = "force-static"`), 1200x630, fonts read from committed `assets/og/*.ttf` via `fs` (no network), content per design.md (name, title, "Accepted." verdict row), `alt` export. Old `public/og-image.png` is removed in T10.
- Structure: exactly one `h1` (hero); sections `h2`; cards/dialog `h3`. Landmarks: `header`, labelled `nav`, `main#main`, `footer`.

## 10. Performance budget
- Initial JS for `/` (scripts referenced by the prerendered HTML, summed gzip) <= **150 KB** (stretch 120). `npm run budget` (`scripts/check-budget.mjs`) parses `.next/server/app/index.html` for `/_next/static/**/*.js`, gzips each with zlib, prints a table and fails above the limit. Lazy chunks (palette, dialog, field, graph interactivity) are excluded from the sum but each must be < 40 KB gzip (reported).
- CSS <= 30 KB gzip; HTML document <= 60 KB gzip; third-party requests on load: 0.
- Images: `next/image` for photos and screenshots; SVG logos and coding-profile icons are plain `<img>` with dimensions; the profile photo (800x800) renders at <= 400px with `sizes`; `priority` only on an above-the-fold image if one exists (prefer a text LCP); everything else lazy; no image > 150 KB transferred on initial load.
- Fonts: `next/font/google`, self-hosted, `display:"swap"`, `subsets:["latin"]`, default `adjustFontFallback`; only the weights/axes design.md uses; at most 3 families and 4 preloaded files (Geist Mono `preload:false` unless above the fold). CSS variables `--font-display`, `--font-sans`, `--font-mono`.
- Layout stability: explicit media dimensions/aspect ratios; fixed header height; fixed-position boot overlay; no content injected above existing content after load; counters reserve width. Gate: Lighthouse CLS <= 0.01 and an e2e `PerformanceObserver("layout-shift")` sum <= 0.01 over a full scroll-through.
- Animation: transform/opacity only; no scroll-jacking; `will-change` only on actively animating elements; canvas paused off-screen. `content-visibility:auto` on below-fold sections only if verified not to break anchors or IntersectionObserver (decide in T10).

## 11. Accessibility requirements (WCAG 2.2 AA)
- Contrast: text >= 4.5:1 (large >= 3:1); UI components and focus indicators >= 3:1 in BOTH themes, including accent on background, verdict green on its background, rank-band labels and dimmed states. `lib/contrast.ts` exports `CONTRAST_PAIRS` (foreground/background token names and hex values copied from design.md) and a ratio function; `tests/unit/contrast.test.ts` asserts every pair for both themes.
- Keyboard: everything reachable and operable; no traps except intentional modal dialogs (Esc closes); visible `:focus-visible` (>= 2px, 3:1); skip link; focus order = DOM order; focus not obscured by the sticky header.
- Semantics: landmarks, heading hierarchy, labelled controls, `aria-pressed` toggles, `aria-current` on the active index link, `role="status"` for async messages, ARIA only where native elements are insufficient; screenshots have meaningful alt, decorative images empty alt, canvas and decorative icons `aria-hidden`.
- Motion: respects `prefers-reduced-motion` everywhere in section 8; no auto-moving content > 5s without a pause mechanism (marquee pauses on hover/focus; hero panel has the Pause button).
- Reflow and sizing: 320px width and 200% zoom without horizontal scroll; text-spacing overrides do not clip; zoom is never disabled (no `maximum-scale`). Targets >= 24x24px. Forms: visible labels, text errors, programmatic association, `autocomplete` tokens.
- Automated gate: axe-core (tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`) reports **zero serious/critical** violations in: home dark, home light, palette open, project dialog open, a Stack skill selected, mobile viewport. Moderate/minor findings are fixed or listed in the PR with justification.

## 12. Testing strategy and exact npm scripts

```jsonc
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint . --max-warnings=0",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "cf:update": "node scripts/fetch-codeforces.mjs",
  "prebuild": "node scripts/fetch-codeforces.mjs --if-env=CF_REFRESH",
  "budget": "node scripts/check-budget.mjs",
  "lighthouse": "node scripts/lighthouse.mjs",
  "format": "prettier --write \"{src,tests,e2e,scripts}/**/*.{ts,tsx,mjs,css}\"",
  "format:check": "prettier --check \"{src,tests,e2e,scripts}/**/*.{ts,tsx,mjs,css}\"",
  "verify": "npm run typecheck && npm run lint && npm test && npm run build && npm run budget && npm run test:e2e"
}
```
Prerequisite for e2e: `npx playwright install chromium` (documented in README). `playwright.config.ts`: `webServer: { command: "npm run start -- -p 3100", url: "http://127.0.0.1:3100", reuseExistingServer: !process.env.CI, timeout: 120000 }`, so tests run against the **production build** (`npm run build` first; `verify` does this). Projects: `desktop` (Chromium 1280x800), `mobile` (Chromium 390x844, `isMobile`, `hasTouch`), `reduced-motion` (Chromium desktop, `reducedMotion: "reduce"`). Specs in `e2e/`: `smoke`, `chrome`, `hero`, `projects`, `stack`, `competitive`, `palette`, `contact`, `seo`, `nojs` (`javaScriptEnabled:false`), `a11y`, `parity` (`*.spec.ts`). `e2e/helpers.ts`: `skipBoot(page)` and `collectErrors(page)` (fails on `pageerror`/`console.error`).

Unit tests (`tests/unit/*.test.ts`, Vitest, node env, alias `@` -> `src`):
- `content.integrity`: counts in section 14; unique slugs/ids; every project `image.src` exists with declared dimensions; every skill `logo` file exists and every file in `public/images/skills` is referenced; `public/Tanjil_Ahmed_Resume.pdf` is byte-identical to `resume/Tanjil_Ahmed_Resume.pdf`; links are `https://` or null/`""`; the "Projects shipped" stat equals `projects.length`; section ids unique with letters A-H in order; every icon key resolves.
- `stack`: all 67 tokens resolve; unknown token throws; `/` is not a separator; de-duplication (ASP.NET MVC 5 + Razor -> one id); `projectsBySkill` spot checks (nextjs -> enjoying-mock, moneypilot, sunnah-cure, pharma-nest-bd, esmo-bd-group; zod -> enjoying-mock, pharma-nest-bd).
- `rating`: validate/reject malformed; 247 points; min 662, max 1678; peak index; domain `[600,1800]`; `bandsInDomain`; `nearestPoint` edges; `yearSummary` contest counts sum to 247.
- `duration` (two real ranges, "Present" with injected `now`, unparsable), `palette` (examples in 8.2, accent folding, empty query, stable ordering, cap 40), `rich-text`, `stats`, `mailto` (encoding, truncation <= 1800, newlines), `emailjs` (payload, success/failure/timeout), `seo` (JSON-LD), `theme-script`, `contrast`.
E2E coverage is itemised per task in `docs/tasks.md`. Lighthouse: `scripts/lighthouse.mjs` starts `next start` on :3101, runs Lighthouse programmatically for desktop and mobile (default mobile throttling), 3 runs each, takes the median, prints category scores/LCP/CLS/TBT, and exits non-zero if any target fails (Performance >= 95 desktop / >= 90 mobile; Accessibility, Best Practices, SEO = 100). Run in T10 only. Manual (owner/reviewer on the Vercel preview): Safari/iOS and Firefox visual pass, because Playwright runs Chromium only.

## 13. Repo hygiene and config notes
- `.gitignore`: add `.next/`, `out/`, `next-env.d.ts`, `*.tsbuildinfo`, `playwright-report/`, `test-results/`, `.vercel/`, `.lighthouseci/`; drop `/build`; keep `.env*` and LaTeX ignores. `.prettierignore`: `.next`, `node_modules`, `public`, `package-lock.json`, `resume`, `src/content/codeforces-rating.json`.
- `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `moduleResolution: "bundler"`, paths `@/*` -> `src/*`, include `next-env.d.ts`, `src`, `tests`, `e2e`, root `*.ts`, `scripts/**/*.mjs` (with `allowJs`, `checkJs:false`).
- `eslint.config.mjs`: flat config using `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`, ignores (`.next`, `node_modules`, `public`, `resume`, `next-env.d.ts`, `playwright-report`, `test-results`), and `no-console: ["error", { allow: ["warn", "error"] }]` under `src/`.
- `vercel.json`: `{ "$schema": "https://openapi.vercel.sh/vercel.json", "framework": "nextjs" }` (drop `buildCommand` and `outputDirectory`).
- `README.md` rewrite: stack, scripts, structure, content-editing table (`src/content/*`), Codeforces refresh (`npm run cf:update`, `CF_REFRESH=1`), EmailJS setup (`NEXT_PUBLIC_*`; restrict allowed domains in the EmailJS dashboard; keys are public by design), screenshots workflow, human-triggered deployment, `npm run verify`. Remove the "adapted from Yogesh Saini" credit since no code is reused.
- `.env.example`: replace `REACT_APP_*` with `NEXT_PUBLIC_EMAILJS_*` and add `CF_REFRESH=`.
- `scripts/screenshots.mjs` and the workflow are kept. T10 updates the workflow to Node 22 with `npm ci` + `npx playwright install --with-deps chromium` (drop the `playwright@1.47.2` pin). The script's `cover-page-generator` URL (`cover-page-generator-blush.vercel.app`) differs from the project's `deployedLink` (`unicoverpage.vercel.app`): pre-existing, flagged, not changed.

## 14. Content-parity checklist

QA verifies; `content.integrity.test.ts` and `parity.spec.ts` automate it.

| Module | Must contain | Shows in |
| --- | --- | --- |
| profile | 14 fields: name, firstName, initials, title, footerSubtitle, heroTagline ("I build scalable products for the WEB"), heroSubline (full text), availability ("Open to Full-Time Roles"), email, github, linkedin, resume, photo, logo | Hero, Contact, Footer, boot, meta |
| about | eyebrow "My story"; heading "From competitive programming to production code."; 3 paragraphs (strong marks: competitive programming; ICPC Asia Dhaka Regional; Technext Limited; Next.js, Django REST Framework and PostgreSQL); 4 stats (2+ Years in industry, 11 Projects shipped, 2,000+ Problems solved, 2 IEEE papers); 4 facts (Sylhet, Bangladesh; B.Sc. in CSE, CGPA 3.80; English, Bengali, Hindi, Urdu; Expert, max rating 1678) | A |
| experience | 2 roles: Junior Software Engineer, Technext Limited, Aug 2024 – Jul 2026, 4 bullets; Intern Software Engineer, Technext Limited, May 2024 – Jul 2024, 2 bullets; computed lengths `2 yrs` and `3 mos` | B |
| projects | 11 (5 personal: Enjoying Mock, MoneyPilot, Uni Cover Page Generator, Sunnah Cure, Pharma Nest BD; 6 client: ESMO BD Group, Netbios Tech, GreySheet, OneSuite, Bmboo Lighting, DermaQuest); each with projectType, description, 3 highlights (33 total), image, deployed link (11), source link (4: moneypilot, uni-cover-page-generator, sunnah-cure, pharma-nest-bd); 67 tech chips | C and dialog |
| skills | 9 groups, 70 items (Languages 8, Frontend 18, Backend 8, Databases & ORM 7, DevOps & Platforms 8, Developer Tools 5, Testing 4, Concepts & Practices 8, Soft Skills 4); 46 with a logo (45 distinct SVGs), 24 with an icon; 78 stack items incl. 8 extras | D |
| marquee | 14 words | between D and E |
| achievements | 8 (links on #1 Codeforces, #2 CodeChef, #8 LightOJ; null on 3-7), `figure`/`title` marks preserved | E |
| coding profiles | 7 in data (GitHub, Codeforces, LeetCode, CodeChef, LightOJ, AtCoder, GeeksforGeeks), 4 with links shown | E |
| Codeforces snapshot | 247 contests; 1398 -> 1678; max 1678; rank expert | E graph and table |
| publications | 2 (S-DrivingRecords…, SafetyNet…), each with authors, venue "2024 International Conference (iCACCESS) · IEEE", IEEE link; "Tanjil Ahmed" highlighted in the author list | F |
| education | 3 (Sylhet Engineering College (affiliated with SUST); Westpoint College; Baramchal High School and College) with degree, location, year text | G |
| activities | 4 (Vice President, SEC Programming Club; Treasurer then Vice President, SEC CSE Society; Programming Workshop Instructor, ACM Lab; Problem Setter & Judge, CSE Day 2024) with duration and description | G |
| résumé | `/Tanjil_Ahmed_Resume.pdf` downloadable from header, hero or contact, and palette | several |
| SEO | title, description, keywords, canonical, 2 `rel=me`, OG set (type, site_name, first/last name, title, description, image + width/height/alt, url), Twitter set (card, title, description, image), JSON-LD Person | `<head>` |

## 15. Risks and mitigations
- R1 Google Fonts at build: `next/font/google` downloads fonts at build time, so an offline build fails. Vercel has network. Fallback: `next/font/local` with committed woff2 and the same CSS variables (about 15 minutes of work). **Assumption:** coder sandboxes have network; T1 verifies.
- R2 Version drift: TS 7 and ESLint 10 exist but break the Next ESLint config (pins in section 2). Next 16, motion 15 and lucide 1.x are newer than much documentation; coders verify APIs against installed type definitions.
- R3 Boot overlay vs LCP/CLS/a11y: CSS-driven overlay, `inert` content, small text, skippable, once per session, failsafe timers, Lighthouse run with boot active.
- R4 Hash collisions: section anchors and `#project-<slug>` share the hash namespace; active-section tracking never writes the hash.
- R5 JS budget creep from `motion` and islands: `LazyMotion`, CSS-first animation, dynamic imports, `npm run budget`.
- R6 Canvas CPU on low-end devices: pause rules, DPR cap, adaptive halving, no pointer work on coarse pointers.
- R7 Codeforces schema/availability: committed validated snapshot; fetch script never fails builds.
- R8 EmailJS not configured: the shipping path is `mailto:`, which needs a mail client; mitigated by the always-visible address and copy button. Enabling EmailJS needs only env vars and a redeploy.
- R9 Static "Present" durations freeze at build time (none today).
- R10 Chromium-only automation: Safari/Firefox rely on a manual preview pass. Native `<dialog>` and `animation-timeline` degrade as specified.
- R11 Source inconsistencies kept as-is: About says "2,000+ problems solved" while the Codeforces achievement says "1,850+"; both are in the source. Only the project count (11) is asserted.
- R12 Screenshot freshness: captured by the existing workflow from live sites; GreySheet and Bmboo Lighting keep hand-made covers.

## 16. Acceptance criteria (feature level)
1. `npm run verify` exits 0 on a clean checkout (after `npm ci` and `npx playwright install chromium`).
2. `npm run lighthouse` meets the section 1 targets (desktop and mobile medians).
3. The section 14 parity checklist passes, automated.
4. No console or page errors in any e2e run; axe reports zero serious/critical in all listed states.
5. With JS disabled, every section's text, all external links, the résumé link and the mailto form render and are readable.
6. No references remain to `react-scripts`, `three`, `framer-motion`, `emailjs-com`, `react-icons`, Font Awesome or `tech-globe` (grep gate in T10).

## Open questions
None blocking. Defaults chosen, all reversible: (1) experience role titles drop the decorative emoji prefixes; (2) the "adapted from" credit in the README is dropped since no code is reused; (3) the old purple `public/og-image.png` is replaced by a generated OG image; (4) the `cover-page-generator` screenshot URL mismatch in `scripts/screenshots.mjs` is pre-existing and untouched; (5) the Codeforces snapshot's latest contest is 2025-10-10, and `npm run cf:update` before launch refreshes it.
