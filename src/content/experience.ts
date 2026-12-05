import type { ExperienceItem } from "./types";

/**
 * Professional work experience (jobs only), newest first. `duration` looks like
 * "Mon YYYY – Mon YYYY" (or "– Present"); the length shown beside it comes from formatDuration.
 * Role titles drop the decorative emoji prefixes of the old data (spec open question 1).
 */
export const experience: readonly ExperienceItem[] = [
  {
    id: "technext-junior",
    role: "Junior Software Engineer",
    organization: "Technext Limited",
    duration: "Aug 2024 – Jul 2026",
    details: [
      "Built responsive UI for GreySheet (USA), a coin and currency pricing platform for collectors and dealers, spanning 15+ page modules including marketplace, cart and subscription-gated pricing tools on ASP.NET MVC 5 and Razor.",
      "Built OneSuite's multilingual SaaS marketing site with Astro, React and TypeScript, with 140+ static pages, 155+ reusable components and a full SEO pipeline (JSON-LD, auto sitemaps, locale-aware Open Graph).",
      "Upgraded the Bmboo Lighting (USA) Shopify storefront with image zoom, variant swatches, sticky add-to-cart, a cart drawer and a free-shipping bar, refining 104 sections and 165+ snippets.",
      "Shipped across multi-environment pipelines (Dev, Beta, LiveTest, Production) as a core member of the JavaScript team, delivering features for USA and European clients under tight deadlines.",
    ],
  },
  {
    id: "technext-intern",
    role: "Intern Software Engineer",
    organization: "Technext Limited",
    duration: "May 2024 – Jul 2024",
    details: [
      "Converted a custom design into a production Shopify storefront for DermaQuest (USA), a 20+ year professional skincare brand, with a mobile-first responsive layout.",
      "Built an international checkout with multiple payment methods, a dynamic product catalog, and SEO and performance optimisations, then converted to a full-time role.",
    ],
  },
];
