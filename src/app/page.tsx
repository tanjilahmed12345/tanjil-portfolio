import { Fragment, type ReactNode } from "react";
import { CountUp } from "@/components/ui/CountUp";
import { About } from "@/components/sections/About";
import { Competitive } from "@/components/sections/Competitive";
import { EducationLeadership } from "@/components/sections/EducationLeadership";
import { Experience } from "@/components/sections/Experience";
import { Hero } from "@/components/sections/Hero";
import { Marquee } from "@/components/sections/Marquee";
import { Projects } from "@/components/sections/Projects";
import { Publications } from "@/components/sections/Publications";
import { Stack } from "@/components/sections/Stack";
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
import { STACK_LAYERS } from "@/content/stack";
import { getStackItems } from "@/lib/stack";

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
  stack: counts([STACK_LAYERS.length, "layers"], [getStackItems().length, "skills"]),
  "competitive-programming": counts([ratingSnapshot.contests.length, "rated contests"]),
  publications: counts([publications.length, "papers"]),
  education: counts([education.length, "degrees"], [activities.length, "roles"]),
  contact: profile.availability,
};

// Section bodies by id. Sections without an entry stay empty shells until T9.
const BODIES: Record<string, ReactNode> = {
  about: <About />,
  experience: <Experience />,
  projects: <Projects />,
  stack: <Stack />,
  "competitive-programming": <Competitive />,
  publications: <Publications />,
  education: <EducationLeadership />,
};

// T8: hero, A to G (+ marquee). Contact gets its content in T9.
export default function Home() {
  return (
    <main id="main" tabIndex={-1}>
      <Hero />
      {SECTIONS.map((section) => (
        <Fragment key={section.id}>
          <Section section={section} meta={META[section.id]}>
            {BODIES[section.id]}
          </Section>
          {section.id === "stack" ? <Marquee /> : null}
        </Fragment>
      ))}
    </main>
  );
}
