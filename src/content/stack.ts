import type { LayerId, SkillId, StackItem, StackLayer } from "./types";

/**
 * Raw project tech token -> skill id (spec 5.3). `null` = descriptive, not a technology: the token
 * still shows as a `tech` chip but is skipped in `Project.stack`. Tokens are split on " | " only.
 */
export const TOKEN_TO_SKILL: Readonly<Record<string, SkillId | null>> = {
  "Next.js": "nextjs",
  React: "react",
  Astro: "astro",
  "Tailwind CSS": "tailwindcss",
  Bootstrap: "bootstrap",
  Zustand: "zustand",
  jsPDF: "jspdf",
  CSS: "css3",
  GSAP: "gsap",
  Vite: "vite",
  html2canvas: "html2canvas",
  jQuery: "jquery",
  ApexCharts: "apexcharts",
  TypeScript: "typescript",
  JavaScript: "javascript",
  "PHP 8.1": "php",
  i18n: "i18n",
  "i18n (EN / BN)": "i18n",
  "i18n (EN / DE)": "i18n",
  "Django REST Framework": "django-rest-framework",
  JWT: "jwt",
  Zod: "zod",
  "ASP.NET MVC 5": "aspnet-mvc",
  Razor: "aspnet-mvc",
  Stripe: "stripe",
  "bKash / Nagad": "bkash-nagad",
  PostgreSQL: "postgresql",
  Neon: "neon",
  Supabase: "supabase",
  Prisma: "prisma",
  WordPress: "wordpress",
  Shopify: "shopify",
  Liquid: "liquid",
  WPForms: "wpforms",
  Playwright: "playwright",
  "axe-core": "axe-core",
  "Custom Theme": null,
};

/** Skill ids that override the category default layer (Zod is Frontend in skills.ts). */
export const LAYER_OVERRIDES: Readonly<Record<SkillId, LayerId>> = { zod: "server" };

/** Category -> default layer for skills.ts items (spec 5.3). */
export const CATEGORY_LAYER: Readonly<Record<string, LayerId>> = {
  Languages: "foundation",
  Frontend: "client",
  Backend: "server",
  "Databases & ORM": "data",
  "DevOps & Platforms": "platform",
  "Developer Tools": "platform",
  Testing: "quality",
  "Concepts & Practices": "foundation",
  "Soft Skills": "foundation",
};

/** Technologies used by projects but absent from skills.ts. Generic lucide icons, no brand marks. */
export const EXTRA_STACK_ITEMS: readonly StackItem[] = [
  { id: "vite", name: "Vite", icon: "zap", layer: "client", extra: true },
  { id: "html2canvas", name: "html2canvas", icon: "camera", layer: "client", extra: true },
  { id: "jquery", name: "jQuery", icon: "braces", layer: "client", extra: true },
  { id: "apexcharts", name: "ApexCharts", icon: "chart-column", layer: "client", extra: true },
  { id: "stripe", name: "Stripe", icon: "credit-card", layer: "server", extra: true },
  { id: "bkash-nagad", name: "bKash / Nagad", icon: "wallet", layer: "server", extra: true },
  { id: "liquid", name: "Liquid", icon: "droplets", layer: "platform", extra: true },
  { id: "wpforms", name: "WPForms", icon: "clipboard-list", layer: "platform", extra: true },
];

/**
 * Layers in request-path order. The blurbs are short original UI copy (design.md), not facts about
 * the owner.
 */
export const STACK_LAYERS: readonly StackLayer[] = [
  {
    id: "client",
    label: "Interface",
    blurb: "What the browser renders and the user touches.",
    order: 1,
  },
  {
    id: "server",
    label: "Application & API",
    blurb: "Business logic, auth and the API boundary.",
    order: 2,
  },
  { id: "data", label: "Data", blurb: "Where state is stored and queried.", order: 3 },
  {
    id: "platform",
    label: "Platform & delivery",
    blurb: "Hosting, tooling and getting changes live.",
    order: 4,
  },
  {
    id: "quality",
    label: "Quality (cross-cutting)",
    blurb: "How changes are checked before they ship.",
    order: 5,
  },
  {
    id: "foundation",
    label: "Foundations",
    blurb: "Languages, CS concepts and soft skills: the fundamentals everything else rests on.",
    order: 6,
  },
];
