import { skillGroups } from "@/content/skills";
import {
  CATEGORY_LAYER,
  EXTRA_STACK_ITEMS,
  LAYER_OVERRIDES,
  STACK_LAYERS,
  TOKEN_TO_SKILL,
} from "@/content/stack";
import type { Project, SkillId, StackItem, StackLayer } from "@/content/types";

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

export interface LayerItem extends StackItem {
  /** True when the item starts a new skills.ts category inside its layer (a visual line break). */
  groupStart: boolean;
}
export interface LayerGroup {
  layer: StackLayer;
  items: LayerItem[];
}

/**
 * Stack items bucketed by layer, layers in request-path order, items in `getStackItems()` order.
 * `groupStart` marks where a layer changes skills.ts category (e.g. Languages -> Concepts inside
 * Foundations); extras and layer-overridden skills carry no category and never start a group.
 */
export function groupStackByLayer(
  items: readonly StackItem[] = getStackItems(),
  layers: readonly StackLayer[] = STACK_LAYERS,
): LayerGroup[] {
  const categoryById = new Map<SkillId, string>();
  for (const group of skillGroups)
    for (const item of group.items) categoryById.set(item.id, group.category);
  return [...layers]
    .sort((a, b) => a.order - b.order)
    .map((layer) => {
      const inLayer = items.filter((item) => item.layer === layer.id);
      // Extras (not in skills.ts) join the end of the layer's first category, so Liquid and WPForms
      // sit with Shopify and WordPress instead of trailing the developer tools.
      const skills = inLayer.filter((item) => !item.extra);
      const extras = inLayer.filter((item) => item.extra);
      // Layer-overridden skills (Zod) keep their id but belong to no category here.
      const categoryOf = (item: StackItem) =>
        LAYER_OVERRIDES[item.id] ? undefined : categoryById.get(item.id);
      const firstCategory = skills.map(categoryOf).find((c) => c !== undefined);
      let cut = skills.length;
      if (firstCategory !== undefined) {
        const next = skills.findIndex((item) => {
          const c = categoryOf(item);
          return c !== undefined && c !== firstCategory;
        });
        if (next !== -1) cut = next;
      }
      const ordered = [...skills.slice(0, cut), ...extras, ...skills.slice(cut)];
      let previous: string | undefined;
      const out = ordered.map((item): LayerItem => {
        const category = categoryOf(item);
        const groupStart =
          category !== undefined && previous !== undefined && category !== previous;
        if (category !== undefined) previous = category;
        return { ...item, groupStart };
      });
      return { layer, items: out };
    });
}
