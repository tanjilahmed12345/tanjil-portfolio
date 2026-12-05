export interface ParsedStat {
  value: number;
  prefix: string;
  suffix: string;
}

/** parseStat("2,000+") -> { value: 2000, prefix: "", suffix: "+" }. Returns null when no number. */
export function parseStat(input: string): ParsedStat | null {
  const match = input.trim().match(/^([^\d]*)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const value = Number((match[2] ?? "").replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  return { value, prefix: match[1] ?? "", suffix: match[3] ?? "" };
}
