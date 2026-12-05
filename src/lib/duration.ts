/**
 * Turns a date range such as "Mar 2024 – Present" into a length like "2 yrs 9 mos". Both ends
 * are counted inclusively (Jan to Jan = 1 mo). Port of the old util with an injectable `now`.
 * Returns "" when the range cannot be parsed, so callers can skip rendering it.
 */

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/** Hyphen, en dash or em dash can separate the two dates. */
const RANGE_SEPARATOR = /[-–—]/;

interface MonthYear {
  year: number;
  month: number;
}

function parseMonthYear(text: string, now: Date): MonthYear | null {
  if (text.toLowerCase() === "present") {
    return { year: now.getFullYear(), month: now.getMonth() };
  }
  const match = text.match(/([a-zA-Z]+)\s+(\d{4})/);
  if (!match) return null;
  const month = MONTH_INDEX[(match[1] ?? "").toLowerCase().slice(0, 3)];
  if (month === undefined) return null;
  return { year: Number(match[2]), month };
}

const plural = (count: number, unit: string) => `${count} ${unit}${count > 1 ? "s" : ""}`;

export function formatDuration(range: string, now: Date = new Date()): string {
  const parts = range.split(RANGE_SEPARATOR).map((part) => part.trim());
  if (parts.length !== 2) return "";

  const start = parseMonthYear(parts[0] ?? "", now);
  const end = parseMonthYear(parts[1] ?? "", now);
  if (!start || !end) return "";

  const totalMonths = (end.year - start.year) * 12 + (end.month - start.month) + 1;
  if (totalMonths <= 0) return "";

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  return [years > 0 && plural(years, "yr"), months > 0 && plural(months, "mo")]
    .filter(Boolean)
    .join(" ");
}
