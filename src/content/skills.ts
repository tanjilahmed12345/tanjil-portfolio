import type { SkillGroup } from "./types";

/**
 * Skills grouped by category (9 groups, 70 items, order preserved).
 *
 * Each item has either:
 *   logo - file stem in public/images/skills/ (an official brand mark)
 *   icon - a key in the SkillIcon lucide map, drawn on `color` (former Font Awesome skills)
 * Ids follow slugify() except the explicit exceptions in spec 5.2. `django` and `django-orm`
 * share django.svg.
 */
export const skillGroups: readonly SkillGroup[] = [
  {
    category: "Languages",
    items: [
      { id: "c", name: "C", logo: "c" },
      { id: "cpp", name: "C++", logo: "cplusplus" },
      { id: "javascript", name: "JavaScript", logo: "javascript" },
      { id: "typescript", name: "TypeScript", logo: "typescript" },
      { id: "python", name: "Python", logo: "python" },
      { id: "java", name: "Java", logo: "java" },
      { id: "php", name: "PHP", logo: "php" },
      { id: "csharp", name: "C#", logo: "csharp" },
    ],
  },
  {
    category: "Frontend",
    items: [
      { id: "react", name: "React.js", logo: "react" },
      { id: "nextjs", name: "Next.js", logo: "nextjs" },
      { id: "astro", name: "Astro", logo: "astro" },
      { id: "remix", name: "Remix", logo: "remix" },
      { id: "heroui", name: "NextUI / HeroUI", logo: "heroui" },
      { id: "redux", name: "Redux", logo: "redux" },
      { id: "zustand", name: "Zustand", logo: "zustand" },
      { id: "tailwindcss", name: "Tailwind CSS", logo: "tailwindcss" },
      { id: "bootstrap", name: "Bootstrap", logo: "bootstrap" },
      { id: "html5", name: "HTML5", logo: "html5" },
      { id: "css3", name: "CSS3", logo: "css3" },
      { id: "sass", name: "SCSS / Sass", logo: "sass" },
      { id: "gsap", name: "GSAP / Motion", logo: "gsap" },
      { id: "axios", name: "Axios", logo: "axios" },
      { id: "shadcn-ui", name: "shadcn/ui", icon: "boxes", color: "#0f172a" },
      { id: "zod", name: "Zod", icon: "check-check", color: "#2563eb" },
      { id: "recharts", name: "Recharts", icon: "line-chart", color: "#0891b2" },
      { id: "jspdf", name: "jsPDF", icon: "file-text", color: "#dc2626" },
    ],
  },
  {
    category: "Backend",
    items: [
      { id: "nodejs", name: "Node.js", logo: "nodejs" },
      { id: "express", name: "Express.js", logo: "express" },
      { id: "django", name: "Django", logo: "django" },
      { id: "django-rest-framework", name: "Django REST Framework", logo: "djangorest" },
      { id: "aspnet-mvc", name: "ASP.NET MVC / Razor", logo: "dotnet" },
      { id: "jwt", name: "JWT / SimpleJWT", logo: "jwt" },
      {
        id: "supabase-auth-rls",
        name: "Supabase Auth / RLS",
        icon: "shield-check",
        color: "#16a34a",
      },
      { id: "rest-api-design", name: "REST API Design", icon: "plug", color: "#2563eb" },
    ],
  },
  {
    category: "Databases & ORM",
    items: [
      { id: "postgresql", name: "PostgreSQL", logo: "postgresql" },
      { id: "neon", name: "Neon", logo: "neon" },
      { id: "supabase", name: "Supabase", logo: "supabase" },
      { id: "mysql", name: "MySQL", logo: "mysql" },
      { id: "mongodb", name: "MongoDB", logo: "mongodb" },
      { id: "prisma", name: "Prisma ORM", logo: "prisma" },
      { id: "django-orm", name: "Django ORM", logo: "django" },
    ],
  },
  {
    category: "DevOps & Platforms",
    items: [
      { id: "docker", name: "Docker", logo: "docker" },
      { id: "vercel", name: "Vercel", logo: "vercel" },
      { id: "netlify", name: "Netlify", logo: "netlify" },
      { id: "render", name: "Render", logo: "render" },
      { id: "cloudflare-workers", name: "Cloudflare Workers", icon: "cloud", color: "#f38020" },
      { id: "cpanel", name: "cPanel", icon: "server", color: "#ff6c2c" },
      { id: "shopify", name: "Shopify / Liquid", logo: "shopify" },
      { id: "wordpress", name: "WordPress", logo: "wordpress" },
    ],
  },
  {
    category: "Developer Tools",
    items: [
      { id: "git", name: "Git", logo: "git" },
      { id: "github", name: "GitHub", logo: "github" },
      { id: "gitlab", name: "GitLab", logo: "gitlab" },
      { id: "vs-code", name: "VS Code", logo: "vscode" },
      { id: "postman", name: "Postman", logo: "postman" },
    ],
  },
  {
    category: "Testing",
    items: [
      { id: "vitest", name: "Vitest", icon: "flask-conical", color: "#65a30d" },
      { id: "playwright", name: "Playwright", icon: "drama", color: "#16a34a" },
      { id: "pytest", name: "pytest", icon: "flask-round", color: "#2563eb" },
      { id: "axe-core", name: "axe-core (Accessibility)", icon: "accessibility", color: "#7c3aed" },
    ],
  },
  {
    category: "Concepts & Practices",
    items: [
      { id: "data-structures", name: "Data Structures", icon: "network", color: "#16a34a" },
      { id: "algorithms", name: "Algorithms", icon: "git-branch", color: "#7c3aed" },
      { id: "system-design", name: "System Design", icon: "workflow", color: "#0f766e" },
      {
        id: "software-architecture",
        name: "Software Architecture",
        icon: "layers",
        color: "#c2410c",
      },
      { id: "technical-seo", name: "Technical SEO", icon: "search-check", color: "#ca8a04" },
      { id: "i18n", name: "Internationalisation (i18n)", icon: "languages", color: "#2563eb" },
      {
        id: "web-accessibility",
        name: "Web Accessibility",
        icon: "accessibility",
        color: "#0f766e",
      },
      { id: "ai-api-integration", name: "AI API Integration", icon: "bot", color: "#7c3aed" },
    ],
  },
  {
    category: "Soft Skills",
    items: [
      { id: "problem-solving", name: "Problem Solving", icon: "puzzle", color: "#2563eb" },
      { id: "team-collaboration", name: "Team Collaboration", icon: "handshake", color: "#16a34a" },
      { id: "mentoring", name: "Mentoring", icon: "presentation", color: "#7c3aed" },
      { id: "leadership", name: "Leadership", icon: "compass", color: "#dc2626" },
    ],
  },
];
