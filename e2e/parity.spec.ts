import { expect, test } from "@playwright/test";
import { about } from "../src/content/about";
import { activities } from "../src/content/activities";
import { education } from "../src/content/education";
import { publications } from "../src/content/publications";
import { experience } from "../src/content/experience";
import { marqueeWords } from "../src/content/marquee";
import { projects } from "../src/content/projects";
import { richToPlain } from "../src/lib/rich-text";
import { getStackItems } from "../src/lib/stack";
import { skipBoot } from "./helpers";

/**
 * Content parity (spec 14), rendered text vs the content modules and the literals in the spec.
 * Rows covered so far: about (T5), experience (T5), projects (T6) and stack + marquee (T7). Later tasks append their rows.
 */
test.describe("parity: about", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("eyebrow, heading and the three paragraphs", async ({ page }) => {
    const section = page.locator("#about");
    await expect(section).toContainText("My story");
    await expect(section.locator("h3")).toHaveText(
      "From competitive programming to production code.",
    );
    await expect(section.locator("p.about-paragraph")).toHaveText([
      "My path into software started with competitive programming. Solving 2,000+ problems and qualifying for the ICPC Asia Dhaka Regional taught me to break hard problems down and write code that is both correct and efficient.",
      "At Technext Limited I turned that into production work: the pricing platform UI for GreySheet, a 140+ page multilingual SaaS site for OneSuite, and Shopify storefronts for brands in the USA. I learned to ship on deadlines, across Dev, Beta and Production, as part of a real team.",
      "Today I build complete products on my own, from database schema to deployment, with Next.js, Django REST Framework and PostgreSQL. I care about clean architecture, fast pages and interfaces that feel effortless to use.",
    ]);
    await expect(section.locator("p.about-paragraph")).toHaveText(
      about.paragraphs.map(richToPlain),
    );
    await expect(section.locator("p.about-paragraph strong")).toHaveText([
      "competitive programming",
      "ICPC Asia Dhaka Regional",
      "Technext Limited",
      "Next.js, Django REST Framework and PostgreSQL",
    ]);
  });

  test("four stats and four facts", async ({ page }) => {
    const stats = page.locator("#about ul.about-stats > li");
    await expect(stats.locator(".count-up .sr-only")).toHaveText(["2+", "11", "2,000+", "2"]);
    await expect(stats.locator(".about-stat-label")).toHaveText([
      "Years in industry",
      "Projects shipped",
      "Problems solved",
      "IEEE papers",
    ]);
    const facts = page.locator("#about dl.about-facts > div");
    await expect(facts.locator("dd")).toHaveText([
      "Sylhet, Bangladesh",
      "B.Sc. in CSE, CGPA 3.80",
      "English, Bengali, Hindi, Urdu",
      "Expert, max rating 1678",
    ]);
    await expect(facts.locator("dt")).toHaveText([
      "Based in",
      "Education",
      "Languages",
      "Codeforces",
    ]);
  });
});

test.describe("parity: experience", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("two roles with organisation, duration, computed length and bullets", async ({ page }) => {
    const roles = page.locator("#experience ul.exp-roles > li");
    await expect(roles).toHaveCount(2);
    await expect(roles.locator("h3")).toHaveText([
      "Junior Software Engineer",
      "Intern Software Engineer",
    ]);
    await expect(roles.locator(".exp-org")).toHaveText(["Technext Limited", "Technext Limited"]);
    await expect(roles.locator(".exp-duration")).toHaveText([
      "Aug 2024 – Jul 2026",
      "May 2024 – Jul 2024",
    ]);
    await expect(roles.locator(".exp-length")).toHaveText(["2 yrs", "3 mos"]);
    await expect(roles.nth(0).locator("ul.exp-details > li")).toHaveCount(4);
    await expect(roles.nth(1).locator("ul.exp-details > li")).toHaveCount(2);
    for (const [i, item] of experience.entries()) {
      await expect(roles.nth(i).locator("ul.exp-details > li")).toHaveText([...item.details]);
    }
  });

  test("related project chips link to the project hashes", async ({ page }) => {
    const chips = page.locator("#experience a.exp-chip");
    await expect(chips).toHaveText(["GreySheet", "OneSuite", "Bmboo Lighting", "DermaQuest"]);
    expect(await chips.evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual([
      "#project-greysheet",
      "#project-onesuite",
      "#project-bmboo-lighting",
      "#project-dermaquest",
    ]);
  });
});

