import type { Achievement } from "./types";

/** Achievement cards. `figure` marks numbers and years, `title` marks names and titles. */
export const achievements: readonly Achievement[] = [
  {
    id: "a1",
    text: [
      { text: "Expert", mark: "title" },
      " on Codeforces with a maximum rating of ",
      { text: "1678", mark: "figure" },
      " and ",
      { text: "1,850+", mark: "figure" },
      " problems solved.",
    ],
    link: "https://codeforces.com/profile/tanjil-ahmed",
  },
  {
    id: "a2",
    text: [
      { text: "3-star (⭐)", mark: "title" },
      " on CodeChef with a maximum contest rating of ",
      { text: "1731", mark: "figure" },
      ".",
    ],
    link: "https://www.codechef.com/users/tanjilvai",
  },
  {
    id: "a3",
    text: [
      "Qualified for the ",
      { text: "ICPC Asia Dhaka Regional Contest", mark: "title" },
      " representing Sylhet Engineering College (",
      { text: "2023", mark: "figure" },
      ").",
    ],
    link: null,
  },
  {
    id: "a4",
    text: [
      "Qualified for the ",
      { text: "National Collegiate Programming Contest (NCPC) 2023", mark: "title" },
      " and competed in ",
      { text: "BUET IUPC 2022", mark: "title" },
      ", ",
      { text: "SUST IUPC 2023", mark: "title" },
      " and ",
      { text: "SUST IUPC 2024", mark: "title" },
      ".",
    ],
    link: null,
  },
  {
    id: "a5",
    text: [
      { text: "1st Runners-Up", mark: "figure" },
      " at the ",
      { text: "SEC Idea Hackathon 2022", mark: "title" },
      ", pitching a technology-based solution under time pressure.",
    ],
    link: null,
  },
  {
    id: "a6",
    text: [
      { text: "2nd Runners-Up", mark: "figure" },
      " in the ",
      { text: "CSE DAY Programming Contest 2020", mark: "title" },
      " at Sylhet Engineering College.",
    ],
    link: null,
  },
  {
    id: "a7",
    text: [
      "Graduated ",
      { text: "With Distinction", mark: "title" },
      " with a CGPA of ",
      { text: "3.80/4.00", mark: "figure" },
      " in Computer Science & Engineering.",
    ],
    link: null,
  },
  {
    id: "a8",
    text: [
      "Solved ",
      { text: "2,000+", mark: "figure" },
      " DSA problems across Codeforces, CodeChef, LightOJ and UVa.",
    ],
    link: "https://lightoj.com/user/ahmedtanjil1",
  },
];
