// The only content module allowed to read process.env (spec 5).

export const SITE_URL = "https://tanjilahmed.vercel.app";
export const SITE_TITLE = "Tanjil Ahmed | Full-Stack Software Engineer";
export const SITE_DESCRIPTION =
  "Tanjil Ahmed, Full-Stack Software Engineer from Sylhet, Bangladesh. CSE graduate (Sylhet Engineering College, SUST) with 2 years at Technext Ltd, 2 IEEE publications and ICPC Asia Dhaka Regional qualification. Next.js, React, Node.js, Django REST Framework, PostgreSQL.";
export const SITE_KEYWORDS =
  "Tanjil Ahmed, Tanjil Ahmed software engineer, Tanjil Ahmed Sylhet, Sylhet Engineering College, SUST CSE, Technext, full stack developer Bangladesh, Next.js developer, Django REST Framework developer, React developer Sylhet, ICPC, IEEE blockchain";

/** EmailJS configuration, read at build time from NEXT_PUBLIC_EMAILJS_* (default ""). */
export const EMAILJS = {
  serviceId: process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID ?? "",
  templateId: process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID ?? "",
  publicKey: process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY ?? "",
} as const;

/** True only when all three EmailJS values are non-empty; otherwise the mailto path ships. */
export const emailjsEnabled =
  EMAILJS.serviceId !== "" && EMAILJS.templateId !== "" && EMAILJS.publicKey !== "";
