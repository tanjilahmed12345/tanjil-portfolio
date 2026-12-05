import type { AboutContent } from "./types";

/** About section: the story, stat counters and quick facts. */
export const about: AboutContent = {
  eyebrow: "My story",
  heading: "From competitive programming to production code.",
  paragraphs: [
    [
      "My path into software started with ",
      { text: "competitive programming", mark: "strong" },
      ". Solving 2,000+ problems and qualifying for the ",
      { text: "ICPC Asia Dhaka Regional", mark: "strong" },
      " taught me to break hard problems down and write code that is both correct and efficient.",
    ],
    [
      "At ",
      { text: "Technext Limited", mark: "strong" },
      " I turned that into production work: the pricing platform UI for GreySheet, a 140+ page multilingual SaaS site for OneSuite, and Shopify storefronts for brands in the USA. I learned to ship on deadlines, across Dev, Beta and Production, as part of a real team.",
    ],
    [
      "Today I build complete products on my own, from database schema to deployment, with ",
      { text: "Next.js, Django REST Framework and PostgreSQL", mark: "strong" },
      ". I care about clean architecture, fast pages and interfaces that feel effortless to use.",
    ],
  ],
  stats: [
    { value: "2+", label: "Years in industry" },
    { value: "11", label: "Projects shipped" },
    { value: "2,000+", label: "Problems solved" },
    { value: "2", label: "IEEE papers" },
  ],
  facts: [
    { icon: "map-pin", label: "Based in", value: "Sylhet, Bangladesh" },
    { icon: "graduation-cap", label: "Education", value: "B.Sc. in CSE, CGPA 3.80" },
    { icon: "languages", label: "Languages", value: "English, Bengali, Hindi, Urdu" },
    { icon: "trophy", label: "Codeforces", value: "Expert, max rating 1678" },
  ],
};
