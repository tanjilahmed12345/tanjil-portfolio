import { skillGroups } from "@/content/skills";
import {
  CATEGORY_LAYER,
  EXTRA_STACK_ITEMS,
  LAYER_OVERRIDES,
  TOKEN_TO_SKILL,
} from "@/content/stack";
import type { Project, SkillId, StackItem } from "@/content/types";

const LOWER_TOKEN_TO_SKILL: ReadonlyMap<string, SkillId | null> = new Map(
  Object.entries(TOKEN_TO_SKILL).map(([token, id]) => [token.toLowerCase(), id]),
);

/**
 * Splits a raw `languages` string on " | " only (never on "/", which appears inside "bKash / Nagad"
 * and "i18n (EN / BN)"), trims each token and resolves it to a skill id. Exact match first, then
 * case-insensitive. Unknown tokens throw so content errors fail tests and the build. Tokens mapped
 * to `null` stay in `tech` but are skipped in `stack`; `stack` is de-duplicated, first-seen order.
 */
export function normaliseStack(languages: string): { tech: string[]; stack: SkillId[] } {
  const tech = languages
    .split(" | ")
    .map((token) => token.trim())
    .filter((token) => token !== "");
  const stack: SkillId[] = [];
  for (const token of tech) {
    const id = Object.hasOwn(TOKEN_TO_SKILL, token)
      ? TOKEN_TO_SKILL[token]
      : LOWER_TOKEN_TO_SKILL.get(token.toLowerCase());
    if (id === undefined) {
      throw new Error(`normaliseStack: unknown tech token "${token}"`);
    }
    if (id !== null && !stack.includes(id)) stack.push(id);
  }
  return { tech, stack };
}

/** Skills items (with their layer) followed by the 8 extras: 78 items. */
export function getStackItems(): StackItem[] {
  const fromSkills = skillGroups.flatMap((group) => {
    const defaultLayer = CATEGORY_LAYER[group.category];
    if (!defaultLayer) throw new Error(`getStackItems: no layer for category "${group.category}"`);
    return group.items.map((item): StackItem => ({
      ...item,
      layer: LAYER_OVERRIDES[item.id] ?? defaultLayer,
    }));
  });
  return [...fromSkills, ...EXTRA_STACK_ITEMS];
}

/** Skill id -> slugs of the projects that use it, in project order. */
export function buildProjectsBySkill(
  projects: readonly Pick<Project, "slug" | "stack">[],
): Record<SkillId, string[]> {
  const out: Record<SkillId, string[]> = {};
  for (const project of projects) {
    for (const id of project.stack) (out[id] ??= []).push(project.slug);
  }
  return out;
}
