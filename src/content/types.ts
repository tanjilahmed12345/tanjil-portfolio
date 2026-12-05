// Content types. T1 ships only SectionMeta; T2 extends this file with the full data model.
export interface SectionMeta {
  id: string;
  letter: "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
  label: string;
  title: string;
}
