import { buildProjectsBySkill, normaliseStack } from "@/lib/stack";
import type { Project, ProjectCategory, SkillId } from "./types";

/**
 * Projects shown in the Projects section.
 *
 * category    "client" (Technext or freelance client work) or "personal"; drives the filter tabs
 * highlights  3 short bullets under the description
 * tech        the old `languages` string, split on " | " by normaliseStack
 * stack       derived skill ids (never hand-typed)
 * image       screenshot in public/images/projects/ (refreshed by the "Project screenshots" action)
 */
interface ProjectSource {
  slug: string;
  name: string;
  category: ProjectCategory;
  projectType: string;
  description: string;
  highlights: readonly string[];
  languages: string;
  image: { file: string; width: number; height: number };
  deployedLink: string;
  sourceCodeLink: string | null;
}

const SOURCES: readonly ProjectSource[] = [
  {
    slug: "enjoying-mock",
    category: "personal",
    name: "Enjoying Mock",
    projectType: "Full Stack · IELTS Mock Test Platform",
    description:
      "An IELTS practice platform covering all four modules, with 67 full Reading tests on a timed, computer-delivered exam screen, 46 Listening tests, 511 Writing questions and 123 Speaking cue cards.",
    highlights: [
      "Timed exam screen with highlighting and notes, server-side scoring, band estimates and answer review with evidence",
      "Supabase Auth and PostgreSQL with row-level security; admin panel to import, validate and publish tests",
      "Bangla explanations, band calculator and progress tracking; covered by Vitest and Playwright suites",
    ],
    languages:
      "Next.js | React | TypeScript | Supabase | PostgreSQL | Tailwind CSS | Zod | Playwright",
    image: { file: "enjoying-mock.jpg", width: 1440, height: 2600 },
    deployedLink: "https://enjoying-mock.vercel.app/",
    sourceCodeLink: null,
  },
  {
    slug: "moneypilot",
    category: "personal",
    name: "MoneyPilot",
    projectType: "Full Stack · Personal Finance Dashboard",
    description:
      "An all-in-one finance dashboard for expenses, budgets, savings goals, net worth and a lend/borrow ledger, with an app-like feel thanks to optimistic UI.",
    highlights: [
      "Client-first Zustand state synced to PostgreSQL in the background",
      "AI spending insights, auto merchant categorisation, anomaly detection, CSV import",
      "Dark/light themes, multi-currency, PDF export, calendar view, JWT-protected API",
    ],
    languages: "Next.js | TypeScript | PostgreSQL | Prisma | Zustand | JWT",
    image: { file: "moneypilot.jpg", width: 1440, height: 900 },
    deployedLink: "https://money-pilot-orcin.vercel.app/auth",
    sourceCodeLink: "https://github.com/tanjilahmed12345/money-pilot",
  },
  {
    slug: "uni-cover-page-generator",
    category: "personal",
    name: "Uni Cover Page Generator",
    projectType: "Frontend · University Assignment Tool",
    description:
      "A client-side tool that generates university assignment cover pages with 150 layouts in 16 categories and a real-time A4 live preview.",
    highlights: [
      "PDF / PNG / JPG / WEBP export via html2canvas and jsPDF",
      "Searchable layout gallery, switchable palettes and fonts, per-field toggles, logo upload, autosave",
      "Zero backend; every layout checked for overflow in headless Chrome, including Bengali text",
    ],
    languages: "React | TypeScript | Vite | Tailwind CSS | jsPDF | html2canvas",
    image: { file: "cover-page-generator.jpg", width: 1440, height: 1088 },
    deployedLink: "https://unicoverpage.vercel.app/",
    sourceCodeLink: "https://github.com/tanjilahmed12345/uni-cover-page-generator",
  },
  {
    slug: "sunnah-cure",
    category: "personal",
    name: "Sunnah Cure",
    projectType: "Full Stack · Appointment Booking Platform",
    description:
      "A full-stack Islamic medicine platform with 3 role-based dashboards, 34 pages and 40+ REST API endpoints covering the complete appointment lifecycle.",
    highlights: [
      "JWT auth, FSM appointment states, bKash, Nagad and Stripe payment options",
      "4-step health assessment, doctor-patient messaging, Django-signal notifications",
      "Bilingual (English/Bengali), deployed on Vercel + Render with Neon PostgreSQL",
    ],
    languages: "Next.js | Django REST Framework | PostgreSQL | Neon | JWT | Stripe | bKash / Nagad",
    image: { file: "sunnah-cure.jpg", width: 1440, height: 2600 },
    deployedLink: "https://sunnah-cure.vercel.app/",
    sourceCodeLink: "https://github.com/tanjilahmed12345/sunnah-cure",
  },
  {
    slug: "pharma-nest-bd",
    category: "personal",
    name: "Pharma Nest BD",
    projectType: "Full Stack · Online Pharmacy Platform",
    description:
      "A production-ready pharmacy e-commerce platform with medicine browsing, OTC/Rx filtering, cart, coupons and a 7-stage order lifecycle from pending to delivered.",
    highlights: [
      "Prescription upload with pharmacist review; bKash, Nagad, Rocket and COD payments",
      "Bilingual UI with Division → District → Upazila address hierarchy",
      "Layered architecture (services → repositories → API → Prisma), Zod, 40+ endpoints",
    ],
    languages: "Next.js | TypeScript | PostgreSQL | Prisma | Zustand | Zod | JWT",
    image: { file: "pharma-nest-bd.jpg", width: 1440, height: 2600 },
    deployedLink: "https://pharma-nest-bd.vercel.app/",
    sourceCodeLink: "https://github.com/tanjilahmed12345/pharma-nest-bd",
  },
  {
    slug: "esmo-bd-group",
    category: "client",
    name: "ESMO BD Group",
    projectType: "Client · Bangladesh · Food & Beverage Group Website",
    description:
      "A bilingual corporate website for a Bangladeshi food and beverage group, presenting 24 products across 4 categories and 3 beverage brands.",
    highlights: [
      "Product catalog with category, brand and product pages, 27 recipes, search and drink tools (finder quiz, compare, hydration calculator)",
      "English / Bangla toggle on fully static pages, per-category design tokens and CSS-only motion with no animation library",
      "Sharp image pipeline with size budgets; 87 Playwright specs covering accessibility (axe), links, i18n and forms",
    ],
    languages:
      "Next.js | React | TypeScript | Tailwind CSS | Playwright | axe-core | i18n (EN / BN)",
    image: { file: "esmo-bd-group.jpg", width: 1440, height: 2600 },
    deployedLink: "https://esmo-bd.com/",
    sourceCodeLink: null,
  },
  {
    slug: "netbios-tech",
    category: "client",
    name: "Netbios Tech",
    projectType: "Freelance · Germany · Data Center Services Website",
    description:
      "A bilingual company website for a Frankfurt-based data center field services provider, built on a custom WordPress theme with no page builder and no third-party requests.",
    highlights: [
      "Custom classic PHP theme with design tokens, core blocks and self-hosted fonts",
      "45 pages in English and German: 10 service pages, process, industries, coverage, careers, FAQ, Impressum",
      "Technical SEO with hreflang, JSON-LD ProfessionalService schema, Open Graph and a WPForms contact flow",
    ],
    languages: "WordPress | PHP 8.1 | Custom Theme | CSS | JavaScript | WPForms | i18n (EN / DE)",
    image: { file: "netbios-tech.jpg", width: 1440, height: 2600 },
    deployedLink: "https://netbiostech.com/",
    sourceCodeLink: null,
  },
  {
    slug: "greysheet",
    category: "client",
    name: "GreySheet",
    projectType: "Client · USA · Coin & Currency Pricing Platform",
    description:
      "Responsive UI for a pricing platform used by coin and currency collectors and dealers, spanning 15+ page modules with real-time API data.",
    highlights: [
      "Marketplace, shopping cart and subscription-gated pricing tool interfaces",
      "Mobile-first layouts for API pricing, dealer directory, news and publications",
      "Consistent UI across Dev, Beta, LiveTest and Production environments",
    ],
    languages: "ASP.NET MVC 5 | Razor | Bootstrap | jQuery | ApexCharts",
    image: { file: "greysheet.png", width: 1200, height: 760 },
    deployedLink: "https://www.greysheet.com/",
    sourceCodeLink: null,
  },
  {
    slug: "onesuite",
    category: "client",
    name: "OneSuite",
    projectType: "SaaS Product · Multilingual Marketing Website",
    description:
      "A multilingual marketing site for a SaaS platform with a dual i18n system serving 140+ static pages, built for speed and search visibility.",
    highlights: [
      "155+ reusable components covering 9 features and 7 competitor comparison pages",
      "SEO pipeline: Sheets-driven metadata, JSON-LD, auto sitemaps, locale-aware OG tags",
      "Astro SSG with zero-JS-by-default pages, GSAP/Motion animations, React islands",
    ],
    languages: "Astro | React | TypeScript | Tailwind CSS | GSAP | i18n",
    image: { file: "onesuite.jpg", width: 1440, height: 2600 },
    deployedLink: "https://onesuite.io/",
    sourceCodeLink: null,
  },
  {
    slug: "bmboo-lighting",
    category: "client",
    name: "Bmboo Lighting",
    projectType: "Client · USA · Shopify Storefront",
    description:
      "Conversion-focused upgrades to a lighting brand's Shopify store, with richer product pages and smoother cart interactions to reduce drop-off.",
    highlights: [
      "Image zoom, variant swatches, sticky add-to-cart and spec toggles",
      "Tuned spacing and typography across 104 sections and 165+ snippets",
      "Category collection templates, quick view, cart drawer, free-shipping progress bar",
    ],
    languages: "Shopify | Liquid | JavaScript | CSS",
    image: { file: "bmboo-lighting.png", width: 1200, height: 760 },
    deployedLink: "https://bmboo-lighting.com/",
    sourceCodeLink: null,
  },
  {
    slug: "dermaquest",
    category: "client",
    name: "DermaQuest",
    projectType: "Client · USA · Skincare E-commerce Store",
    description:
      "A custom design turned into a production Shopify storefront for a professional skincare brand with 20+ years in business and a global customer base.",
    highlights: [
      "Mobile-first responsive layout and a dynamic, easy-to-navigate catalog",
      "International checkout with multiple payment methods",
      "SEO and performance optimisation for fast loads and organic visibility",
    ],
    languages: "Shopify | Liquid | JavaScript | CSS",
    image: { file: "dermaquest.jpg", width: 1440, height: 2600 },
    deployedLink: "https://dermaquestinc.com/",
    sourceCodeLink: null,
  },
];

export const projects: readonly Project[] = SOURCES.map(
  ({ languages, image, ...rest }): Project => {
    const { tech, stack } = normaliseStack(languages);
    return {
      ...rest,
      tech,
      stack,
      image: {
        src: `/images/projects/${image.file}`,
        width: image.width,
        height: image.height,
        alt: `Screenshot of the ${rest.name} website`,
      },
    };
  },
);

/** Skill id -> slugs of the projects that use it, in project order. */
export const projectsBySkill: Readonly<Record<SkillId, readonly string[]>> =
  buildProjectsBySkill(projects);
