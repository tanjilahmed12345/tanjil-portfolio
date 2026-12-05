# Design Specification: Tanjil Ahmed Portfolio v2 ("Accepted.")

Status: design spec for the ground-up rebuild on branch `redesign-v2`.
Scope: visual and interaction design only. No application code is written here.
Companion docs (written separately by the planner): `docs/specs/portfolio-v2.md` (architecture), `docs/tasks.md`.

Stack this spec is written for: Next.js App Router, TypeScript, Tailwind CSS v4 (`@theme`), `motion`, Canvas 2D (hero field only), `next/font/google`.

Evidence base: every content statement below maps to a file in `src/data/` (read in full), `public/images/profile.jpg` (800x800, formal headshot on white), `public/images/projects/*` (11 files; 7 are 1440x2600 full-page captures, `moneypilot.jpg` is 1440x900, `cover-page-generator.jpg` is 1440x1088, `greysheet.png` and `bmboo-lighting.png` are 1200x760), `public/images/skills/*.svg`, `public/images/coding-profiles/*`.
Contrast ratios were computed with the WCAG 2.x relative-luminance formula; they are design-time calculations, not an accessibility certification.

---

## 1. Concept

**"Accepted."** A competitive programmer lives for one line: `Running on test 11 ... Accepted`. Tanjil now earns that same verdict from production software. The site is a problem set he has already solved: sections are lettered A to H like contest problems, work is listed as a submissions table, and the verdict is the through-line that opens the page (boot), appears in the hero, and closes it (footer wordmark).

### Four rules that keep it from becoming cliché

1. **Judge vocabulary is structure, never costume.** Allowed: problem letters (A to H), submission-table rows, verdict chips, one test counter, standings-style tables. Not allowed: shell prompts, `$`/`>_` glyphs as decoration, matrix rain, typewriter effects, fake terminal windows, fake compile logs. If a judge element does not organise information, remove it.
2. **One accent, one meaning.** Expert blue is the only brand colour (interactive state, focus, data line, active index). Verdict green appears only where something is a status (Accepted, Open to Full-Time Roles dot, form success). Never green for decoration, hover or charts.
3. **Real numbers only.** Every figure on screen comes from `src/data/*` or the Codeforces rating dataset. No invented latency, memory, uptime, client names or testimonials. The submission rows show real project names, languages and categories, never fake runtimes.
4. **Typography carries the drama, not effects.** Oversized Bricolage Grotesque at tight tracking, hairlines, tabular mono data, generous negative space. No glassmorphism, no glow, no gradient fills on text, no drop-shadow cards. The only gradient allowed is a single-hue accent fade under the rating line and mask fades on the canvas/screenshot frames.

---

## 2. Design tokens

All colours are CSS custom properties on `:root` (dark, default) and `[data-theme="light"]`. Components must reference semantic tokens, never hex literals.

### 2.1 Theme resolution

- First visit: follow `prefers-color-scheme`; if there is no preference, use **dark**. Persist explicit choice in `localStorage` key `ta-theme` (`"dark" | "light"`).
- An inline script in `<head>` (before first paint) sets `document.documentElement.dataset.theme` and `style.colorScheme`. Add `<meta name="theme-color">` for both schemes: dark `#0B0B0C`, light `#FAFAF8`.
- No-JS fallback: `@media (prefers-color-scheme: light) { :root:not([data-theme]) { ...light tokens... } }` (duplicate the light block once).
- Theme switch animation: `document.startViewTransition` with a circular `clip-path` reveal from the toggle button centre, 520ms, `--ease-inout`. Unsupported or reduced motion: instant swap.

### 2.2 Colour tokens

```css
:root {
  color-scheme: dark;

  /* Ground and surfaces */
  --bg:            #0B0B0C;  /* page ground */
  --surface-1:     #121214;  /* cards, panels */
  --surface-2:     #18181B;  /* inputs, chips, hover fill */
  --surface-3:     #1F1F23;  /* pressed fill, tooltip, kbd */
  --overlay:       rgb(5 5 6 / 0.72);   /* dialog/palette backdrop */

  /* Lines */
  --line:          #26262B;  /* hairline dividers (decorative, not required for identification) */
  --line-strong:   #3A3A42;  /* hover dividers, band guides, outline letters */
  --border-control:#70707B;  /* inputs, toggles, unselected controls: 3:1+ non-text contrast */

  /* Text tiers */
  --text-1:        #F4F4F1;  /* headings, key data */
  --text-2:        #A9A9B1;  /* body */
  --text-3:        #8A8A94;  /* meta, labels, placeholders (still AA) */

  /* Brand accent: "Expert blue" */
  --accent:        #5C8DFF;  /* text/links/lines/fills */
  --accent-hover:  #7BA2FF;
  --accent-active: #4A78EE;
  --accent-ink:    #06101F;  /* text on accent fill */
  --accent-soft:   #161D2E;  /* 14% accent over --bg */
  --focus:         #7BA2FF;  /* focus ring */

  /* Status semantics (never decorative) */
  --verdict:       #3DD68C;  /* Accepted / Live / Open / success */
  --verdict-soft:  #12271E;
  --warning:       #F5B544;
  --warning-soft:  #2C2314;
  --error:         #FF7A7A;
  --error-soft:    #2D1B1B;

  /* Misc */
  --logo-tile:     #F1F1ED;  /* light tile behind brand marks in both themes */
  --logo-ink:      #1A1A1D;  /* line-icon colour inside the tile */
  --selection:     rgb(92 141 255 / 0.35);
  --canvas-dot:    138 138 148; /* rgb triplet for canvas, = --text-3 */
  --canvas-hot:    92 141 255;  /* rgb triplet for canvas, = --accent */
}

[data-theme="light"] {
  color-scheme: light;

  --bg:            #FAFAF8;
  --surface-1:     #FFFFFF;
  --surface-2:     #F3F3F0;
  --surface-3:     #EBEBE7;
  --overlay:       rgb(14 14 16 / 0.48);

  --line:          #E3E3DE;
  --line-strong:   #C9C9C2;
  --border-control:#80808A;

  --text-1:        #0E0E10;
  --text-2:        #505058;
  --text-3:        #66666F;

  --accent:        #2549E8;
  --accent-hover:  #1B3BCB;
  --accent-active: #142FAE;
  --accent-ink:    #FFFFFF;
  --accent-soft:   #E5E8F6;  /* 10% accent over --bg */
  --focus:         #2549E8;

  --verdict:       #0B6B3C;
  --verdict-soft:  #E2ECE5;
  --warning:       #8F5600;
  --warning-soft:  #EFEADF;
  --error:         #C42B2B;
  --error-soft:    #F5E5E4;

  --logo-tile:     #F1F1ED;
  --logo-ink:      #1A1A1D;
  --selection:     rgb(37 73 232 / 0.22);
  --canvas-dot:    102 102 111;
  --canvas-hot:    37 73 232;
}
```

Accent rationale: the Codeforces Expert rank colour is pure blue (`#0000FF`), which only reaches about 2.2:1 on a near-black ground and reads harsh on white. The accent keeps that blue hue family (about 224 degrees) and is tuned per theme: lighter and more vivid on dark, deeper on light. Hover moves lighter on dark and darker on light, so the direction of "more emphasis" is consistent with the ground.

### 2.3 Contrast table (computed, WCAG 2.x)

| Pair | Dark | Light | Requirement |
|---|---|---|---|
| `--text-1` on `--bg` | 17.85 | 18.45 | 4.5 |
| `--text-2` on `--bg` / `--surface-2` | 8.43 / 7.59 | 7.64 / 7.18 | 4.5 |
| `--text-3` on `--bg` / `--surface-1` / `--surface-3` | 5.76 / 5.47 / 4.81 | 5.44 / 5.68 / 4.75 | 4.5 |
| `--accent` on `--bg` / `--surface-2` / `--surface-3` | 6.29 / 5.66 / 5.25 | 6.29 / 5.91 / 5.50 | 4.5 (text), 3 (graphics) |
| `--accent-hover` on `--bg` | 7.92 | 7.93 | 4.5 |
| `--accent-active` on `--bg` | 4.88 | 9.81 | 4.5 |
| `--accent-ink` on `--accent` / hover / active (button label) | 6.09 / 7.67 / 4.73 | 6.57 / 8.29 / 10.26 | 4.5 |
| `--accent` on `--accent-soft` (selected chip) | 5.37 | 5.05 | 4.5 |
| `--verdict` on `--bg` / on `--verdict-soft` | 10.49 / 8.39 | 5.17 / 5.63 | 4.5 |
| `--warning` on `--bg` | 10.84 | 5.74 | 4.5 |
| `--error` on `--bg` / on `--error-soft` | 7.79 / 6.48 | 5.39 / 4.62 | 4.5 |
| `--border-control` on `--bg` / `--surface-2` | 4.02 / 3.62 | 3.74 / 3.52 | 3.0 (1.4.11) |
| `--focus` on `--bg` | 7.92 | 6.29 | 3.0 |

`--line` (1.31 dark, 1.23 light) and `--line-strong` (1.75, 1.59) are decorative separators only. Any border that identifies an interactive control must use `--border-control`. Under `prefers-contrast: more`, alias `--line` to `--line-strong` and `--line-strong` to `--border-control`.

### 2.4 Tailwind v4 wiring

```css
@import "tailwindcss";
@custom-variant light (&:where([data-theme="light"], [data-theme="light"] *));

@theme inline {
  --color-bg: var(--bg);
  --color-surface-1: var(--surface-1);
  --color-surface-2: var(--surface-2);
  --color-surface-3: var(--surface-3);
  --color-line: var(--line);
  --color-line-strong: var(--line-strong);
  --color-control: var(--border-control);
  --color-fg: var(--text-1);
  --color-fg-2: var(--text-2);
  --color-fg-3: var(--text-3);
  --color-accent: var(--accent);
  --color-accent-hover: var(--accent-hover);
  --color-accent-active: var(--accent-active);
  --color-accent-ink: var(--accent-ink);
  --color-accent-soft: var(--accent-soft);
  --color-verdict: var(--verdict);
  --color-verdict-soft: var(--verdict-soft);
  --color-warning: var(--warning);
  --color-error: var(--error);
  --color-error-soft: var(--error-soft);

  --font-display: var(--font-bricolage), "Arial Narrow", ui-sans-serif, system-ui, sans-serif;
  --font-sans:    var(--font-geist), ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono:    var(--font-geist-mono), ui-monospace, "SF Mono", Menlo, Consolas, monospace;

  --breakpoint-xs: 30rem;    /* 480 */
  --breakpoint-sm: 40rem;    /* 640 */
  --breakpoint-md: 48rem;    /* 768 */
  --breakpoint-lg: 64rem;    /* 1024 */
  --breakpoint-xl: 80rem;    /* 1280 */
  --breakpoint-2xl: 96rem;   /* 1536 */
  --breakpoint-3xl: 120rem;  /* 1920 */
}
```

### 2.5 Spacing, layout and shape tokens

Spacing uses Tailwind's default 4px scale (`--spacing: 0.25rem`). Named layout tokens on top of it:

```css
:root {
  --gutter:        clamp(1.25rem, 0.6rem + 2.8vw, 3rem);   /* 20px at 360, 48px from ~1190 */
  --container:     82rem;                                   /* 1312px content max */
  --container-3xl: 90rem;                                   /* 1440px from 1920 up */
  --rail:          10.5rem;                                 /* 168px section-letter rail (>= xl) */
  --rail-gap:      3rem;
  --section-y:     clamp(5rem, 3rem + 7vw, 9.5rem);         /* section vertical padding */
  --block-gap:     clamp(2.5rem, 1.6rem + 3vw, 4.5rem);     /* header-to-content gap */
  --header-h:      3.5rem;                                  /* 56px; 3rem (48px) below md */

  --radius-sm: 6px;    /* tags, kbd, logo tile */
  --radius-md: 10px;   /* buttons, inputs, rows */
  --radius-lg: 14px;   /* cards, panels */
  --radius-xl: 20px;   /* dialogs, palette */
  --radius-full: 999px;/* chips, toggles */

  --hairline: 1px;                       /* all decorative borders; on >=2dppx screens keep 1px (do not use 0.5px) */
  --ring-width: 2px;
  --ring-offset: 3px;
}
```

Shadows: dark theme has none (separation is by surface step and hairline). Light theme and both themes for floating layers only:
`--shadow-float: 0 1px 0 rgb(255 255 255 / 0.04) inset, 0 24px 64px -24px rgb(0 0 0 / 0.55);` (dark) and `0 24px 64px -28px rgb(14 14 16 / 0.28), 0 2px 8px -2px rgb(14 14 16 / 0.08);` (light). Used by: dialog, palette, tooltip, toast. No other shadows. No coloured glow.

### 2.6 Z-index layers

```css
:root {
  --z-canvas: 0;  --z-content: 1;  --z-header: 50;  --z-tooltip: 60;
  --z-backdrop: 80;  --z-dialog: 90;  --z-palette: 100;  --z-toast: 110;
  --z-boot: 200;  --z-skip: 300;
}
```

### 2.7 Motion tokens

