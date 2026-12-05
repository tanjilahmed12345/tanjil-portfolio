import type { Education } from "./types";

/** Education history, newest first. `year` is free text shown on the right. */
export const education: readonly Education[] = [
  {
    institute: "Sylhet Engineering College (affiliated with SUST)",
    location: "Sylhet, Bangladesh",
    degree: "B.Sc. (Engg.) in Computer Science & Engineering",
    year: "2019 – 2024 · CGPA 3.80/4.00 (With Distinction)",
  },
  {
    institute: "Westpoint College",
    location: "Sylhet, Bangladesh",
    degree: "Higher Secondary Certificate (Science)",
    year: "2016 – 2018",
  },
  {
    institute: "Baramchal High School and College",
    location: "Sylhet, Bangladesh",
    degree: "Secondary School Certificate (Science)",
    year: "2014 – 2016",
  },
];