test.describe("parity: projects", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("names, filter counts and per-card category come from the data", async ({ page }) => {
    const cards = page.locator("#projects article[data-project-slug]");
    await expect(cards.locator("h3")).toHaveText(projects.map((p) => p.name));
    await expect(page.locator("#projects .filter-btn")).toHaveText([
      "All 11",
      "Personal 5",
      "Client 6",
    ]);
    await expect(page.locator("#projects .project-index")).toHaveText(
      projects.map((_, i) => `C.${String(i + 1).padStart(2, "0")}`),
    );
  });
});

test.describe("parity: stack", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("the six layers hold all 78 item names and the marquee shows the 14 words", async ({
    page,
  }) => {
    await expect(page.locator("#stack h3")).toHaveText([
      "Interface",
      "Application & API",
      "Data",
      "Platform & delivery",
      "Quality (cross-cutting)",
      "Foundations",
    ]);
    const names = await page
      .locator("#stack .stack-chip-name")
      .evaluateAll((els) => els.map((el) => el.firstChild?.textContent ?? ""));
    expect([...names].sort()).toEqual(
      getStackItems()
        .map((i) => i.name)
        .sort(),
    );
    await expect(page.locator(".marquee-list:not([aria-hidden]) li")).toHaveText([...marqueeWords]);
    await expect(page.locator(".marquee-list:not([aria-hidden]) li")).toHaveText([
      "End-to-End Web App",
      "Reliable",
      "Responsive",
      "Robust",
      "Scalable",
      "Secure",
      "Accessible",
      "User Friendly",
      "Maintainable",
      "Interactive",
      "Optimized",
      "Bilingual Ready",
      "Production Grade",
      "Feature-Rich",
    ]);
  });
});

test.describe("parity: publications, education, activities (T8)", () => {
  test.beforeEach(async ({ page }) => {
    await skipBoot(page);
    await page.goto("/");
  });

  test("F: 2 publications with title, authors (owner marked), venue and IEEE link", async ({
    page,
  }) => {
    const rows = page.locator("#publications a.pub-row");
    await expect(rows).toHaveCount(2);
    for (const [i, pub] of publications.entries()) {
      await expect(rows.nth(i)).toHaveAttribute("href", pub.link);
      await expect(rows.nth(i)).toHaveAttribute("rel", "noopener noreferrer");
      await expect(rows.nth(i).locator(".pub-title-text")).toHaveText(pub.title);
      await expect(rows.nth(i).locator(".pub-authors")).toHaveText(pub.authors);
      await expect(rows.nth(i).locator(".pub-authors strong")).toHaveText("Tanjil Ahmed");
      await expect(rows.nth(i).locator(".pub-venue")).toHaveText(pub.venue);
    }
    await expect(page.locator("#publications h2")).toHaveText("Publications");
  });

  test("G: 3 education entries and 4 activities with duration and description", async ({
    page,
  }) => {
    const edu = page.locator("#education .edu-item");
    await expect(edu).toHaveCount(3);
    await expect(edu.locator(".edu-institute")).toHaveText(education.map((e) => e.institute));
    await expect(edu.locator(".edu-degree")).toHaveText(education.map((e) => e.degree));
    await expect(edu.locator(".edu-location")).toHaveText(education.map((e) => e.location));
    await expect(edu.nth(0).locator(".edu-dates")).toHaveText("2019 – 2024");
    await expect(edu.nth(0).locator(".edu-note")).toHaveText("CGPA 3.80/4.00 (With Distinction)");
    const cards = page.locator("#education .lead-card");
    await expect(cards).toHaveCount(4);
    await expect(cards.locator(".lead-role")).toHaveText(activities.map((a) => a.role));
    await expect(cards.locator(".lead-org")).toHaveText(activities.map((a) => a.organization));
    await expect(cards.locator(".lead-duration")).toHaveText(activities.map((a) => a.duration));
    await expect(cards.locator(".lead-desc")).toHaveText(activities.map((a) => a.description));
    await expect(page.locator("#education h2")).toContainText("Education & Leadership");
  });
});
