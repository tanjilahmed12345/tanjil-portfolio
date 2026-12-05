import type { ReactNode } from "react";
import { CountUp } from "@/components/ui/CountUp";
import { Section } from "@/components/ui/Section";
import { about } from "@/content/about";
import { activities } from "@/content/activities";
import ratingSnapshot from "@/content/codeforces-rating.json";
import { education } from "@/content/education";
import { experience } from "@/content/experience";
import { profile } from "@/content/profile";
import { projects } from "@/content/projects";
import { publications } from "@/content/publications";
import { SECTIONS } from "@/content/sections";
import { skillGroups } from "@/content/skills";

export const dynamic = "force-static";

function counts(...parts: [number, string][]): ReactNode {
  return parts.map(([n, unit], i) => (
    <span key={unit}>
      {i > 0 ? " · " : null}
      <CountUp value={n} /> {unit}
    </span>
  ));
}

// Header meta derived from the content modules (design.md 4.4); never typed by hand.
const META: Record<string, ReactNode> = {
  about: counts([about.stats.length, "stats"], [about.facts.length, "facts"]),
  experience: counts([experience.length, "roles"]),
  projects: counts([projects.length, "projects"]),
  stack: counts([skillGroups.length, "groups"]),
  "competitive-programming": counts([ratingSnapshot.contests.length, "rated contests"]),
  publications: counts([publications.length, "papers"]),
  education: counts([education.length, "degrees"], [activities.length, "roles"]),
  contact: profile.availability,
};

// T3: lettered shells only. Section content arrives in T4 to T9.
export default function Home() {
  return (
    <main id="main" tabIndex={-1}>
      <h1 className="sr-only">{`${profile.name}, ${profile.title}`}</h1>
      {SECTIONS.map((section) => (
        <Section key={section.id} section={section} meta={META[section.id]} />
      ))}
    </main>
  );
}