```css
:root {
  /* durations */
  --dur-instant: 90ms;    /* press feedback */
  --dur-fast:    160ms;   /* hover colour, chip toggle */
  --dur-base:    240ms;   /* tooltips, small panel entrances */
  --dur-slow:    400ms;   /* dialog, list reorder */
  --dur-reveal:  640ms;   /* scroll reveal */
  --dur-hero:    900ms;   /* hero line masks */
  --dur-draw:    1600ms;  /* rating line draw (scrubbed by scroll, this is the fallback timer) */
  --dur-count:   1400ms;  /* count-up */

  /* easings */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-out:      cubic-bezier(0.22, 1, 0.36, 1);    /* default for entrances */
  --ease-expo:     cubic-bezier(0.16, 1, 0.3, 1);     /* hero, count-up, big moves */
  --ease-inout:    cubic-bezier(0.65, 0, 0.35, 1);    /* theme reveal, screenshot scroll */
  --ease-in:       cubic-bezier(0.5, 0, 0.75, 0);     /* exits */

  /* staggers */
  --stagger-xs: 30ms;  --stagger-sm: 60ms;  --stagger-md: 90ms;  --stagger-lg: 140ms;
  /* cap: total stagger in a group never exceeds 360ms; items beyond index 6 share the 6th delay */
}
```

`motion` spring presets (use only where noted):
`spring-magnetic = { stiffness: 220, damping: 18, mass: 0.6 }`, `spring-layout = { stiffness: 380, damping: 36, mass: 1 }` (filter reflow, list reorder), `spring-pointer = { stiffness: 140, damping: 20, mass: 0.8 }` (canvas dots).

**Animation property rule:** animate only `transform` and `opacity`. Allowed exception: colour, background-colour, border-colour and `text-decoration-color` transitions on elements under about 400x400px at `--dur-fast`. Never animate width, height, top/left, margin, padding, box-shadow, filter or font-variation axes. The SVG draw uses a mask `scaleX`, not `stroke-dashoffset` (section 6.E).

---

## 3. Typography

### 3.1 Families and loading

| Role | Family | Used for | Never used for |
|---|---|---|---|
| Display | Bricolage Grotesque | H1, H2, H3, project names, publication titles, footer wordmark, hero lead | Anything under 20px, body paragraphs, buttons, all-caps text, numbers in tables |
| Body | Geist | Paragraphs, buttons, form fields, nav links, tooltips, descriptions | Large headlines |
| Mono | Geist Mono | Section letters, labels, verdict chips, tags, table cells, dates, ratings, stats numerals, kbd hints, URLs, test counter | Paragraph prose, headings, buttons (except kbd hints inside them) |

`next/font/google` setup (names only, no code in this repo yet):

- Bricolage Grotesque: variable. Request axes `opsz` and `wdth` in addition to the default `wght` (weights 200-800 load as one variable file when `weight` is omitted). `display: "swap"`, `subsets: ["latin"]`, `variable: "--font-bricolage"`, `adjustFontFallback: true` (Next generates a size-adjusted fallback to cut layout shift).
- Geist: variable (wght 100-900), `subsets: ["latin"]`, `variable: "--font-geist"`.
- Geist Mono: variable (wght 100-900), `subsets: ["latin"]`, `variable: "--font-geist-mono"`.
- Preload all three families (the hero panel and labels are mono and above the fold); accept the small cost. No other families, no Font Awesome.
- Latin only. All site copy is English; no Bengali strings appear.

### 3.2 Axis policy for Bricolage Grotesque

Axes are set statically per role through `font-weight` and `font-stretch` (never animated). `font-optical-sizing: auto` stays on, so `opsz` follows font-size (capped by the font at 96).

| Token | `font-weight` | `font-stretch` (wdth) | Why |
|---|---|---|---|
| `display-xl` | 780 | 88% | Slightly condensed and heavy for the name; fits more size per column |
| `display-lg` | 720 | 92% | Section titles |
| `display-md` | 660 | 96% | Lead statement, dialog titles |
| `heading` | 640 | 100% | Card titles, publication titles |
| footer wordmark | 800 | 80% | Maximum compression for a wall-to-wall word |

### 3.3 Type scale

Fluid values interpolate linearly between a 360px and a 1440px viewport and clamp outside it.

| Token | `font-size` | line-height | letter-spacing | max measure | Notes |
|---|---|---|---|---|---|
| `display-xl` | `clamp(3.5rem, 1.33rem + 9.63vw, 10rem)` (56 to 160px) | 0.88 | -0.045em | n/a (2 short lines) | Hero name only. `text-wrap: balance`. |
| `display-lg` | `clamp(2.25rem, 1.5rem + 3.33vw, 4.5rem)` (36 to 72px) | 1.0 | -0.035em | 20ch | Section H2. `text-wrap: balance`. |
| `display-md` | `clamp(1.75rem, 1.5rem + 1.11vw, 2.5rem)` (28 to 40px) | 1.08 | -0.03em | 24ch | Hero lead, dialog title, contact heading |
| `heading` | `clamp(1.25rem, 1.167rem + 0.37vw, 1.5rem)` (20 to 24px) | 1.2 | -0.02em | 32ch | Card titles, role titles |
| `body-lg` | `clamp(1.125rem, 1.042rem + 0.37vw, 1.375rem)` (18 to 22px) | 1.55 | -0.011em | 60ch | Hero sub-line, About paragraphs |
| `body` | `clamp(1rem, 0.95rem + 0.14vw, 1.0625rem)` (16 to 17px) | 1.65 | -0.006em | 68ch | Default |
| `body-sm` | `0.875rem` (14px) | 1.55 | 0 | 56ch | Card descriptions, bullets, captions |
| `mono-label` | `0.75rem` (12px) | 1.4 | +0.08em, uppercase | n/a | Eyebrows, column heads, section meta |
| `mono-data` | `0.8125rem` (13px) | 1.5 | 0 | n/a | Table cells, tags, dates, URLs |
| `mono-chip` | `0.75rem` (12px) | 1 | 0 | n/a | Verdict chips (mixed case, weight 600) |
| `mono-stat` | `clamp(2.5rem, 1.9rem + 2.2vw, 4rem)` (40 to 64px) | 1 | -0.04em | n/a | Stat numerals. Geist Mono 500 so widths never jitter during count-up. |

Minimum rendered text size is 12px (mono labels only); all running text is 14px or larger. Support browser text zoom to 200% and 16px to 32px root scaling: use `rem` for type and padding, `ch`/`rem` for measures, and test the clamps by overriding root size.

### 3.4 OpenType and rendering

```css
html { font-family: var(--font-sans); font-optical-sizing: auto; text-rendering: optimizeLegibility; -webkit-text-size-adjust: 100%; }
body { font-feature-settings: "kern" 1, "liga" 1, "calt" 1; font-variant-numeric: lining-nums; }
.font-display { font-feature-settings: "kern" 1, "liga" 1; }
.font-mono, .tnum { font-variant-numeric: tabular-nums slashed-zero; font-feature-settings: "tnum" 1, "zero" 1; }
:root[data-theme="dark"], :root:not([data-theme]) { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
h1, h2, h3, .display-md { text-wrap: balance; }
p, li { text-wrap: pretty; }
```

Unsupported features (e.g. `zero` if a font build lacks it) are ignored without harm. Hang no punctuation. Use real typographic characters in copy: en dash for ranges (`Aug 2024 – Jul 2026`, already in data), curly quotes, a true multiplication or arrow glyph where shown (`→`, `↗`, `×`, `✓` as inline SVG, not font glyphs, so they never fall back to another font).

### 3.5 Inline emphasis rules

- Bold words inside About paragraphs (`<b>`): `font-weight: 600`, colour `--text-1`; surrounding text is `--text-2`.
- Achievement `highlight1` (numbers, years): Geist Mono 500, `--text-1`, 0.94em. `highlight2` (titles/names): Geist 600, `--text-1`.
- Inline links in prose: `--text-1`, underline 1px, `text-underline-offset: 0.22em`, underline colour `--accent` at 70%; hover underline thickness 2px and colour `--accent`.
- Emoji in data (`💻`, `🧑‍💻` in experience `role`) are stripped at render (strip leading emoji and whitespace). Do not display emoji anywhere.

---

## 4. Layout system

### 4.1 Grid and containers

- 12-column grid, `column-gap`: 16px below `md`, 24px from `md`. Container `max-width: var(--container)`, centred, inline padding `var(--gutter)`. From `3xl` (1920) container max becomes `var(--container-3xl)` (1440). On screens wider than that, content stays centred; the hero canvas and footer wordmark are full-bleed.
- Header, hero canvas, marquee band and footer wordmark are full-bleed. Everything else lives in the container.
- **Section rail (from `xl`, 1280):** each section body is `grid-template-columns: var(--rail) minmax(0, 1fr); gap: var(--rail-gap)`. The rail holds the sticky section letter. Content column is about 1096px at a 1312px container. Hero, marquee and footer do not use the rail.
- **Below `xl`:** no rail; the letter shows as an inline chip in the section header.

### 4.2 Breakpoints

| Name | Min width | Behaviour shifts |
|---|---|---|
| base | 0 (design from 360) | Single column, header collapses to monogram + active section + actions |
| `xs` 480 | | Hero panel shows Lang column; stats go 2x2 |
| `sm` 640 | | Project cards stay 1 column with larger frames; form fields 2-up for name/email |
| `md` 768 | | Header shows letter index; 2-col layouts for About/Experience; gap 24px |
| `lg` 1024 | | Hero is 2 columns; Projects 2 columns; Stack path horizontal |
| `xl` 1280 | | Section rail appears; header index shows names |
| `2xl` 1536 | | No layout change; container stays 1312 |
| `3xl` 1920 | | Container widens to 1440; hero name stays at clamp max (160px) |

Support 320px as a degrade (no horizontal scroll; hero name 56px still fits "Tanjil" and "Ahmed"). No horizontal scroll at any width except the intentional marquee and the table scrollers noted below.

### 4.3 Section rhythm

- `padding-block: var(--section-y)` per section; hairline `--line` divider at the top of each section (full container width) drawn with `scaleX(0 to 1)` over 800ms on reveal.
- Section header block, then `var(--block-gap)`, then content. Inside content, group gap is 40px mobile and 56px desktop; related-item gap is 16px mobile and 24px desktop.
- `scroll-margin-top: calc(var(--header-h) + 16px)` on every section. `html { scroll-behavior: smooth }` only inside `@media (prefers-reduced-motion: no-preference)`.
- Below-fold sections: `content-visibility: auto; contain-intrinsic-size: auto 900px;` (Recommendation; remove if it causes anchor-jump drift in testing).

### 4.4 Section letter and index

| Letter | Section | `id` | Right-aligned meta (mono-label, derived from data) |
|---|---|---|---|
| (none) | Hero | `top` | n/a |
| A | About | `about` | `4 stats · 4 facts` |
| B | Experience | `experience` | `2 roles` (count of `experience`) |
| C | Projects | `projects` | `11 projects` (count of `projects`) |
| D | Stack | `stack` | `9 groups` (count of `skills` keys) |
| E | Competitive programming | `competitive` | `247 rated contests` (length of the rating dataset) |
| F | Publications | `publications` | `2 papers` |
| G | Education & Leadership | `education` | `3 degrees · 4 roles` |
| H | Contact | `contact` | `Open to Full-Time Roles` (`profile.availability`) |

Legacy hashes from the old site (`#skills`, `#achievements`, `#coding-profiles`, `#activities`) map to `#stack`, `#competitive`, `#competitive`, `#education` (scroll handler alias).

**Section header (below xl):**
```
[ A ]  About                                         4 STATS · 4 FACTS
-------------------------------------------------------------------- (hairline)
```
Chip: 32x32, Geist Mono 600 14px, `--accent` text, 1px `--border-control` border, radius 8px, centred letter. Title `display-lg`. Meta `mono-label` `--text-3`, right-aligned, hidden below `sm`. Eyebrow text (e.g. `about.eyebrow` "My story") sits above the title in `mono-label` `--accent`.

**Section rail (from xl):** `position: sticky; top: calc(var(--header-h) + 32px)`; content: mono-label `PROBLEM A` (`--text-3`) over a huge letter in Bricolage 800 / wdth 80%, `font-size: 9.5rem`, `line-height: 0.8`, `color: transparent`, `-webkit-text-stroke: 1px var(--line-strong)`. When the section is the active one, the stroke becomes `--accent` (colour transition 240ms). Title and eyebrow still render in the content column (the rail letter is `aria-hidden`; the real heading is the H2).

**Header index** shows letters A to H plus a "Top" mark (monogram). See 6.1.

---

## 5. Component inventory and states

Shared state rules:
- **Hover** only inside `@media (hover: hover)`.
- **Focus-visible** ring for every interactive element: `outline: var(--ring-width) solid var(--focus); outline-offset: var(--ring-offset); border-radius: inherit-ish (match element)`. Never `outline: none` without replacement. Ring is never clipped by `overflow: hidden` (give the parent padding or draw ring on a wrapper).
- **Active/pressed:** `transform: translateY(1px) scale(0.985)` at `--dur-instant`, plus the pressed colour token.
- **Disabled:** `aria-disabled="true"`, 45% opacity on the fill, text keeps 3:1 (disabled controls are exempt from contrast but must stay legible), `cursor: not-allowed`, no hover effect.
- Minimum hit area 44x44px for touch (visual size may be 36px with padding extension).

### 5.1 Button

