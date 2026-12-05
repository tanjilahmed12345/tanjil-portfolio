/** NFKD-normalise, lowercase, collapse each run of non-[a-z0-9] to "-", trim "-" (spec 5.2). */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
