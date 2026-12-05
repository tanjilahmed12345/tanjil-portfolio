// Pure view helpers for the project cards and dialog (design.md 6.5, 6.13; spec 8.3).

/** Captures taller than 1.2x their width scroll inside the card and the dialog (spec 8.3). */
export const TALL_RATIO = 1.2;

export function imageRatio(image: { width: number; height: number }): number {
  return image.height / image.width;
}

export function isTall(image: { width: number; height: number }): boolean {
  return imageRatio(image) > TALL_RATIO;
}

/** Host shown in the frame bar: the deployed link without protocol, `www.` or trailing slash. */
export function displayHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  }
}

/** "Full Stack · IELTS Mock Test Platform" -> ["Full Stack", " · IELTS Mock Test Platform"]. */
export function splitType(projectType: string): [head: string, rest: string] {
  const at = projectType.indexOf(" · ");
  return at < 0 ? [projectType, ""] : [projectType.slice(0, at), projectType.slice(at)];
}

/** "C.01" for the zero-based position in data order. Labels never renumber when filtering. */
export function indexLabel(index: number): string {
  return `C.${String(index + 1).padStart(2, "0")}`;
}

/**
 * For each filter key, the slug of the card that spans both columns when that filter shows an
 * odd number of cards (design.md 6.5): the last card of that filter's list.
 */
export function wideSlugs<T extends { slug: string; category: string }>(
  items: readonly T[],
  filters: readonly string[],
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const filter of filters) {
    const list = filter === "all" ? items : items.filter((item) => item.category === filter);
    out[filter] = list.length % 2 === 1 ? list[list.length - 1]!.slug : null;
  }
  return out;
}
