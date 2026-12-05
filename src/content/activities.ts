import type { Activity } from "./types";

/** University leadership roles and activities (kept separate from jobs). */
export const activities: readonly Activity[] = [
  {
    role: "Vice President",
    organization: "SEC Programming Club",
    duration: "Feb 2023 – Feb 2024",
    icon: "code-2",
    description:
      "Led club operations, organised programming contests and training sessions, and mentored students in competitive programming.",
  },
  {
    role: "Treasurer, then Vice President",
    organization: "SEC CSE Society",
    duration: "Mar 2023 – Jun 2024",
    icon: "users",
    description:
      "Managed the society's funds as Treasurer, then as Vice President organised academic events and technical seminars and coordinated activities between students and faculty.",
  },
  {
    role: "Programming Workshop Instructor",
    organization: "ACM Lab, Sylhet Engineering College",
    duration: "Mar 2020 – Apr 2024",
    icon: "presentation",
    description:
      "Taught data structures, algorithms and competitive programming to undergraduates, and trained teams for NCPC and ICPC regionals.",
  },
  {
    role: "Problem Setter & Judge",
    organization: "CSE Day 2024, Sylhet Engineering College",
    duration: "Feb 2024",
    icon: "gavel",
    description:
      "Designed algorithmic problems, prepared test cases, and judged the CSE Day 2024 programming contest.",
  },
];
