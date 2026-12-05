import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { about } from "@/content/about";
import { achievements } from "@/content/achievements";
import { activities } from "@/content/activities";
import { codingProfiles } from "@/content/coding-profiles";
import { education } from "@/content/education";
import { experience } from "@/content/experience";
import { marqueeWords } from "@/content/marquee";
import { profile } from "@/content/profile";
import { projects } from "@/content/projects";
import { SECTIONS } from "@/content/sections";
import { skillGroups } from "@/content/skills";
import { EXTRA_STACK_ITEMS } from "@/content/stack";
import { publications } from "@/content/publications";
import { ICON_MAP } from "@/components/ui/SkillIcon";
import { getStackItems } from "@/lib/stack";
import { richToPlain } from "@/lib/rich-text";
import { slugify } from "@/lib/slug";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PUBLIC = join(ROOT, "public");
const CONTENT_DIR = join(ROOT, "src", "content");

/** Width and height from a PNG (IHDR) or JPEG (first SOFn marker) header. */
function imageSize(file: string): { width: number; height: number } {
  const buf = readFileSync(file);
  if (buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset < buf.length) {
      if (buf[offset] !== 0xff) throw new Error(`bad JPEG marker in ${file}`);
      const marker = buf[offset + 1] as number;
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof)
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      offset += 2 + buf.readUInt16BE(offset + 2);
    }
  }
  throw new Error(`unsupported image: ${file}`);
}

describe("counts (spec 14)", () => {
  it("projects", () => {
    expect(projects).toHaveLength(11);
    expect(projects.filter((p) => p.category === "personal")).toHaveLength(5);
    expect(projects.filter((p) => p.category === "client")).toHaveLength(6);
    expect(projects.flatMap((p) => p.highlights)).toHaveLength(33);
    expect(projects.every((p) => p.highlights.length === 3)).toBe(true);
    expect(projects.flatMap((p) => p.tech)).toHaveLength(67);
    expect(projects.filter((p) => p.sourceCodeLink !== null).map((p) => p.slug)).toEqual([
      "moneypilot",
      "uni-cover-page-generator",
      "sunnah-cure",
      "pharma-nest-bd",
    ]);
    expect(projects.every((p) => p.deployedLink.startsWith("https://"))).toBe(true);
  });

  it("skills and stack", () => {
    expect(skillGroups).toHaveLength(9);
    expect(skillGroups.map((g) => [g.category, g.items.length])).toEqual([
      ["Languages", 8],
      ["Frontend", 18],
      ["Backend", 8],
      ["Databases & ORM", 7],
      ["DevOps & Platforms", 8],
      ["Developer Tools", 5],
      ["Testing", 4],
      ["Concepts & Practices", 8],
      ["Soft Skills", 4],
    ]);
    const items = skillGroups.flatMap((g) => g.items);
    expect(items).toHaveLength(70);
    expect(items.filter((i) => i.logo)).toHaveLength(46);
    expect(items.filter((i) => i.icon)).toHaveLength(24);
    expect(items.every((i) => Boolean(i.logo) !== Boolean(i.icon))).toBe(true);
    expect(new Set(items.filter((i) => i.logo).map((i) => i.logo)).size).toBe(45);
    expect(EXTRA_STACK_ITEMS).toHaveLength(8);
    expect(getStackItems()).toHaveLength(78);
  });

  it("small modules", () => {
    expect(marqueeWords).toHaveLength(14);
    expect(achievements).toHaveLength(8);
    expect(achievements.filter((a) => a.link !== null)).toHaveLength(3);
    expect(codingProfiles).toHaveLength(7);
    expect(codingProfiles.filter((p) => p.link !== "")).toHaveLength(4);
    expect(publications).toHaveLength(2);
    expect(education).toHaveLength(3);
    expect(activities).toHaveLength(4);
    expect(experience.map((e) => e.details.length)).toEqual([4, 2]);
    expect(experience).toHaveLength(2);
    expect(about.paragraphs).toHaveLength(3);
    expect(about.stats).toHaveLength(4);
    expect(about.facts).toHaveLength(4);
    expect(SECTIONS.map((s) => s.letter).join("")).toBe("ABCDEFGH");
    expect(Object.keys(profile)).toHaveLength(14);
  });
});

