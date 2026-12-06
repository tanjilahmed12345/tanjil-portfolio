import { StackExplorer, type ExplorerLayer } from "@/components/interactive/StackExplorer";
import { projects, projectsBySkill } from "@/content/projects";
import { groupStackByLayer } from "@/lib/stack";

/**
 * Generic request-path labels on the connectors between layers (design.md 6.6: decorative, not
 * claims). Keyed by the layer the connector follows; the last layer has none.
 */
const LINK_LABELS: Readonly<Record<string, string>> = {
  client: "HTTP",
  server: "SQL",
  data: "build",
  platform: "verify",
  quality: "rests on",
};

/**
 * Stack body (design.md 6.6, spec 5.3/8.4). Server component: it derives the layers from the
 * content modules and hands them to the one client island, which server-renders all 78 items.
 */
export function Stack() {
  const layers: ExplorerLayer[] = groupStackByLayer().map(({ layer, items }) => ({
    id: layer.id,
    label: layer.label,
    blurb: layer.blurb,
    order: layer.order,
    linkLabel: LINK_LABELS[layer.id] ?? null,
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      logo: item.logo,
      icon: item.icon,
      slugs: projectsBySkill[item.id] ?? [],
      groupStart: item.groupStart,
    })),
  }));
  return (
    <StackExplorer
      layers={layers}
      projects={projects.map((p) => ({ slug: p.slug, name: p.name, category: p.category }))}
    />
  );
}
