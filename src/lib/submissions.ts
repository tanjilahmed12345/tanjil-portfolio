import type { Project, ProjectCategory, StackItem } from "@/content/types";

/** One line of the hero submissions panel (spec 6, 8.1). No runtime, memory or score fields. */
export interface SubmissionRow {
  slug: string;
  name: string;
  category: ProjectCategory;
  /** First `foundation` skill of the project's stack, else its first stack item. */
  primaryTech: string;
}

/**
 * Builds one row per project in data order. `primaryTech` is the label of the first stack item
 * whose layer is `foundation`, falling back to the first stack item, then to the first raw tech
 * token, so a row never shows an empty cell.
 */
export function buildSubmissionRows(
  projects: readonly Pick<Project, "slug" | "name" | "category" | "stack" | "tech">[],
  stackItems: readonly Pick<StackItem, "id" | "name" | "layer">[],
): SubmissionRow[] {
  const byId = new Map(stackItems.map((item) => [item.id, item]));
  return projects.map((project) => {
    const resolved = project.stack.flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    });
    const pick = resolved.find((item) => item.layer === "foundation") ?? resolved[0];
    return {
      slug: project.slug,
      name: project.name,
      category: project.category,
      primaryTech: pick?.name ?? project.tech[0] ?? "",
    };
  });
}

/** `#01`..`#11` ordinal for a zero-based project index. */
export function ordinal(index: number): string {
  return `#${String(index + 1).padStart(2, "0")}`;
}
