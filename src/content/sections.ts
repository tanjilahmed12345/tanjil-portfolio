import type { SectionMeta } from "./types";

// Fixed order. Drives the header index, palette and section wrappers.
export const SECTIONS: readonly SectionMeta[] = [
  { id: "about", letter: "A", label: "About", title: "About" },
  { id: "experience", letter: "B", label: "Experience", title: "Experience" },
  { id: "projects", letter: "C", label: "Projects", title: "Projects" },
  { id: "stack", letter: "D", label: "Stack", title: "Stack" },
  {
    id: "competitive-programming",
    letter: "E",
    label: "Competitive programming",
    title: "Competitive programming",
  },
  { id: "publications", letter: "F", label: "Publications", title: "Publications" },
  {
    id: "education",
    letter: "G",
    label: "Education & Leadership",
    title: "Education & Leadership",
  },
  { id: "contact", letter: "H", label: "Contact", title: "Contact" },
];