describe("ids and slugs", () => {
  it("project slugs", () => {
    expect(projects.map((p) => p.slug)).toEqual([
      "enjoying-mock",
      "moneypilot",
      "uni-cover-page-generator",
      "sunnah-cure",
      "pharma-nest-bd",
      "esmo-bd-group",
      "netbios-tech",
      "greysheet",
      "onesuite",
      "bmboo-lighting",
      "dermaquest",
    ]);
    for (const p of projects) expect(slugify(p.name)).toBe(p.slug);
  });

  it("experience and achievement ids", () => {
    expect(experience.map((e) => e.id)).toEqual(["technext-junior", "technext-intern"]);
    expect(achievements.map((a) => a.id)).toEqual(["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"]);
  });

  it("skill and extra ids are unique", () => {
    const ids = getStackItems().map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("skill ids follow slugify except the documented exceptions", () => {
    const exceptions: Record<string, string> = {
      "C++": "cpp",
      "C#": "csharp",
      "Next.js": "nextjs",
      "Node.js": "nodejs",
      "React.js": "react",
      "Express.js": "express",
      "Tailwind CSS": "tailwindcss",
      CSS3: "css3",
      HTML5: "html5",
      "NextUI / HeroUI": "heroui",
      "SCSS / Sass": "sass",
      "GSAP / Motion": "gsap",
      "Prisma ORM": "prisma",
      "ASP.NET MVC / Razor": "aspnet-mvc",
      "JWT / SimpleJWT": "jwt",
      "Django REST Framework": "django-rest-framework",
      "Shopify / Liquid": "shopify",
      "axe-core (Accessibility)": "axe-core",
      "Internationalisation (i18n)": "i18n",
      "Django ORM": "django-orm",
    };
    for (const item of skillGroups.flatMap((g) => g.items)) {
      const expected = exceptions[item.name] ?? slugify(item.name);
      expect(item.id, item.name).toBe(expected);
    }
  });
});

describe("text fidelity", () => {
  it("about paragraphs equal the source sentences", () => {
    expect(about.paragraphs.map(richToPlain)).toEqual([
      "My path into software started with competitive programming. Solving 2,000+ problems and qualifying for the ICPC Asia Dhaka Regional taught me to break hard problems down and write code that is both correct and efficient.",
      "At Technext Limited I turned that into production work: the pricing platform UI for GreySheet, a 140+ page multilingual SaaS site for OneSuite, and Shopify storefronts for brands in the USA. I learned to ship on deadlines, across Dev, Beta and Production, as part of a real team.",
      "Today I build complete products on my own, from database schema to deployment, with Next.js, Django REST Framework and PostgreSQL. I care about clean architecture, fast pages and interfaces that feel effortless to use.",
    ]);
  });

  it("about strong marks", () => {
    const strong = about.paragraphs.flatMap((p) =>
      p.flatMap((s) => (typeof s !== "string" && s.mark === "strong" ? [s.text] : [])),
    );
    expect(strong).toEqual([
      "competitive programming",
      "ICPC Asia Dhaka Regional",
      "Technext Limited",
      "Next.js, Django REST Framework and PostgreSQL",
    ]);
  });

  it("achievements equal the source sentences", () => {
    expect(achievements.map((a) => richToPlain(a.text))).toEqual([
      "Expert on Codeforces with a maximum rating of 1678 and 1,850+ problems solved.",
      "3-star (⭐) on CodeChef with a maximum contest rating of 1731.",
      "Qualified for the ICPC Asia Dhaka Regional Contest representing Sylhet Engineering College (2023).",
      "Qualified for the National Collegiate Programming Contest (NCPC) 2023 and competed in BUET IUPC 2022, SUST IUPC 2023 and SUST IUPC 2024.",
      "1st Runners-Up at the SEC Idea Hackathon 2022, pitching a technology-based solution under time pressure.",
      "2nd Runners-Up in the CSE DAY Programming Contest 2020 at Sylhet Engineering College.",
      "Graduated With Distinction with a CGPA of 3.80/4.00 in Computer Science & Engineering.",
      "Solved 2,000+ DSA problems across Codeforces, CodeChef, LightOJ and UVa.",
    ]);
    expect(richToPlain(achievements[6]!.text)).not.toContain("&amp;");
    expect(achievements.map((a) => a.link)).toEqual([
      "https://codeforces.com/profile/tanjil-ahmed",
      "https://www.codechef.com/users/tanjilvai",
      null,
      null,
      null,
      null,
      null,
      "https://lightoj.com/user/ahmedtanjil1",
    ]);
  });

  it("achievement marks are preserved", () => {
    const marks = (i: number) =>
      achievements[i]!.text.flatMap((s) => (typeof s === "string" ? [] : [[s.mark, s.text]]));
    expect(marks(0)).toEqual([
      ["title", "Expert"],
      ["figure", "1678"],
      ["figure", "1,850+"],
    ]);
    expect(marks(3).map(([mark]) => mark)).toEqual(["title", "title", "title", "title"]);
  });

  it("experience roles have no emoji and keep their durations", () => {
    expect(experience.map((e) => e.role)).toEqual([
      "Junior Software Engineer",
      "Intern Software Engineer",
    ]);
    for (const e of experience) expect(e.role).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(experience.map((e) => e.duration)).toEqual([
      "Aug 2024 – Jul 2026",
      "May 2024 – Jul 2024",
    ]);
  });

  it("profile carries the public contact fields", () => {
    expect(profile.name).toBe("Tanjil Ahmed");
    expect(profile.heroTagline).toBe("I build scalable products for the WEB");
    expect(profile.availability).toBe("Open to Full-Time Roles");
    expect(profile.email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    expect(profile.resume).toBe("/Tanjil_Ahmed_Resume.pdf");
    for (const key of ["photo", "logo", "resume"] as const) {
      expect(existsSync(join(PUBLIC, profile[key])), key).toBe(true);
    }
  });

  it("publications highlight the owner in the author list and share a venue", () => {
    for (const p of publications) {
      expect(p.authors).toContain(profile.name);
      expect(p.venue).toBe("2024 International Conference (iCACCESS) · IEEE");
      expect(p.link).toMatch(/^https:\/\/ieeexplore\.ieee\.org\/document\/\d+$/);
    }
  });
});

describe("assets", () => {
  it("every project image exists and its declared size matches the file header", () => {
    for (const p of projects) {
      const file = join(PUBLIC, p.image.src);
      expect(existsSync(file), p.slug).toBe(true);
      expect(imageSize(file), p.slug).toEqual({ width: p.image.width, height: p.image.height });
      expect(p.image.alt).toBe(`Screenshot of the ${p.name} website`);
    }
  });

  it("every skill logo exists and all 45 files are referenced", () => {
    const dir = join(PUBLIC, "images", "skills");
    const files = readdirSync(dir).filter((f) => f.endsWith(".svg"));
    expect(files).toHaveLength(45);
    const used = new Set(
      skillGroups.flatMap((g) => g.items.flatMap((i) => (i.logo ? [`${i.logo}.svg`] : []))),
    );
    for (const file of used) expect(files, file).toContain(file);
    expect([...used].sort()).toEqual([...files].sort());
  });

  it("coding-profile icons exist", () => {
    for (const p of codingProfiles) expect(existsSync(join(PUBLIC, p.icon)), p.name).toBe(true);
  });

  it("résumé PDFs in public/ and resume/ are byte-identical", () => {
    const a = readFileSync(join(PUBLIC, "Tanjil_Ahmed_Resume.pdf"));
    const b = readFileSync(join(ROOT, "resume", "Tanjil_Ahmed_Resume.pdf"));
    expect(a.equals(b)).toBe(true);
  });
});

describe("icons", () => {
  it("every icon key used by content resolves in the SkillIcon map", () => {
    const keys = [
      ...skillGroups.flatMap((g) => g.items.flatMap((i) => (i.icon ? [i.icon] : []))),
      ...EXTRA_STACK_ITEMS.flatMap((i) => (i.icon ? [i.icon] : [])),
      ...about.facts.map((f) => f.icon),
      ...activities.map((a) => a.icon),
    ];
    expect(keys.length).toBe(24 + 8 + 4 + 4);
    for (const key of keys) expect(ICON_MAP[key], key).toBeDefined();
  });
});

describe("module hygiene", () => {
  const files = readdirSync(CONTENT_DIR).filter((f) => f.endsWith(".ts"));

  it("no src/content file imports React or next/*", () => {
    for (const f of files) {
      const text = readFileSync(join(CONTENT_DIR, f), "utf8");
      expect(text, f).not.toMatch(/from\s+["'](react|react-dom|next)(\/[^"']*)?["']/);
      expect(text, f).not.toMatch(/(import|require)\(\s*["'](react|next)/);
    }
  });

  it("site.ts is the only file reading process.env", () => {
    for (const f of files) {
      const text = readFileSync(join(CONTENT_DIR, f), "utf8");
      if (f === "site.ts") expect(text).toContain("process.env");
      else expect(text, f).not.toContain("process.env");
    }
  });
});
