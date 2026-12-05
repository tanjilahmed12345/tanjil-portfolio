import type { Profile } from "./types";

/** Identity, contact links and shared assets (hero, contact, footer, boot, SEO). */
export const profile: Profile = {
  name: "Tanjil Ahmed",
  firstName: "Tanjil",
  initials: "TA",
  title: "Full-Stack Software Engineer", // shown on the boot screen
  footerSubtitle: "Full-Stack Software Engineer",
  heroTagline: "I build scalable products for the WEB",
  heroSubline:
    "Full-Stack Software Engineer working with Next.js, React, Node.js and Django. 2+ years shipping SaaS, e-commerce and web platforms for clients in the USA, Germany and Bangladesh, in a product team and as a freelancer.",
  availability: "Open to Full-Time Roles",

  email: "ahmedtanjil12345@gmail.com",
  github: "https://github.com/tanjilahmed12345",
  linkedin: "https://www.linkedin.com/in/tanjilahmed01/",

  // Public résumé (personal details like passport no., DOB and home address are removed).
  resume: "/Tanjil_Ahmed_Resume.pdf",

  photo: "/images/profile.jpg",
  logo: "/images/logo.png",
};
