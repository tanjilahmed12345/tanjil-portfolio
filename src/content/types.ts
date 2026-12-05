// Content data model (spec 5.1). Pure types: no React, no next/*.

/** strong = old <b>; figure = .highlight1 (numbers); title = .highlight2 (names/titles). */
export type Mark = "strong" | "figure" | "title";
export type RichSegment = string | { text: string; mark: Mark };
/** Concatenated segment text equals the old sentence exactly. */
export type RichText = readonly RichSegment[];

/** Key into the SkillIcon lucide map (spec 5.4). */
export type IconKey = string;

export interface Profile {
  name: string;
  firstName: string;
  initials: string;
  title: string;
  footerSubtitle: string;
  heroTagline: string;
  heroSubline: string;
  availability: string;
  email: string;
  github: string;
  linkedin: string;
  /** Asset paths are root-relative, e.g. "/images/profile.jpg". */
  resume: string;
  photo: string;
  logo: string;
}

export interface AboutContent {
  eyebrow: string;
  heading: string;
  paragraphs: readonly RichText[];
  /** `value` is kept as a display string, e.g. "2,000+". */
  stats: readonly { value: string; label: string }[];
  facts: readonly { icon: IconKey; label: string; value: string }[];
}

export interface ExperienceItem {
  id: string;
  /** Decorative emoji prefix stripped. */
  role: string;
  organization: string;
  /** Verbatim, e.g. "Aug 2024 – Jul 2026". */
  duration: string;
  details: readonly string[];
}

export type SkillId = string;
export type LayerId = "client" | "server" | "data" | "platform" | "quality" | "foundation";

export type ProjectCategory = "personal" | "client";
export interface Project {
  slug: string;
  name: string;
  category: ProjectCategory;
  projectType: string;
  description: string;
  highlights: readonly string[];
  /** Old `languages` split on " | ", order and exact text preserved. */
  tech: readonly string[];
  /** DERIVED in projects.ts via normaliseStack(); never hand-typed. */
  stack: readonly SkillId[];
  image: { src: string; width: number; height: number; alt: string };
  deployedLink: string;
  sourceCodeLink: string | null;
}

export interface SkillItem {
  id: SkillId;
  name: string;
  /** File stem in public/images/skills. */
  logo?: string;
  icon?: IconKey;
  color?: string;
}
export interface SkillGroup {
  category: string;
  items: readonly SkillItem[];
}
export interface StackLayer {
  id: LayerId;
  label: string;
  blurb: string;
  order: number;
}
export interface StackItem extends SkillItem {
  layer: LayerId;
  /** Not in skills.ts. */
  extra?: true;
}

export interface Achievement {
  id: string;
  text: RichText;
  link: string | null;
}
/** `link` of "" = hidden in the UI but kept in data. */
export interface CodingProfile {
  name: string;
  link: string;
  icon: string;
}
export interface Publication {
  title: string;
  authors: string;
  venue: string;
  link: string;
}
export interface Education {
  institute: string;
  location: string;
  degree: string;
  year: string;
}
export interface Activity {
  role: string;
  organization: string;
  duration: string;
  icon: IconKey;
  description: string;
}

export interface SectionMeta {
  id: string;
  letter: "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
  label: string;
  title: string;
}

export interface RatingChange {
  contestId: number;
  contestName: string;
  rank: number;
  /** Epoch seconds. */
  t: number;
  oldRating: number;
  newRating: number;
}
export interface RatingSnapshot {
  handle: string;
  /** ISO timestamp. */
  fetchedAt: string;
  rank: string;
  maxRank: string;
  rating: number;
  maxRating: number;
  contests: RatingChange[];
}