Anatomy: `[icon?] label [icon?]`. Height: md 44px (default), sm 36px (hit area still 44 via pseudo-element), lg 52px (hero, contact submit). Padding-inline 20px (md), 16px (sm), 24px (lg). Radius `--radius-md`. Label Geist 500 15px (md/lg) or 14px (sm), `letter-spacing: -0.005em`. Icon 18px, stroke 1.75.

| Variant | Rest | Hover | Pressed | Notes |
|---|---|---|---|---|
| Primary | fill `--accent`, text `--accent-ink` | fill `--accent-hover` | fill `--accent-active` | Magnetic (6.9). One per view region. |
| Secondary | fill transparent, 1px `--border-control`, text `--text-1` | fill `--surface-2`, border `--text-2` | fill `--surface-3` | |
| Ghost | transparent, text `--text-2` | text `--text-1`, fill `--surface-2` | fill `--surface-3` | Header actions, dialog nav |
| Link-button | text `--text-1`, underline as 3.5 | underline 2px accent | n/a | Inline "View all" style |
| Icon button | 44x44 hit, 36 visual, ghost styling | | | Needs `aria-label` |

Loading: label replaced by spinner (16px, 2px stroke, 700ms linear rotation; reduced motion: three static dots) + visually-hidden "Sending", width locked to the rest width to avoid shift, `aria-busy="true"`. Success (contact only): fill `--verdict-soft`, text `--verdict`, check icon, label "Sent". Error: returns to primary with an alert above.

### 5.2 Verdict chip

Mono-chip (12px, 600), height 22px, padding-inline 8px, radius 999px, 1px border at 24% of the text colour, no uppercase. Leading 12px inline-SVG glyph.

| Verdict | Text | Fill | Glyph | Where |
|---|---|---|---|---|
| Accepted | `Accepted` | `--verdict-soft`, text `--verdict` | check (stroke draws in 200ms on entry) | Hero rows, success states |
| Running | `Running on test {k}` | `--accent-soft`, text `--accent` | 8px dot, opacity pulse 1 to 0.4 at 900ms (reduced: static) | Hero rows while cycling |
| Live | `Live` | `--verdict-soft`, text `--verdict` | dot | Project detail link badge (only when `deployedLink` exists) |
| Error | `Not sent` | `--error-soft`, text `--error` | x | Contact failure |

Chip never carries meaning by colour alone (text label always present).

### 5.3 Tag (stack token)

Mono-data 13px, `--text-2`, fill `--surface-2`, 1px `--line`, radius 6px, height 26px, padding-inline 8px. Hover (if interactive, e.g. in cards that filter): border `--line-strong`, text `--text-1`. Static tags are `<li>` not buttons. Overflow in cards: show first 4, then `+N` tag (opens detail on click).

### 5.4 Skill chip (Stack section)

Height 36px, padding `4px 12px 4px 4px`, gap 8px, radius 999px, Geist 14px 500, `--text-2`, fill `--surface-1`, 1px `--line`. Leading 28px logo tile (`--logo-tile`, radius 8px, brand SVG at 18px, **greyscale at rest** via `filter: grayscale(1)`, full colour on hover/selected; `fa` icons are replaced by 18px line icons in `--logo-ink`, never the data's `color`). A trailing count badge `×N` (mono 12px) appears on hover/focus/selected when N > 0.

| State | Look |
|---|---|
| Hover | border `--line-strong`, text `--text-1`, logo colour, badge shows |
| Focus | ring |
| Selected (`aria-pressed="true"`) | fill `--accent-soft`, border `--accent`, text `--accent` (5.05+ contrast, see table), badge `×N` visible |
| Dimmed (another layer/skill is selected and this chip is unrelated) | not dimmed (contrast must hold); the Used-in tray carries the result |

### 5.5 Card (project)

See 6.C. Surface `--surface-1`, 1px `--line`, radius `--radius-lg`, padding 0 (frame) + 20px content padding. Hover: border `--line-strong`, content title underline-slide; frame scrolls (tall screenshots). Focus-within: same as hover plus ring on the primary button. No shadow, no lift transform.

### 5.6 Table row (submissions, standings, achievements)

Min height 48px (44 on touch), `border-bottom: 1px solid var(--line)`, padding-inline 12px, grid columns defined per table, cells in mono-data or body-sm. Hover (interactive rows): fill `--surface-1`, leading 2px accent bar scales in (`scaleY`, origin center, 160ms). Focus: ring inset by 2px. Pressed: fill `--surface-2`. Column heads: mono-label `--text-3`, sticky within scrollers.

### 5.7 Input, textarea

Height 48px (textarea min 144px, resize vertical), padding `0 14px`, Geist 16px (16px minimum prevents iOS zoom), fill `--surface-2`, 1px `--border-control`, radius `--radius-md`. Label above (Geist 14px 500, `--text-1`), helper/error below (13px). Placeholder `--text-3`.

| State | Look |
|---|---|
| Hover | border `--text-2` |
| Focus | border `--accent`, ring (focus ring replaces default outline; both visible) |
| Filled valid | border `--border-control`, no icon |
| Invalid (after blur or submit) | border `--error`, error text `--error` with 14px alert icon, `aria-invalid="true"`, `aria-describedby` points at message id |
| Disabled (while sending) | `aria-disabled`, 60% opacity, read-only |

Character counter on message: mono 12px `--text-3` bottom-right, `n / 2000`; turns `--warning` at 1900+, `--error` over 2000 (blocks submit).

### 5.8 Dialog (project detail and command palette share the shell)

Native `<dialog>` with `showModal()` (provides focus trap, `inert` background, Esc) or an equivalent headless primitive. Surface `--surface-1`, 1px `--line-strong`, radius `--radius-xl`, `--shadow-float`. Backdrop `--overlay`. Focus returns to the opener on close. Body scroll locked with `scrollbar-gutter: stable` so there is no layout shift. Mobile (below `md`): full-screen sheet (see 6.14).

### 5.9 Tooltip (rating graph, header letters)

Fill `--surface-3`, 1px `--line-strong`, radius 8px, padding 8px 10px, mono-data 13px, `--shadow-float`, pointer-events none, `role="tooltip"` where bound to a focusable element via `aria-describedby`. Entrance: opacity 0 to 1 and `translateY(4px to 0)`, 160ms `--ease-out`; exit opacity only, 90ms. Header letter tooltips appear after 300ms hover or on focus immediately.

### 5.10 Nav link (header index, footer)

Geist 14px 500, `--text-2`. Hover: `--text-1`, 1px underline scales in (`scaleX`, origin left, 200ms `--ease-out`). Current section: `--text-1` and the underline stays at full width in `--accent`; letter prefix is mono 12px `--text-3` (becomes `--accent` when current). `aria-current="location"` on the active link.

### 5.11 Theme toggle

44x44 hit, 36 visual circle, ghost button. Icon: sun in dark theme (action = go light), moon in light theme. Swap animation: outgoing icon `rotate(0 to 90deg)` + opacity out, incoming `rotate(-90deg to 0)` + opacity in, 240ms; reduced motion: instant. `aria-label="Switch to light theme"` / `"Switch to dark theme"` (label describes the action; `aria-pressed` is not used).

### 5.12 Kbd hint

Mono 12px, `--text-2`, fill `--surface-3`, 1px `--line-strong`, radius 6px, min-width 22px, height 22px, centred. Shows `⌘ K` on Apple platforms and `Ctrl K` elsewhere. Render `Ctrl K` at SSR inside a fixed-width box (44px) and swap after mount to avoid shift/hydration mismatch.

### 5.13 Toast

Bottom-centre, 16px above safe-area, `--surface-3`, 1px `--line-strong`, radius `--radius-md`, Geist 14px, optional leading check icon in `--verdict`. Enter `translateY(12px to 0)` + opacity 240ms; auto-dismiss 2400ms; `role="status"` (polite); one at a time.

### 5.14 Logo tile / icon mapping

The `icon` strings in data are Font Awesome classes. The rebuild ships no Font Awesome. Map to inline SVG line icons (Recommendation: `lucide-react`, MIT; 18px or 20px, stroke 1.75, colour `--text-2` in cards and `--logo-ink` inside tiles):

`fa-location-dot` MapPin, `fa-graduation-cap` GraduationCap, `fa-language` Languages, `fa-trophy` Trophy, `fa-code` Code2, `fa-people-group` Users, `fa-chalkboard-user` Presentation, `fa-gavel` Gavel, `fa-cubes` Boxes, `fa-check-double` CheckCheck, `fa-chart-line` ChartLine, `fa-file-pdf` FileText, `fa-shield-halved` ShieldCheck, `fa-plug` Plug, `fa-vial` FlaskConical, `fa-masks-theater` Drama, `fa-flask-vial` TestTube, `fa-universal-access` Accessibility, `fa-sitemap` Network, `fa-code-branch` GitBranch, `fa-diagram-project` Workflow, `fa-layer-group` Layers, `fa-magnifying-glass-chart` SearchCheck, `fa-robot` Bot, `fa-puzzle-piece` Puzzle, `fa-handshake` Handshake, `fa-compass` Compass, `fa-brands fa-cloudflare` Cloud, `fa-brands fa-cpanel` Server. The per-skill `color` values in `skills.js` are ignored (they would add 8 extra hues).

Brand SVGs (`public/images/skills/*.svg`) are official marks, some with built-in discs (Next.js, Vercel); they cannot be tinted by masking. They live on the `--logo-tile` in both themes, greyscale at rest, in colour on hover/selection. This is the only multi-colour element on the site and it is user-triggered. Risk: bright tiles on dark ground need an in-browser look; fallback is a `--surface-3` tile with `invert(1)` for the single-ink marks (nextjs, vercel, github, express).

---

## 6. Per-section specification

### 6.0 Intro boot (once per session, at most 1.2s, skippable)

**Purpose:** set the verdict motif; never block content.

Trigger: first load of a session when `sessionStorage["ta-boot"]` is unset and motion is allowed. An inline head script adds `data-boot="1"` to `<html>` (so the overlay is visible before first paint and there is no flash of the page), sets `sessionStorage["ta-boot"]="1"`. Overlay markup is server-rendered, hidden by default, shown by `html[data-boot="1"] .boot { display: grid }`. No JS: overlay never shows.

Content (centred, `--bg` ground, full viewport, `z-index: var(--z-boot)`):
```
                       TA                      <- monogram, Bricolage 800, 64px, --text-1
            ______________________________
   Running on test 7                          <- mono-data, --accent; counter increments
                                  Accepted    <- replaces the line, chip style
                                                                   Skip  Esc   (bottom-right)
```
Timeline (total 1100ms to curtain start, curtain done at 1200ms):
- 0 to 120ms: monogram fades in (opacity 0 to 1) and a 1px accent line under it scales `scaleX 0 to 1` over 700ms.
- 120 to 760ms: line below reads `Running on test {k}` with k stepping 1 to 11 every ~58ms (11 is a nod to his own "test 11" line; purely decorative counter).
- 760ms: text swaps to the `Accepted` chip; check draws (200ms).
- 900ms: overlay slides up `translateY(0 to -100%)` over 300ms `--ease-inout`; hero choreography starts at 950ms (overlap).
- Skip: click, tap, `Esc`, `Enter`, `Space`, or the visible "Skip" button (focusable, autofocus). Skipping jumps to the curtain immediately (160ms fade-out) and starts hero choreography. On unmount, focus goes to `<body>` start (skip link is first tab stop).
- Reduced motion: overlay never renders (no boot). Repeat visits in the same session: no boot. A new tab or session shows it again.
- `aria-hidden="true"` on the overlay content; the page underneath is not `inert` (screen-reader users are never blocked); visible focus on Skip button.

### 6.1 Header

Fixed, `height: var(--header-h)`, `z-index: var(--z-header)`, solid `--bg` (no blur), bottom hairline `--line` that fades in (opacity) after 8px of scroll. Content container full-width with `var(--gutter)` inline padding (not the 1312 max, so it feels like chrome). Scroll progress: 2px bar pinned to the bottom edge of the header, `--accent`, `transform: scaleX(progress)`, origin left, driven by `useScroll` (page progress 0 to 1); reduced motion: still shown (it is information, not motion) but without smoothing.

```
>= xl (1280+):
[TA]  A About  B Experience  C Projects  D Stack  E Competitive  F Papers  G Education  H Contact   [ Search ⌘K ] [◐] [Résumé ↓]
=============================================(progress)=====

md to xl (768-1279):
[TA]        A  B  C  D  E  F  G  H                                           [🔍] [◐] [Résumé ↓]

< md (below 768):
[TA]   C · Projects                                                          [🔍] [◐] [☰]
```

- Monogram `TA`: Bricolage 800, 22px, `--text-1`, links to `#top`; hover: letters shift colour to `--accent` (colour transition 160ms). Accessible name "Tanjil Ahmed, back to top".
- Index labels in `xl`: letter in mono 12px + name Geist 14px 500. Short names: Experience, Projects, Stack, Competitive, Papers (full: Publications), Education, Contact, About. `aria-label` carries the full section name.
- md to xl: letters only (32x32 hit with 6px gaps = 44px target via padding), name in tooltip on hover or focus. Active letter chip: fill `--accent-soft`, text `--accent`.
- Below md: centre slot shows live "letter · name" of the active section (`aria-live="off"`; purely visual, the nav list is the accessible source). Menu button opens a full-screen index sheet: 8 rows (letter chip + full name + meta), 56px rows, Contact row last with primary styling; slide from top `translateY(-8px to 0)` + opacity 240ms; closes on selection, Esc, or tap on backdrop.
- Search trigger at `xl`: 160x36 pill, `--surface-2`, 1px `--line`, magnifier icon, "Search" in `--text-3`, kbd hint on the right; hover border `--line-strong`. Below xl: 44px icon button. Both open the command palette and have `aria-keyshortcuts="Control+K Meta+K"`.
- Résumé button: secondary-sm, label "Résumé", download icon, `href={profile.resume}` with `download`. Hidden below `md` (available in the index sheet and palette).
- Active-section tracking: `IntersectionObserver` with `rootMargin: "-45% 0px -50% 0px"`; the section crossing the viewport's vertical middle is active. Update the URL hash with `history.replaceState` only on user click, not on scroll.
- Skip link: first focusable element, "Skip to content", visible on focus (pinned top-left 16px, accent fill, `z-index: var(--z-skip)`).
- Header never hides on scroll direction (no layout surprises); it is slim by design.

### 6.2 Hero

**Data:** `profile.name`, `profile.availability`, `profile.title`, `profile.heroTagline`, `profile.heroSubline`, `profile.resume`, `projects[]`, plus three proof facts from `about.facts`/`achievements`.

**Copy (final):**
- Chip: `Open to Full-Time Roles` (`profile.availability`) with a 8px `--verdict` dot (status semantic), chip style = verdict-soft (green) is too loud here; use `--surface-2` fill, `--text-1` text, green dot only.
- Eyebrow line (mono-label, `--text-3`): `Full-Stack Software Engineer · Sylhet, Bangladesh` (`profile.title` + `about.facts[0].value`).
- **H1 (`display-xl`, two lines):** `Tanjil` / `Ahmed`
- **Lead (`display-md`, max 24ch, `<p>`):** `I build scalable products for the web.` (`profile.heroTagline`, normalised from "WEB" to lowercase; the word "web" is `--accent`.)
- **Sub-line (`body-lg`, `--text-2`, max 52ch):** `profile.heroSubline` verbatim: "Full-Stack Software Engineer working with Next.js, React, Node.js and Django. 2+ years shipping SaaS, e-commerce and web platforms for clients in the USA, Germany and Bangladesh, in a product team and as a freelancer."
- CTAs: primary-lg `View projects` (scrolls to `#projects`, arrow-down icon, magnetic); secondary-lg `Download résumé` (download icon); ghost-md `Search or jump` with kbd hint (opens palette; hidden below `md`).
- Proof strip (mono-data, `--text-2`, items separated by a 1px x 14px `--line-strong` rule):
  `Codeforces Expert · max 1678` | `2,000+ problems solved` | `USA · Germany · Bangladesh`
  (sources: `about.facts[3]`, `about.stats[2]`, `profile.heroSubline`.)

**Layout:**
```
>= lg (1024+):                                                               (hero min-height: min(100svh, 1000px))
+-----------------------------------------------------------------------------------------------+
| [TA]  ...header...                                                                            |
|                                                                                               |
|  (o) Open to Full-Time Roles                         +-- SUBMISSIONS -------------- ⏸ ------+  |
|  FULL-STACK SOFTWARE ENGINEER · SYLHET, BANGLADESH   | #    PROBLEM          LANG   VERDICT |  |
|                                                      | C06  ESMO BD Group    Next.js ✓ Acc. |  |
|  Tanjil                                              | C05  Pharma Nest BD   Next.js ✓ Acc. |  |
|  Ahmed                                               | C04  Sunnah Cure      Next.js ✓ Acc. |  |
|                                                      | C03  Uni Cover Page.. React   ✓ Acc. |  |
|  I build scalable products for the web.              | C02  MoneyPilot       Next.js ✓ Acc. |  |
|  Full-Stack Software Engineer working with ...       | C01  Enjoying Mock    Next.js ✓ Acc. |  |
|                                                      | Showing 6 of 11 · View all  →        |  |
|  [ View projects ↓ ]  [ Download résumé ]  [⌘K]      +--------------------------------------+  |
|  Codeforces Expert · max 1678 | 2,000+ problems | USA · Germany · Bangladesh                    |
|                                                                                  A ↓  scroll  |
+-----------------------------------------------------------------------------------------------+
   (canvas dot field behind everything, fading out toward the bottom edge)
```
- Columns: left cols 1 to 7, panel cols 8 to 12 (about 520px at 1312). Left block vertically aligned to the bottom third; panel top-aligned with the H1 cap line. Hero `padding-top: calc(var(--header-h) + 48px)`, `padding-bottom: 64px`.
- Tablet (`md` to `lg`): single column; order: chip, eyebrow, H1, lead, sub-line, CTAs, proof strip, panel (full width, 6 rows). Name size from the clamp (about 105 to 120px).
- Mobile (360): same order; H1 56px; CTAs stack full-width (primary then secondary, 52px each, 12px gap); proof strip wraps to 3 lines with the rule dividers hidden; panel rows 44px, Lang column hidden below `xs`, panel shows 5 rows.

**Submission panel specification**

Panel: `--surface-1`, 1px `--line`, radius `--radius-lg`. Header row 40px: left `SUBMISSIONS` (mono-label `--text-3`), right a pause/play icon button (32px visual, 44 hit; `aria-label` "Pause live submissions"/"Play live submissions"). Column heads (mono-label): `#`, `Problem`, `Lang`, `Verdict`. Rows 44px. Footer 40px: `Showing 6 of 11` (mono-data `--text-3`) and link-button `View all →` to `#projects`.

Columns (desktop grid `56px 1fr 96px 148px`): 
1. `#`: `C` + two-digit project index in data order (`C01` Enjoying Mock ... `C11` DermaQuest), mono-data `--text-3`, matching the card index in section C.
2. `Problem`: `project.name`, Geist 14px 500 `--text-1`, truncate with ellipsis.
3. `Lang`: first token of `project.languages` split by ` | ` (Enjoying Mock `Next.js`, MoneyPilot `Next.js`, Uni Cover Page Generator `React`, Sunnah Cure `Next.js`, Pharma Nest BD `Next.js`, ESMO BD Group `Next.js`, Netbios Tech `WordPress`, GreySheet `ASP.NET MVC 5`, OneSuite `Astro`, Bmboo Lighting `Shopify`, DermaQuest `Shopify`), mono-data `--text-2`.
4. `Verdict`: verdict chip (`Accepted`, or `Running on test k` while cycling).

Row example (final state): `C02  MoneyPilot  Next.js  ✓ Accepted`.

Cycle (when motion is allowed):
- Initial state at first paint (server-rendered, no animation): rows top to bottom `C05, C04, C03, C02, C01` all `Accepted` (5 rows; the 6th slot is empty). Panel is therefore never empty and is stable for LCP.
- Cycle starts 1600ms after hero entrance ends. Every **2800ms** the next project in data order after the last inserted one (starting at `C06 ESMO BD Group`, wrapping from `C11` to `C01`) is inserted at the top.
- Insert: new row `opacity 0 to 1` and `translateY(-12px to 0)` over 240ms `--ease-out`; existing rows shift down 44px via layout transform with `spring-layout`; the row beyond 6 fades out (opacity, 160ms) and unmounts.
- Verdict: chip shows `Running on test 1`; the counter steps every 160ms up to N, where **N = number of ` | ` separated tokens in that project's `languages`** (4 for Bmboo Lighting, 8 for Enjoying Mock). It then swaps to `Accepted` (chip scale 0.96 to 1 over 160ms, check draws 200ms).
- Pause conditions: pointer over the panel, focus inside the panel, the pause button, `document.hidden`, panel off-screen (IntersectionObserver, 0 threshold). Resume 600ms after the condition ends. Pausing never leaves a row stuck on `Running`; a running row finishes first.
- Row interaction: whole row is a `<button>` (opens project detail, 6.14). Hover: row fill `--surface-2`; focus ring inset. Keyboard: Tab enters the panel (rows are tab stops in order), Enter or Space opens detail.
- Touch: no hover pause; touch on panel pauses for 5s. Tap row opens detail.
- Reduced motion: no cycle, no counter. Static 6 rows `C01` to `C06` in ascending order, all `Accepted`, pause button not rendered. `View all` link remains.
- Accessibility: panel is `<section aria-label="Project submissions">` with a real `<table>` semantics (`role="table"`, rows as `role="row"`) or a `<ul>`; **do not** use `aria-live` (updates are decorative). The pause button satisfies WCAG 2.2.2.

**Ambient canvas field**

- Full-bleed canvas behind the hero (`position: absolute; inset: 0; z-index: var(--z-canvas)`; `pointer-events: none`; `aria-hidden`). Fades out toward the bottom with `mask-image: linear-gradient(to bottom, #000 55%, transparent 100%)`.
- Dot grid, pitch 28px, dot radius 1px (1.25px at devicePixelRatio 1), colour `rgb(var(--canvas-dot) / 0.22)`. DPR capped at 2. Resize via `ResizeObserver`; redraw only when needed (no idle rAF loop at rest).
- Pointer response: pointer position tracked on the hero container (`pointermove`, passive). Dots within 140px of the pointer: displaced away from it up to 6px (falloff `(1 - d/140)^2`), radius up to 2.25px, colour lerps to `rgb(var(--canvas-hot) / 0.9)`. Easing via `spring-pointer`; rAF runs only while any dot has non-zero energy, then stops.
- Idle ambient: a slow diagonal band (period 9s) lifts dot opacity by +0.06 across the field; runs only while the hero is visible and the tab is visible.
- Pause: `IntersectionObserver` (threshold 0) and `visibilitychange` stop the loop. Theme change: re-read `--canvas-dot`/`--canvas-hot` through a `MutationObserver` on `data-theme`.
- Touch: while a finger is down inside the hero (pointer events with `pointerType: "touch"`), the same response applies; it never calls `preventDefault` and never captures scrolling (`touch-action` untouched).
- Reduced motion: static dot grid (one paint), no pointer response, no idle band.
- Budget: at 1920x1080 that is about 2.7k dots; per-frame cost must stay under 2ms. Fallback if a low-power device drops below 50fps for 30 frames: freeze to static.

**Hero entrance choreography** (starts after boot or at 0ms; `--ease-expo`):
1. 0ms chip and eyebrow: opacity 0 to 1, `translateY(8px to 0)`, 600ms.
2. 80ms H1 line 1 "Tanjil", 170ms H1 line 2 "Ahmed": each line in an `overflow: hidden` wrapper (add `padding-block: 0.08em` so descenders are not cut), inner `translateY(105% to 0)`, 900ms.
3. 420ms lead: opacity, `translateY(16px to 0)`, 640ms.
4. 520ms sub-line, 600ms CTAs, 680ms proof strip: same, 640ms.
5. 450ms panel: opacity, `translateY(24px to 0)`, 700ms; its rows reveal with `--stagger-sm` (60ms).
6. 700ms canvas: opacity 0 to 1, 1200ms.
Reduced motion: everything visible immediately, no transforms. No-JS: everything visible (initial hidden states are applied only by JS-added classes).

### 6.3 A: About

**Data:** `about.eyebrow` "My story", `about.heading`, `about.paragraphs` (JSX with `<b>`), `about.stats`, `about.facts`, `profile.photo`, `profile.name`.

```
>= lg:
+-----------------------+  MY STORY
|                       |  From competitive programming to production code.        (display-lg)
|   [ badge portrait ]  |
|                       |  My path into software started with competitive ...       (body-lg x3)
|                       |  
| TANJIL AHMED          |  -----------------------------------------------------------
| Codeforces Expert     |   2+           11            2,000+          2
+-----------------------+   Years in     Projects      Problems        IEEE papers
   (cols 1-5)               industry     shipped       solved
                            -----------------------------------------------------------
                            Based in        Sylhet, Bangladesh
                            Education       B.Sc. in CSE, CGPA 3.80
                            Languages       English, Bengali, Hindi, Urdu
                            Codeforces      Expert, max rating 1678                     (cols 6-12)
```
- **Portrait badge:** `profile.photo`, cropped 4:5 (`object-fit: cover; object-position: 50% 28%`) inside a `--surface-1` card (radius `--radius-lg`, 1px `--line`, padding 10px), the photo itself radius 10px. The white backdrop reads as a contestant-badge photo; in dark theme apply `filter: brightness(0.92)` to tame glare. Caption under the photo inside the card: `Tanjil Ahmed` (Geist 600 16px) and `Codeforces Expert · max 1678` (mono-data `--text-3`). `alt="Portrait of Tanjil Ahmed"`. Width: 5 of 12 columns at `lg`, max 400px on tablet (centred), full width minus gutters on mobile (max 360px).
- Heading `display-lg`; paragraphs `body-lg` `--text-2`, `max-width: 60ch`, 24px gap.
- **Stats:** 4 cells, 1px `--line` dividers, each: `mono-stat` numeral (`--text-1`) over mono-label `--text-3`. Layout 4-up from `md`; 2x2 below. Count-up behaviour in 6.9. Values from `about.stats` (parse prefix/number/suffix: "2+", "11", "2,000+", "2").
- **Facts:** definition list `<dl>`, row grid `140px 1fr`, 16px icon (mapped, `--text-3`) left of label (mono-label), value Geist 16px `--text-1`; hairline between rows; stacks to label-over-value below `xs`.
- Reveal: portrait first (0ms), heading (80), paragraphs (160/220/280), stats (340, cell stagger `--stagger-sm`), facts (460, row stagger 40ms).

### 6.4 B: Experience

**Data:** `experience[]` (role with emoji stripped, organization, duration, details).

```
>= md:
  AUG 2024 – JUL 2026   |  o  Junior Software Engineer                               (heading, display font)
  2 yrs                 |  |  Technext Limited                                        (body, text-2)
                        |  |  01  Built responsive UI for GreySheet (USA), a coin ...
                        |  |  02  Built OneSuite's multilingual SaaS marketing site ...
                        |  |  03  Upgraded the Bmboo Lighting (USA) Shopify storefront ...
                        |  |  04  Shipped across multi-environment pipelines ...
                        |  |  Related:  GreySheet   OneSuite   Bmboo Lighting       (project chips)
                        |  |
  MAY 2024 – JUL 2024   |  o  Intern Software Engineer
  3 mos                 |     Technext Limited
                        |     01 Converted a custom design into ... DermaQuest ...
                        |     02 Built an international checkout ...
                        |     Related:  DermaQuest
```
- Left meta column (3 of 12): duration in mono-data `--text-2` (uppercase mono-label for month text), computed length below in mono-data `--text-3`. Length rule: inclusive month count between the two dates; if 12 or more, show `N yrs` (round to nearest whole year; `Aug 2024 – Jul 2026` is 24 months, shown "2 yrs"); otherwise `N mos` (`May 2024 – Jul 2024` is 3 months, shown "3 mos"). "Present" end dates count to the build month.
- Timeline: vertical 1px `--line-strong` rail with a 10px node per role (ring `--border-control`, fill `--bg`; the first role's node fills `--accent`). The rail's fill (accent, 1px) grows with scroll through the section (`scaleY` 0 to 1, origin top). Mobile: rail on the left at 12px, meta above the role.
- Role: `heading` Bricolage; organisation: Geist 16px `--text-2`. Details: ordered list, each item a grid `32px 1fr`, index `01` in mono-data `--text-3`, text `body` `--text-2` max 64ch, 14px between items.
- **Related projects:** any `projects[].name` found (case-insensitive substring) in a role's details renders a chip (36px, `--surface-2`, 1px `--line`, mono-data name + tiny arrow) that opens the project detail (6.14). Role 1: GreySheet, OneSuite, Bmboo Lighting; role 2: DermaQuest.
- Hover on a detail item: index turns `--accent`; no layout change.
- Reveal: each role block fades up as a unit (640ms); items stagger 60ms capped at 6.

### 6.5 C: Projects

**Data:** `projects[]` (11), `category` ("personal" 5, "client" 6), screenshots and links as listed.

**Section header + controls**
```
[ C ]  Projects                                                      11 PROJECTS
        ( All 11 )  ( Personal 5 )  ( Client 6 )          [ Using: Next.js × ]  <- appears only when set from Stack
```
- Filter: segmented control as a `role="radiogroup"` of three radio buttons (not a tablist; there are no panels). Items 40px tall, mono-data label plus count; selected: fill `--text-1`, text `--bg`; unselected: transparent, `--text-2`, 1px `--border-control` on the group; Arrow keys move selection within the group (roving tabindex), Home/End. A sliding selection pill animates with `transform` and `width` fixed per item via `layoutId` (spring-layout). Counts come from `projects.filter`.
- Optional "Using" chip: shown when the user pressed "View in Projects" in the Stack tray; clears with `×` (button `aria-label="Clear stack filter"`).
- Filtering animation: cards use `motion` layout (transform only) with `spring-layout`; leaving cards fade (opacity 0, 160ms) and scale to 0.98; entering cards fade in 240ms with `--stagger-xs`. Live region: `Showing 6 of 11 projects` (`role="status"`, visually hidden, polite). Reduced motion: instant swap, same live region.
- Empty state (only possible with a stack filter combined with category): text `No project here is tagged with {skill}. Clear filter` with a button; mono icon, centred in the grid area, 240px min height.

**Grid**
- Below `lg`: 1 column, gap 20px. From `lg`: 2 columns, gap 24px. If the visible count is odd, the last card spans both columns and uses the **wide variant** (screenshot left 55%, content right 45%, from `lg` only). Order follows `projects[]`. Index labels `C.01` to `C.11` follow data order and do not renumber when filtering.

**Card anatomy (standard variant)**
```
+--------------------------------------------------+
| ● ● ●   enjoying-mock.vercel.app          ↗       |  <- frame bar 36px: host from deployedLink, mono-data --text-3
|--------------------------------------------------|
|                                                  |
|        screenshot viewport  (aspect 16:10)       |  <- overflow hidden, image object-position top
|                                                  |
|--------------------------------------------------|
| C.01  PERSONAL                    Full Stack      |  <- mono-label, category chip-ish, projectType first segment
| Enjoying Mock                                    |  <- heading (display)
| An IELTS practice platform covering all four ... |  <- body-sm, 3-line clamp
| [Next.js] [React] [TypeScript] [Supabase] [+4]   |  <- tags
| [ Live site ↗ ]  [ Source ↗ ]      Details →      |  <- Live: secondary-sm; Source only when sourceCodeLink; Details = card's main button
+--------------------------------------------------+
```
- The frame bar's three dots are replaced by a single 8px `--line-strong` circle (avoid fake-browser cliché); the host text is real data. `projectType` is shown as "Full Stack", "Frontend", "Client", "Freelance", "SaaS Product" (first segment before ` · `) in mono-label; the full string appears in the detail view.
- **Stretched-link pattern:** the title is a `<button>` whose `::after` covers the card (opens detail); Live and Source are real `<a target="_blank" rel="noopener noreferrer">` above it (`position: relative; z-index: 1`). Each external link has the accessible name `Live site for {name} (opens in a new tab)`.
- **Screenshot viewport**: `aspect-ratio: 16 / 10`, `background: var(--surface-2)`, image rendered at the viewport's width with its natural height (use `next/image` with intrinsic width/height from the file so no CLS), `object-position: top`. Bottom fade `linear-gradient(to top, var(--surface-1), transparent)` 32px high, fades out on hover.
- **Scroll-on-hover/focus-within (tall captures):** applies to `dermaquest`, `enjoying-mock`, `esmo-bd-group`, `netbios-tech`, `onesuite`, `pharma-nest-bd`, `sunnah-cure` (1440x2600) and `cover-page-generator` (1440x1088, short travel). Generic rule: scroll distance fraction `f = 1 - (viewportHeight / renderedImageHeight)` where `renderedImageHeight = width x (h / w)`. Tall 1440x2600 gives `f = 1 - 0.625/1.806 = 0.654`, so `translateY(-65.4%)`. 1440x1088 gives `f = 0.17`. Images with `f <= 0.02` (moneypilot 1440x900; greysheet/bmboo 1200x760 are about 0.01 to 0.0) do not scroll. Compute `f` from intrinsic dimensions as a CSS custom property per card (`--scroll-end`).
  - Trigger: pointer hover or focus-within (keyboard) on the card.
  - Motion: `transform: translateY(var(--scroll-end))`, duration `clamp(2.4s, f x 7s, 5s)` (tall = about 4.6s), `--ease-inout`. Leave: return to 0 in 600ms `--ease-out`. Start delay 120ms so a quick fly-over doesn't trigger it.
  - Touch: no hover. When a card is at least 60% visible and has not yet been peeked this session, run one peek (scroll down to the end over 3.2s, return 600ms), then no more. Tap always opens detail (where the screenshot scrolls natively).
  - Reduced motion: no transform; the card shows the top of the capture only, and the detail view offers the native scroll.
  - GPU: `will-change: transform` applied only while animating (hover/peek), removed after.
- **Image failure or loading:** `--surface-2` placeholder with project initial in Bricolage 800 at 25% `--text-3`; frame keeps its 16:10 box. Use `priority` only for the first two visible cards; others lazy.
- **Hover/focus card:** border `--line-strong`, title underline (accent, 1px) slides `scaleX 0 to 1` (200ms); arrow `↗` in the frame bar shifts 2px. No lift, no shadow.
- **Tags:** first 4 tokens of `languages` (split by ` | `), then `+N`. In Netbios Tech, tokens like `PHP 8.1` and `Custom Theme` render verbatim.
- **Description:** `body-sm`, `line-clamp: 3` (full text in detail).
- Wide variant (odd last card at `lg+`): same pieces; frame left (aspect auto, fixed height 320px, same scroll rule), content right with `Details →` aligned bottom.

Responsive: at 360, frame bar 32px, content padding 16px, tags wrap, buttons: Live and Source side by side (each min 44px high); `Details →` becomes a text row under them (full-width, 44px).

### 6.6 D: Stack

**Data:** `skills` (9 groups, 70 items), `tapeWords` (14), `projects[].languages`.

**Concept:** the layers of a request path. Layers in order: Frontend (`skills.Frontend`, 18) → Backend / API (`skills.Backend`, 8) → Database (`skills["Databases & ORM"]`, 7) → Deploy / Platform (`skills["DevOps & Platforms"]`, 8). Languages (8), Developer Tools (5), Testing (4), Concepts & Practices (8) and Soft Skills (4) are housed as "Foundations".

```
>= lg:
  WRITTEN IN   [C] [C++] [JavaScript] [TypeScript] [Python] [Java] [PHP] [C#]            <- Languages strip

  +-- 1 FRONTEND ------+      +-- 2 BACKEND / API ---+      +-- 3 DATABASE ---------+      +-- 4 DEPLOY / PLATFORM --+
  | [React.js] [Next]  | -o-> | [Node.js] [Express]  | -o-> | [PostgreSQL] [Neon]   | -o-> | [Docker] [Vercel] ...   |
  | [Astro] ...        | HTTP | [Django] [DRF] ...   |  SQL | [Supabase] [MySQL]... |build | [Netlify] [Render] ...  |
  +--------------------+      +----------------------+      +-----------------------+      +-------------------------+

  USED IN  ( 4 projects )   [thumb] Enjoying Mock  [thumb] Sunnah Cure  ...        [ View in Projects → ]    <- tray

  FOUNDATIONS    Developer Tools        Testing           Concepts & Practices        Soft Skills
                 [Git] [GitHub] ...     [Vitest] ...      [Data Structures] ...       [Problem Solving] ...

  ====== Reliable ✓ Responsive ✓ Robust ✓ Scalable ✓ Secure ✓ ... (marquee band, full-bleed) ======
```
- Node: `--surface-1`, 1px `--line`, radius `--radius-lg`, padding 20px; header row: mono index `01` to `04`, layer title (`heading`), and item count (mono-data `--text-3`). Chips wrap with 8px gap. Node header is a button (`aria-pressed`) that selects the whole layer.
- Connectors between nodes (desktop): 1px `--line-strong` horizontal line with a mono-label above (`HTTP`, `SQL`, `build`: generic request-path labels, not claims) and a 6px `--accent` "packet" dot travelling left to right over 3000ms linear, infinite, `transform: translateX`, staggered 750ms between connectors; runs only while the section is in view; reduced motion: dot static at the midpoint. Mobile: connectors are vertical (16px high) between stacked nodes with the same packet moving `translateY`.
- Language strip: single row, wraps; label `WRITTEN IN` mono-label.
- Foundations: 4 groups in a 4-col grid from `lg` (2 cols `sm` to `lg`, 1 col below), each headed by mono-label.

**Selection and project highlighting**
- Select a skill chip (toggle) or a layer header. Multi-select allowed; selection = union of matching projects. `aria-pressed` on chips, group announces via status region: `4 projects use Next.js`.
- **Matching rule (implementation contract):** split `project.languages` on `|`, trim, lowercase; a skill matches a project if any token equals the skill's normalised name or any alias below. Matching is against the `languages` string only (no free-text search of descriptions).

| Skill | Matches tokens (besides own name) |
|---|---|
| React.js | `react`; implied by `next.js` |
| Next.js | `next.js` |
| CSS3 | `css` |
| GSAP / Motion | `gsap` |
| Tailwind CSS, Zustand, Zod, jsPDF, Astro, Bootstrap | own name |
| Django, Django REST Framework, Django ORM | `django rest framework` |
| Python | implied by `django rest framework` |
| ASP.NET MVC / Razor | `asp.net mvc 5`, `razor` |
| C# | implied by `asp.net mvc 5` |
| JWT / SimpleJWT | `jwt` |
| Supabase, Supabase Auth / RLS | `supabase` |
| PostgreSQL, Neon, Prisma ORM | `postgresql`, `neon`, `prisma` |
| Shopify / Liquid | `shopify`, `liquid` |
| WordPress | `wordpress` |
| PHP | `php 8.1` |
| JavaScript, TypeScript | own name |
| Playwright | `playwright` |
| axe-core (Accessibility), Web Accessibility | `axe-core` |
| Internationalisation (i18n) | `i18n (en / bn)`, `i18n (en / de)`, `i18n` |

  Skills with no match (e.g. C, C++, Vercel, Docker, Soft Skills) are still selectable; the tray reads `Not tagged on any listed project.` (neutral wording, no claim). Languages C and C++ also show a link `See competitive programming →` (to `#competitive`).
- **Used-in tray:** persistent region under the path, `min-height: 96px` (reserves space, no shift). Empty (nothing selected): `Select a skill or a layer to see where it ships.` (`--text-3`). Populated: horizontally wrapping project chips (thumbnail 40x25 from the screenshot top, name, category), each opens the detail; plus the link-button `View in Projects →` which sets the Projects stack filter and scrolls to `#projects`. Animation: chips enter with `--stagger-xs`, opacity and `translateY(6px to 0)`, 240ms.
- Hover (no selection): hovering a chip previews its count badge and softly outlines the matching project chips only if the tray already shows them; otherwise no motion.
- Keyboard: chips are in DOM order; Tab moves chip to chip within a node (arrow-key roving is NOT used here, there are 70 items, Tab is faster for users, and `Esc` clears selection when focus is inside the section).

**Marquee words (`tapeWords`)**
- Full-bleed band at the end of D, `border-block: 1px solid var(--line)`, height 96px (desktop), 72px (mobile). Items in Bricolage 560 / wdth 96, size `clamp(1.75rem, 1.2rem + 2vw, 3rem)`, `--text-1` at alternating tone (odd `--text-1`, even `--text-3`), each followed by a 10px `--accent` square (rotated 45deg) separator. List duplicated once for a seamless loop; the duplicate is `aria-hidden`. Speed 56px/s (`translateX(0 to -50%)`, linear, infinite). Hover/focus-within pauses; pause also off-screen.
- Edge masks: `mask-image: linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)`.
- Reduced motion: no animation; render the 14 words as a wrapped flex list (centred, gap 12px 28px), no duplicate.
- Semantics: a visually-hidden `<ul>` with the 14 words is the accessible source; the animated copy is `aria-hidden`.

### 6.7 E: Competitive programming

**Data:** rating history (see below), `achievements[]` (8), `codingProfiles[]` (4 visible), `about.facts[3]`, `about.stats[2]`.

```
>= lg (content column):
  +--------------------------------------------------+  +-----------------+
  | PEAK ● 1678                                      |  | 1678   Peak rating
  | 1900 ---------------------------------- CM 1900  |  | 247    Rated contests
  | 1600 ==========(Expert band tint)======= EXPERT  |  | 1,850+ Codeforces problems
  | 1400 ---------------------------- SPECIALIST     |  | 1731   CodeChef max (3★)
  | 1200 ---------------------------------- PUPIL    |  +-----------------+
  |        /\    /\/\_/\/`~~~~~~~~~~·(peak)          |
  |  ~~~~~/  \__/                                     |  contest tooltip on hover/scrub
  |  2021        2022        2023        2024  ...   |
  +--------------------------------------------------+
  [ View data as table ]

  STANDINGS (achievements)
  #  RESULT          ACHIEVEMENT                                                   
  1  Expert · 1678   Expert on Codeforces with a maximum rating of 1678 and 1,850+ problems solved.   ↗
  ...
  PROFILES   [Codeforces ↗] [CodeChef ↗] [LightOJ ↗] [GitHub ↗]
```
**Rating dataset (needed, not in the repo today).** Data contract: `src/data/ratingHistory` as an array in contest order of `{ contestId, name, date (ISO), rank, oldRating, newRating }`, **exported from the public Codeforces API `user.rating?handle=tanjil-ahmed`** by a one-off snapshot script (never fabricated, never hand-typed). Expected: 247 entries, final peak 1678. The brief's "1398 → 1678" must be verified against the snapshot: the stats strip shows **first rated contest's `newRating` and max `newRating`** computed from data; if the snapshot differs from the brief, the snapshot wins. Until the dataset exists, section E renders the stats + standings + profiles and the graph slot shows the "unavailable" state (below).

**Graph construction**
- SVG, `viewBox` computed from container size via `ResizeObserver` (no fixed aspect). Height: 360px (`lg`+), 320px (`md`), 260px (mobile). Margins: left 48px (y labels), right 16px (mobile) or 96px (desktop, band labels), top 24px, bottom 32px.
- X scale: **time** (contest date), so gaps show. Ticks: one per calendar year (mono-data `--text-3`), label at the January position; if fewer than 3 years, quarterly.
- Y scale: domain `[floor((min - 50)/100) x 100, ceil((max + 50)/100) x 100]`, ticks every 100 with 1px dotted lines at `--line` 50% (only band thresholds are solid).
- **Rank-band guides** (Codeforces thresholds, neutral by design to honour the one-accent rule): solid 1px `--line-strong` at 1200 (Pupil), 1400 (Specialist), 1600 (Expert), 1900 (Candidate Master) if inside the domain; labels right-aligned on the guide (mono-label `--text-3`: `PUPIL 1200`, `SPECIALIST 1400`, `EXPERT 1600`, `CM 1900`). The Expert band (1600 to 1899) is tinted `--accent` at 7% opacity; other bands untinted. (Do not reproduce the official rank colours; they include violet and green.)
- Line: 2px `--accent`, `stroke-linejoin: round`, `vector-effect: non-scaling-stroke`, monotone cubic interpolation is NOT used (it invents values between contests); use straight segments (`curveLinear`) so every vertex is a real result. Area below: single-hue gradient from `--accent` 14% at top to 0% at the baseline.
- **Peak marker:** at the max `newRating` (1678): 10px ring (2px `--accent`, fill `--bg`), a 1px dashed vertical drop to the x axis, and a label above in a pill (`Peak 1678`, mono-chip, `--accent-soft` fill, `--accent` text; flips left if within 96px of the right edge).
- **Latest marker:** last contest: 6px filled `--accent` dot.
- **Draw on scroll:** the line and area are revealed by a mask rect whose `transform: scaleX(0 to 1)` (origin left) is bound to the scroll progress of the graph element (`useScroll` offset `["start 85%", "start 35%"]`), so it scrubs both ways. No timer fallback needed; if `IntersectionObserver` is unavailable, show fully drawn. Peak marker fades/scales in (240ms) when the mask passes its x. Reduced motion: fully drawn at load, no scrub.
- **Scrubbing (pointer):** `pointermove` over the plot snaps to the nearest contest by x; a vertical 1px `--text-3` crosshair and a 8px `--accent` dot follow with `transform` (no easing lag beyond 60ms); tooltip (5.9) shows:
  ```
  Codeforces Round 9xx (Div. 2)         <- contest name, Geist 13px 500 --text-1 (truncate 28ch)
  12 Mar 2024 · rank 412                <- mono-data --text-2 (date en-GB short; rank from data)
  1523 → 1561   ▲ +38                   <- mono-data; ▲/▼ glyph + sign, colour --text-1 (no red/green)
  ```
  Tooltip placement: above the point, centred, 12px gap; flips below when within 80px of the top; clamps to the plot horizontally.
- **Touch:** `touch-action: pan-y` on the plot so vertical page scroll still works; horizontal drag scrubs; tap selects; the tooltip is lifted 56px above the finger so it isn't occluded; it persists until tapping outside or scrolling the page.
- **Keyboard:** the plot wrapper is `role="slider"`, `tabindex="0"`, `aria-valuemin=1`, `aria-valuemax=247` (length), `aria-valuenow=index+1`, `aria-valuetext="Contest 123 of 247, 12 Mar 2024, rating 1561, up 38"`, `aria-label="Codeforces rating history"`. Keys: Left/Right = 1 contest, Shift+Left/Right = 10, PageUp/PageDown = 25, Home = first, End = last, `P` = jump to peak. Focus shows the crosshair, dot and tooltip plus the focus ring around the plot. Tooltip content is mirrored in a visually-hidden `aria-live="polite"` region only while the slider is focused and the value changes (debounced 250ms).
- **Table alternative:** a link-button `View data as table` below the graph toggles a `max-height: 360px` scrollable `<table>` (columns: Date, Contest, Rank, Old, New, Change; mono-data; sticky head) in a disclosure (`aria-expanded`). Row count 247. This is the full accessible alternative to the SVG; the SVG itself is `role="img"`-wrapped inside the slider with a short summary `aria-label`: "Rating chart, first rated contest {n}, peak 1678, 247 rated contests."
- **Unavailable state:** if the dataset is missing/empty: a 360px-high placeholder with a flat 1px line and the text `Rating history unavailable right now.` plus a link `Open Codeforces profile ↗`. No spinner (data is static at build time).

**Stats column** (4 of 12 at `lg`, below the graph at tablet/mobile as a 2x2): `mono-stat` numeral + mono-label: `Peak rating` (max from data, expected 1678), `Rated contests` (247), `Codeforces problems` (`1,850+`, from the achievements text), `CodeChef max` (`1731`, with `3-star`). Count-up per 6.9.

**Standings (achievements)**
- Table, 8 rows from `achievements[]` (JSX text rendered as-is with the emphasis rules of 3.5). Columns: `#` (mono-data `--text-3`, 40px), `Result` (mono-data `--text-1`, 148px, **new factual microcopy derived from each text**), `Achievement` (body-sm to body, `--text-2`, 1fr), link icon (40px, `↗` when `link` set).
- `Result` column values by row: 1 `Expert · 1678`, 2 `3-star · 1731`, 3 `ICPC Dhaka · 2023`, 4 `NCPC · IUPC`, 5 `1st Runner-up`, 6 `2nd Runner-up`, 7 `3.80 / 4.00`, 8 `2,000+ solved`.
- Row with `link`: whole row is an `<a>` (new tab; name `…(opens in a new tab)`), hover per 5.6. Rows without link are static `<li>`.
- Mobile: columns collapse to `# + Result` on the first line (mono) and the achievement text below; link icon at the right of the first line.

**Coding profiles:** a "PROFILES" mono-label then chips from `codingProfiles` filtered to those with a non-empty `link` (**4 visible now: GitHub, Codeforces, CodeChef, LightOJ; LeetCode, AtCoder and GeeksforGeeks hide automatically**). Chip: 44px height, 24px icon tile (`--logo-tile`, radius 6px, `object-fit: contain`, jpg/png icons clipped to the tile) + Geist 14px 500 label + `↗`. Hover: icon tile `translateY(-1px)`, `↗` shifts 2px; external, new tab. Layout: wrap row, gap 12px.

**Section reveal:** graph frame fades in first; the scroll-scrub does the rest; stats count up when 60% in view; standings rows stagger `--stagger-xs` capped.

### 6.8 F: Publications

**Data:** `publications[]` (2).

```
>= md:
01   S-DrivingRecords: Blockchain Based Enhancing Trust and Transparency in Driving Records ...   (heading, display)
     Shovon Das Chowdhury, **Tanjil Ahmed**, Ruhul Amin, ...                                      (body-sm; author highlight)
     2024 International Conference (iCACCESS) · IEEE                                IEEE Xplore ↗  (mono-data / link-button)
-----------------------------------------------------------------------------------------------
02   SafetyNet: A Decentralized Police Complaint Management System ...
```
- Row grid `64px 1fr 160px` (md+): index mono-data `--text-3`, content, link at the right aligned to the top. Below md: single column; link below as a secondary-sm button.
- Title: `heading` Bricolage, `--text-1`, `max-width: 60ch` (titles are long, so the usual 32ch heading measure does not apply).
- Authors: all `--text-2`; the name equal to `profile.name` is `--text-1` weight 600 (match by string). Venue: mono-data `--text-3` (the `·` stays).
- The whole row is one `<a href={link} target="_blank" rel="noopener noreferrer">` with name "{title} (IEEE Xplore, opens in a new tab)". Hover: row fill `--surface-1`, title underline slides in, `↗` moves. Focus ring inset.
- Reveal: rows stagger 90ms.

### 6.9 G: Education & Leadership

**Data:** `education[]` (3), `activities[]` (4).

```
>= lg:
  EDUCATION  (cols 1-5)                      LEADERSHIP  (cols 6-12)
  2019 – 2024                                +------------------------+ +------------------------+
  o Sylhet Engineering College (affil. SUST) | [</>] Vice President    | | [👥] Treasurer, then VP |
  |  B.Sc. (Engg.) in CSE                    | SEC Programming Club    | | SEC CSE Society        |
  |  Sylhet, Bangladesh                      | FEB 2023 – FEB 2024     | | MAR 2023 – JUN 2024    |
  |  CGPA 3.80/4.00 (With Distinction)       | Led club operations ... | | Managed the society's  |
  o 2016 – 2018 Westpoint College ...        +------------------------+ +------------------------+
  o 2014 – 2016 Baramchal High School ...    | Programming Workshop... | | Problem Setter & Judge |
```
- Education: vertical timeline like B (node, rail), entries: `year` text split on ` · ` into the date line (mono-data) and the remainder (`CGPA 3.80/4.00 (With Distinction)`, `--text-1` weight 500 body-sm); institute `heading`-sized (`1.125rem`, Bricolage 640), degree body, location mono-data `--text-3`. Newest first as in data.
- Leadership: 2x2 card grid from `md` (1 column below), cards `--surface-1`, 1px `--line`, radius `--radius-lg`, padding 20px. Anatomy: 40px icon tile (`--surface-2`, mapped icon `--text-2`), role (`heading` at 1.125rem), organisation (body-sm `--text-2`), duration (mono-label `--text-3`), description (body-sm `--text-2`). Hover: border `--line-strong`; icon tile border `--accent`. Cards are static (no click), so no hover cursor changes.
- Reveal: columns stagger (education 0, leadership 120ms), cards `--stagger-sm`.

### 6.10 H: Contact

**Data:** `profile.email`, `profile.github`, `profile.linkedin`, `profile.resume`, `profile.availability`, `emailjsConfig` (backend behaviour is outside this spec; form UI states are defined here).

```
>= lg:
  [ H ]  Contact
  Have something worth shipping?                     (display-lg, wraps to 2 lines)
  Open to Full-Time Roles.                           (body-lg, with green status dot)

  DIRECT                                    SEND A MESSAGE
  ahmedtanjil12345@gmail.com   [copy]       Name *           Email *
  github.com/tanjilahmed12345  ↗            [____________]   [____________]
  linkedin.com/in/tanjilahmed01 ↗           Subject *
  Résumé (PDF)  ↓                           [_________________________________]
                                            Message *                              0 / 2000
  (cols 1-5)                                [_________________________________]
                                            [_________________________________]
                                            [ Send message → ]  (magnetic, lg)         (cols 6-12)
```
- Heading copy: `Have something worth shipping?` (new microcopy, no factual claim). Sub-line `profile.availability` with `--verdict` dot.
- **Direct links:** four rows, each 56px, hairlines between: label (mono-label `--text-3`) + value (Geist 16px 500 `--text-1`, break-all on mobile) + trailing action. Email row: trailing copy button (icon, 44px; on click: icon swaps to check for 1600ms, toast `Email copied`, live region announcement) and the value itself is a `mailto:` link. GitHub / LinkedIn: display `github.com/tanjilahmed12345`, `linkedin.com/in/tanjilahmed01` (protocol stripped), external. Résumé: `Résumé (PDF)` with download icon, `download` attribute. Clipboard failure: select the text and toast `Press Ctrl/Cmd C to copy`.
- **Form fields:** `Name` (autocomplete `name`), `Email` (type `email`, autocomplete `email`, `inputmode="email"`), `Subject`, `Message` (textarea). Visible labels, required marked with `*` plus `aria-required`; `novalidate` with custom validation.
- **Validation (on blur after first touch, then on input; full pass on submit):**
  - Name: required, 2+ characters. Error: `Tell me your name.`
  - Email: required, `/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/`. Error: `Enter a valid email, like name@company.com.`
  - Subject: required, 3+ characters. Error: `Add a short subject.`
  - Message: required, 20 to 2000 characters. Errors: `Write a little more so I can help (at least 20 characters).` / `Keep it under 2000 characters.`
  - On submit with errors: an error summary `role="alert"` above the button (`Fix {n} fields to continue.`, `--error`, with links to each field), focus moves to the first invalid field. No shake animation; the summary only fades in (160ms).
- **Submit states:** rest, hover, pressed, loading (5.1), success, error.
  - Success: the form is replaced (cross-fade 240ms, container height locked so there is no layout shift) by a panel: `Accepted` verdict chip (large variant, 28px high) + `heading` "Message sent." + body `Thanks, {name}. I'll reply to {email}.` (wording makes no response-time promise) + secondary button `Send another`. Focus moves to the "Message sent." heading (`tabindex="-1"`). `role="status"`.
  - Error: `Not sent` chip + alert text `That didn't go through. Try again, or email me directly at {email}.`, a primary `Try again` (keeps all field values) and the copy-email shortcut. Focus moves to the alert (`role="alert"`).
  - Offline (`navigator.onLine === false`): inline note above the button `You appear to be offline. Your message is kept; send when you're back.`; the button remains enabled and falls into the error state if the request fails.
  - Fallback when no mail service is configured (existing behaviour: open the mail app): button label stays "Send message"; success panel reads `Your mail app should open with the message ready.` plus the copy-email shortcut (state wording only; transport is an architecture decision).
- Honeypot field allowed (visually hidden via off-screen position, `tabindex="-1"`, `aria-hidden`, `autocomplete="off"`); must not alter the visible design.
- Mobile: fields stack, name/email full width, Send button full width (52px).

### 6.11 Footer

**Data:** `profile.name`, `profile.initials`, `profile.footerSubtitle`, links, section index.

```
+-----------------------------------------------------------------------------------+
| [TA]  Tanjil Ahmed                SECTIONS            ELSEWHERE                    |
|       Full-Stack Software         A About  B Experience ...   GitHub ↗  LinkedIn ↗ |
|       Engineer                    H Contact                   Email    Résumé ↓    |
| ------------------------------------------------------------------------------   |
| © 2026 Tanjil Ahmed                                       [ Back to top ↑ ]        |
|                                                                                    |
|  A c c e p t e d .   <- full-bleed wordmark, Bricolage 800 wdth 80%, 21vw, aria-hidden, outline only
+-----------------------------------------------------------------------------------+
```
- Columns: brand (cols 1 to 4), sections (5 to 8, two columns of 4 links, mono-label letter + Geist 14px), elsewhere (9 to 12). Mobile: stacked, 32px gaps.
- Year: render a build-time constant (avoid hydration mismatch); copy `© 2026 Tanjil Ahmed` (update by build date).
- `Back to top`: secondary-sm; smooth scroll to `#top`, then focus moves to `#top` (`tabindex="-1"` on the hero wrapper).
- **Wordmark:** `Accepted.` at `font-size: min(21vw, 22rem)`, `line-height: 0.8`, `-webkit-text-stroke: 1px var(--line-strong)`, transparent fill, trailing period filled `--accent`. `overflow: hidden` container (clip the bottom 8% so it reads as cropped). Reveal: inner `translateY(40% to 0)`, 900ms `--ease-expo` when 30% visible. Hover (pointer devices): stroke colour transitions to `--text-3` over 240ms; no other effect. Reduced motion: static. Purely decorative: `aria-hidden="true"`.

### 6.12 Command palette

Trigger: `Cmd/Ctrl + K` (global, prevented inside inputs only when the shortcut is the combo), `/` when focus is not in a field, header search trigger, hero ghost button. `Esc` closes.

```
>= md:                                           < md:
+---------------------------------------+        +-------------------------+ (top sheet, 8px inset)
| 🔍  Type a command or search...  esc  |        | 🔍 Type a command...  ✕ |
|---------------------------------------|        |-------------------------|
| NAVIGATE                              |        | NAVIGATE                |
|  A  About                          ↵  |        |  A  About               |
|  B  Experience                        |        |  ...                    |
|  ...                                  |        +-------------------------+
| PROJECTS                              |
|  C.01  Enjoying Mock       Personal   |
| ACTIONS                               |
|  Copy email   ahmedtanjil12345@...    |
|  Download résumé              PDF     |
|  Open GitHub                       ↗  |
|  Open LinkedIn                     ↗  |
|  Open Codeforces profile           ↗  |
|  Switch to light theme             T  |
|---------------------------------------|
|  ↑ ↓ navigate   ↵ select   esc close  |
+---------------------------------------+
```
- Shell: width `min(640px, 100vw - 32px)`, top 14vh (desktop), results `max-height: min(60vh, 440px)` scrollable, 8px inner padding. Mobile: pinned top 8px, full width minus 16px, results `max-height: 60svh`; dismiss via X or backdrop; safe-area inset respected.
- **Items:** Navigate (Top, A to H: 9 items; each shows the letter chip + name + meta), Projects (all 11: `C.xx`, name, category chip; selecting opens the detail dialog, closing the palette first), Actions: `Copy email` (shows address on the right), `Download résumé` (`profile.resume`), `Open GitHub`, `Open LinkedIn`, `Open Codeforces profile` (from `codingProfiles`), `Switch to light/dark theme` (label reflects target; right side shows current).
- Row: 44px, grid `32px 1fr auto`, radius 8px, icon/letter tile 28px. Active row: fill `--surface-2` and a 2px `--accent` leading bar. Matched characters rendered `--text-1` weight 600 (others `--text-2`).
- **Search:** case-insensitive fuzzy subsequence scoring on label plus keywords (e.g. `cv`, `resume`, `pdf` for résumé; `mail`, `copy`, `contact` for email; `gh`, `git` for GitHub; `li` for LinkedIn; `cf`, `rating` for Codeforces and section E; `dark`, `light`, `theme`, `mode` for theme; project stack tokens like `django`, `shopify` find projects via `languages`). Results re-group in the same order; empty groups hide. Empty query shows Navigate (first 5), Projects (first 4), Actions (all).
- No results: `No matches for "{query}"` plus the suggestion `Try a section (about), a project (money) or an action (resume).` (`role="status"`).
- **Keyboard and ARIA:** dialog `role="dialog" aria-modal="true" aria-label="Command palette"`; input `role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant` (id of the active option) `aria-autocomplete="list"`; list `role="listbox"`; groups `role="group"` with `aria-labelledby`; items `role="option" aria-selected`. Up/Down move (wrap), Home/End jump, `Enter` runs, `Esc` closes (clears query on first press if non-empty), Tab cycles inside the dialog (input, close button), `Ctrl/Cmd+K` again closes. Count announced: `{n} results` in a polite live region (debounced 300ms).
- **Motion:** backdrop opacity 0 to 1 (200ms); panel `opacity 0 to 1`, `scale 0.98 to 1`, `translateY(-8px to 0)` over 200ms `--ease-out`; close reverses in 120ms `--ease-in`. Active-row bar moves with a `layout` transform at `spring-layout`. Reduced motion: opacity only, 120ms.
- Actions feedback: `Copy email` closes the palette and shows the toast `Email copied`; `Download résumé` triggers the download and closes; external links open in a new tab; theme toggle keeps the palette open and updates the row label (the view-transition reveal is skipped while the palette is open: instant swap).

### 6.13 Project detail (dialog)

Entry points: card title/stretched link, hero panel row, Experience related chip, Stack tray chip, palette. Also deep-linkable: `?project={slug}` (kebab-case name, e.g. `enjoying-mock`) updated with `history.pushState`; browser Back closes the dialog; loading a URL with the param opens it. (Recommendation to the planner; not required to meet the design.)

```
>= lg (dialog 1120px wide, max-height 90svh):
+--------------------------------------------------------------------------------------+
| C.01 · PERSONAL                              ‹  1 / 11  ›                         ✕   |
|--------------------------------------------------------------------------------------|
| +--[ ● enjoying-mock.vercel.app ]-----------+   Full Stack · IELTS Mock Test Platform |
| |                                            |   Enjoying Mock                (display-md)
| |   screenshot, scrolls inside (native)      |   An IELTS practice platform covering ...
| |                                            |   HIGHLIGHTS
| |                                            |   01 Timed exam screen with highlighting...
| |                                            |   02 Supabase Auth and PostgreSQL ...
| |                                            |   03 Bangla explanations, band calc...
| |                                            |   STACK
| +--------------------------------------------+   [Next.js] [React] [TypeScript] ...
|   (cols 1-7, viewport height min(70vh, 640px)) [ ● Live  Visit live site ↗ ] [ Source ↗ ]
+--------------------------------------------------------------------------------------+
```
- Header (56px): left mono-label `C.{nn} · {CATEGORY}`; centre prev/next ghost icon buttons plus `n / 11` (mono-data); right close (44px). Prev/next wrap around the full list in data order (not the filtered list) and keys `[` and `]` also navigate (documented in a `title` and the footer hint, not shown on touch).
- **Screenshot frame:** same frame bar as card (host from `deployedLink`), viewport inside is a real scroll container: `overflow-y: auto; overscroll-behavior: contain; tabindex="0"; role="region"; aria-label="Screenshot of {name}, scrollable"`, image at 100% width (natural height), custom thin scrollbar (`scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent`). A bottom hint pill `Scroll ↓` (mono-chip, `--surface-3`) disappears after the first scroll or immediately if the image fits. For non-tall images (`moneypilot`, `greysheet`, `bmboo-lighting`) the frame fits to image aspect (no inner scroll). Keyboard: arrow/PageUp/PageDown scroll the focused region.
- **Content column (cols 8 to 12):** `projectType` in mono-label `--accent`; name `display-md`; category chip (mono-chip, `--surface-2`); description `body` `--text-2`; Highlights ordered list (`01`-`03`, same style as Experience); Stack: all `languages` tokens as tags; Links: primary `Visit live site ↗` (always present; every project has `deployedLink`) with the `Live` verdict chip beside it, secondary `View source ↗` only when `sourceCodeLink`; when null: static text `Source code is not public.` (mono-data `--text-3`, not a disabled button).
- Tablet (`md` to `lg`): single column, screenshot first (max-height 55svh), then content; dialog width `min(720px, 100vw - 48px)`.
- **Mobile (< md): full-screen sheet.** Slides up `translateY(100% to 0)` 320ms `--ease-expo`; header sticky with back chevron (labelled "Close"), counter and prev/next; screenshot frame height 56svh max with native scroll; content below; a sticky bottom action bar (`Visit live site`, plus `Source` icon button when present) with safe-area padding. Swipe-down-to-close is NOT implemented (conflicts with the inner scroll).
- **Motion (desktop and tablet):** backdrop 200ms; panel `opacity 0 to 1`, `translateY(16px to 0)`, `scale 0.98 to 1` over 280ms `--ease-out`; project switch (prev/next): content cross-fades 160ms with a 12px x-shift in the navigation direction (`translateX(+-12px)`), screenshot swaps with opacity only. Reduced motion: opacity only (120ms), no shifts. Optional enhancement (Recommendation, P2, drop if janky): shared-element transition of the card screenshot into the dialog frame with `motion` `layoutId`.
- Focus: on open, focus the dialog title (`tabindex="-1"` heading, announced as the dialog name via `aria-labelledby`); Tab order: close, prev, next, screenshot region, links; on close, return to the opener element (or, if the opener unmounted due to filtering, to the Projects heading). `Esc` closes. Backdrop click closes (pointerdown and pointerup both on the backdrop).
- Loading: image has the `--surface-2` placeholder; Live link and text appear immediately (no skeleton).

---

## 7. Cross-cutting interaction behaviour

### 7.1 Scroll-reveal (consistent, restrained)

- Variant `reveal`: `opacity 0 to 1` and `translateY(16px to 0)`, `--dur-reveal` (640ms), `--ease-out`, **once** (never re-hides on scroll up).
- Trigger: element's top crosses 88% of the viewport height (`amount: 0.12`, `margin: "0px 0px -10% 0px"`).
- Grouping: siblings stagger `--stagger-sm` (60ms), max 6 delay steps. Section header sequence: chip 0ms, title 60ms, meta 120ms, hairline 0 to 800ms.
- Elements already in view at load reveal on mount without delay beyond the hero choreography.
- Reduced motion: no transform, no opacity animation; content visible immediately. No-JS: visible (hidden states are applied only after hydration adds `data-reveal="pending"`; render those attributes on elements that start below the first viewport only).

### 7.2 Count-up

Applies to About stats and Competitive stats. Trigger: element at least 60% visible, once. Duration `--dur-count` 1400ms, `--ease-expo`. Parse each value into `prefix`, number (strip commas), `suffix` (`+`); animate the number with commas re-applied (en-US), suffix constant. SSR renders the final value; the animated element reserves its final width (render the final text in a hidden duplicate with `visibility: hidden` stacked via grid) so nothing shifts. `font-variant-numeric: tabular-nums` and Geist Mono guarantee stable width. Reduced motion: show final immediately. Screen readers read the final value only (`aria-label` on the wrapper, animated text `aria-hidden`).

### 7.3 Magnetic buttons

Applies only to primary buttons (hero `View projects`, contact `Send message`). Active area: button bounds expanded by 24px. Pointer inside: button translates toward the pointer by `0.28 x offset`, capped at 8px on each axis; inner label translates an extra `0.12 x offset`. `spring-magnetic`. Pointer leaves: spring back (about 400ms). Disabled when `(hover: none)`, on touch, on keyboard focus, when disabled/loading, and under reduced motion. The hit target does not move more than 8px, so clicks never miss.

### 7.4 Link and hover language (one family)

- Text links: underline thickness 1px to 2px, colour to accent (160ms).
- Rows and cards: border/fill steps up one surface or line tier; a thin accent element (bar or underline) reveals via `scale`.
- Arrows (`↗`, `→`): translate 2px in their direction (`transform`, 160ms).
- Nothing lifts or glows. No cursor replacement.

### 7.5 Active/pressed micro-feedback

`translateY(1px) scale(0.985)` over 90ms on buttons, chips and rows; releases at `--dur-fast`.

### 7.6 Tab visibility and performance

All loops (canvas, packets, marquee, submissions cycle) pause on `visibilitychange` and when off-screen. Canvas has a single DPR-capped context. `will-change` only during active animation. Images use `next/image` with intrinsic dimensions, `sizes` tuned per breakpoint (card: `(min-width: 1024px) 560px, 100vw`), AVIF/WebP via the framework. No layout shift: all media, panels, tray and form success states reserve their space.

---

## 8. Accessibility and reduced motion

Target: WCAG 2.2 AA by design. Nothing here is a conformance claim; it must be verified with axe, keyboard-only runs and a screen-reader pass (not yet done).

### 8.1 Rules

- **Landmarks:** `<header>`, `<nav aria-label="Sections">`, `<main id="content">`, one `<section aria-labelledby>` per lettered section, `<footer>`. One H1 (the name block inside hero `<h1><span>Tanjil</span> <span>Ahmed</span></h1>`; add a visually-hidden suffix `, Full-Stack Software Engineer`). H2 per section, H3 for cards, roles, publications.
- **Focus:** visible 2px ring on every interactive element in both themes (`--focus`, 3px offset; 3:1+ against adjacent colours, see 2.3); not obscured by the sticky header (`scroll-padding-top` and `scroll-margin-top` cover WCAG 2.4.11).
- **Keyboard:** everything reachable and operable; no keyboard traps (dialogs trap focus legitimately and release on close). Global shortcuts: `Ctrl/Cmd+K` palette, `/` palette (not in fields), `[` `]` in project dialog, `Esc` closes layers. Shortcuts documented in the palette footer. Provide a single-character-shortcut safe guard: `/`, `[`, `]` only fire when no input has focus and no modifier is held (WCAG 2.1.4).
- **Targets:** at least 44x44 for primary touch targets, 24x24 minimum everywhere (2.5.8).
- **Colour never alone:** verdict chips carry text; filter selection uses fill plus weight; graph delta uses a glyph and sign.
- **Names and labels:** icon buttons have `aria-label`; external links announce "opens in a new tab"; decorative SVG/canvas/wordmark are `aria-hidden`.
- **Live regions:** only user-caused changes announce (project count after filter, skill selection result, copy confirmation, form status, palette count). The submission panel and boot are never announced.
- **Text scaling:** 200% zoom and text-spacing overrides must not lose content; avoid fixed heights on text containers (frames with fixed heights contain images, not text).
- **Dialogs:** native `<dialog>` semantics, labelled, focus-managed, Esc closes, scroll locked without layout shift.
- **Forced colors (Windows High Contrast):** keep 1px borders on controls and chips (they stay visible), rely on `outline` for focus (not box-shadow), give the accent underline and verdict chips real borders, give SVG strokes `currentColor`-based fallbacks via `forced-color-adjust: auto`.
- **Language and direction:** `<html lang="en">`.
- **Unverified areas:** screen-reader behaviour of the slider-based graph, the combobox palette across VoiceOver/NVDA, the 4.5:1 result of `--text-3` on photo-adjacent surfaces, brand-mark tiles in dark mode, and Safari's `<dialog>` and View Transition behaviour. All require a real test pass.

### 8.2 Reduced-motion matrix (`prefers-reduced-motion: reduce`)

| Feature | Reduced behaviour |
|---|---|
| Boot | Not shown |
| Hero entrance, scroll reveals | None; content visible at once |
| Hero submissions | Static 6 rows (`C01`-`C06`), all Accepted, no pause button |
| Canvas | Single static paint, no pointer response, no ambient band |
| Magnetic buttons | Off |
| Count-up | Final values at once |
| Rating graph | Fully drawn at load; scrubbing, tooltip and keyboard still work (they respond to user input, not time) |
| Project card screenshot scroll | Off; detail view scrolls natively |
| Filter reflow | Instant, no layout animation |
| Palette, dialogs | 120ms opacity fade only |
| Marquee | Static wrapped list |
| Stack packets | Static dot at the connector midpoint |
| Theme switch | Instant, no view transition |
| Smooth scroll | `scroll-behavior: auto` |
| Footer wordmark, timeline fill, header progress bar | Wordmark static; timeline fully filled; header progress bar stays (it is data, updated without easing) |

Implement via one `useReducedMotion()` (from `motion`) plus a CSS `@media (prefers-reduced-motion: reduce)` block that sets `animation: none !important; transition-duration: 0.01ms !important` as a safety net. No user-facing "reduce motion" toggle is required.

### 8.3 Do not

- No purple, no second accent, no rainbow brand colours beyond the greyscale-to-colour skill marks, no gradient text, no glow or neon, no glassmorphism or backdrop-blur cards.
- No green except status semantics; no red/green graph deltas.
- No terminal prompts (`$`, `>_`) as decoration, no matrix rain, no typewriter text, no fake logs, no fake runtime/memory/uptime numbers.
- No invented clients, metrics, testimonials, awards or dates. Do not display what is not in `src/data` or the rating snapshot.
- Do not animate width, height, top/left, margin, box-shadow, filter or font axes; do not use JS-driven layout reads in scroll handlers.
- Do not use `-webkit-text-stroke` on body-size text; do not show display type below 20px.
- Do not use hover-only disclosure for essential content (everything hover-revealed is reachable by focus and tap).
- Do not auto-play anything that lasts over 5s without a pause path (submissions panel has one; marquee pauses on hover/focus and is hidden from AT; canvas is decorative and honours reduced motion).
- Do not add emoji, Font Awesome, or other icon fonts; do not tint brand SVGs with a custom colour.
- Do not truncate text without exposing the full text (via `title` or the accessible name).
- Do not hijack scroll (no scroll-jacking, snap or horizontal scroll sections) other than the intentional marquee and scrollable screenshot/table regions.

---

## 9. Content mapping (every data file has a home)

| Data | Home |
|---|---|
| `profile.name/title/heroTagline/heroSubline/availability` | Boot, Hero, Contact sub-line |
| `profile.email/github/linkedin/resume` | Header (résumé), Hero CTA, Palette, Contact, Footer |
| `profile.photo` | A About (badge portrait) |
| `profile.logo` | Not used (replaced by the typographic `TA` monogram); keep file for favicon/OG work |
| `profile.initials`, `footerSubtitle` | Header monogram, Footer |
| `about.*` | A About (eyebrow, heading, paragraphs, stats, facts) |
| `experience[]` | B Experience |
| `projects[]` (11) | Hero panel, C Projects, Project detail, Palette, Stack tray, Experience related chips |
| `skills` (9 groups) | D Stack (4 layers + Foundations) |
| `tapeWords` (14) | D Stack marquee band |
| rating dataset (new snapshot) | E graph and stats |
| `achievements[]` (8) | E Standings |
| `codingProfiles[]` | E Profiles, Palette (Codeforces), Footer links |
| `publications[]` (2) | F Publications |
| `education[]` (3), `activities[]` (4) | G Education & Leadership |
| `emailjsConfig` | Contact form transport (architecture spec) |
| `navLinks` | Superseded by the A to H section index (section 4.4) |

Skill items that exist only in `skills.js` (e.g. Remix, Redux, Axios, Vitest) have no project match and show the neutral "Not tagged" tray message; this is intentional and honest.

## 10. Acceptance criteria (for implementation review)

1. Dark and light themes both render every section with the token set in 2.2; contrast values in 2.3 are met (spot-check with a contrast tool).
2. Fonts load via `next/font/google` as specified; no layout shift above 0.05 CLS on first load (Lighthouse), no fallback-font flash visible at hero size.
3. Hero: H1 two-line mask reveal; submissions panel renders 5 pre-populated Accepted rows at first paint, cycles every 2800ms with `Running on test k` to `Accepted`, pauses on hover/focus/pause button/off-screen; reduced motion shows static rows.
4. Palette opens with `Cmd/Ctrl+K` and via two visible triggers; all 9 navigate items, 11 projects and 6 actions work; full keyboard operation with correct ARIA roles.
5. Projects: filter All/Personal/Client shows 11/5/6; tall screenshots scroll in the card on hover/focus; detail dialog shows description, highlights, all stack tokens, live link, conditional source link; Esc/backdrop close and focus return work.
6. Stack: selecting any skill or layer highlights matching projects via the alias table; no-match skills show the neutral message.
7. Rating graph (once data exists): mask-scrubbed draw on scroll, hover/touch/keyboard scrubbing with tooltip, rank-band guides, peak marker at the dataset maximum; data-table alternative present.
8. Header: active-section tracking, scroll progress bar, letter index, theme toggle (view transition where supported), all keyboard-operable; mobile index sheet works.
9. Contact form: validation messages as specified, loading/success/error states, direct links, copy-email feedback, résumé download.
10. No horizontal scroll from 360px to 1920px (except marquee and table regions); animations limited to transform/opacity; canvas and loops pause off-screen; `prefers-reduced-motion` behaviour matches 8.2.

## 11. Open items and risks (for the planner and owner)

- **Rating dataset is not in the repo.** A snapshot script against the public Codeforces API (`tanjil-ahmed`) is needed. The brief's "247 contests, 1398 to 1678" and the data's `1,850+` Codeforces problems versus the `2,000+` total across platforms are used as given; verify against the snapshot.
- Hero stat strip says `2,000+ problems solved` (`about.stats[2]`) while the first achievement says `1,850+` on Codeforces; the copy keeps each in its own context (hero total, E Codeforces stat). Do not merge them.
- Experience ends `Jul 2026` while the hero says `2+ years shipping ... in a product team and as a freelancer`; the copy is used verbatim from data, so the owner may want to reconcile tense in `src/data/profile.js` later.
- Brand-mark tiles on dark ground are the least certain visual call (5.14); review in the browser and use the stated fallback if they look noisy.
- Native `<dialog>` and `startViewTransition` support vary on older Safari; both degrade (headless dialog primitive; instant theme swap).
- Favicon and OG image still come from the old site (`public/favicon.ico`, `public/og-image.png`); a new monogram favicon (`TA`, Bricolage 800 on `--accent`) and OG card are out of scope here but should follow this palette.
