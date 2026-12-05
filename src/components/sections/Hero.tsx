import { ArrowDown, Download } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { HeroField } from "@/components/interactive/HeroField";
import { Magnetic } from "@/components/ui/Magnetic";
import { SubmissionsPanel } from "@/components/interactive/SubmissionsPanel";
import { about } from "@/content/about";
import { profile } from "@/content/profile";
import { projects } from "@/content/projects";
import { getStackItems } from "@/lib/stack";
import { buildSubmissionRows } from "@/lib/submissions";

const delay = (ms: number, rise?: number): CSSProperties =>
  ({ "--d": `${ms}ms`, ...(rise ? { "--rise": `${rise}px` } : null) }) as CSSProperties;

/**
 * The data spells the tagline's last word in capitals (it would be spelled out letter by letter by
 * some screen readers); the DOM carries it in lower case, in accent, so what is shown is also what
 * is read. Only that one word differs from the data: e2e/hero-extras.spec.ts checks the rest of the
 * string exactly and the word case-insensitively.
 */
function Tagline({ text }: { text: string }): ReactNode {
  return text.split(/\b(WEB)\b/).map((part, i) =>
    part === "WEB" ? (
      <span key={i} className="text-accent">
        {part.toLowerCase()}
      </span>
    ) : (
      part
    ),
  );
}

/**
 * Hero (design.md 6.2). Everything visible is server-rendered, including the h1 (the LCP element);
 * the entrance is CSS keyframes with no JS gate, held while the boot overlay is up. Client islands:
 * the live submissions panel and the canvas field.
 */
export function Hero() {
  const rows = buildSubmissionRows(projects, getStackItems());
  const based = about.facts.find((fact) => fact.label === "Based in")?.value;
  const lastName = profile.name.replace(new RegExp(`^${profile.firstName}\\s*`), "");
  const proof = [
    `Codeforces ${about.facts.find((fact) => fact.label === "Codeforces")?.value ?? ""}`.trim(),
    ...about.stats
      .filter((stat) => stat.label === "Problems solved")
      .map((stat) => `${stat.value} ${stat.label.toLowerCase()}`),
  ];

  return (
    <section id="hero" aria-labelledby="hero-title" data-hero="" className="hero">
      <div className="hero-bg" aria-hidden="true">
        <HeroField />
      </div>
      <div className="hero-inner">
        <div className="hero-head">
          <p className="hero-chip hero-in" style={delay(0, 8)}>
            <span className="hero-dot" aria-hidden="true" />
            {profile.availability}
          </p>
          <p className="hero-eyebrow hero-in" style={delay(40, 8)}>
            <span>{profile.title}</span>
            {based ? <span>{based}</span> : null}
          </p>
        </div>
        <div className="hero-copy">
          <h1 id="hero-title" className="hero-title font-display text-fg">
            <span className="hero-line">
              <span className="hero-line-in" style={delay(80)}>
                {profile.firstName}
              </span>
            </span>{" "}
            <span className="hero-line">
              <span className="hero-line-in" style={delay(170)}>
                {lastName}
              </span>
            </span>
          </h1>
          <p className="hero-lead hero-in font-display text-display-md text-fg" style={delay(420)}>
            <Tagline text={profile.heroTagline} />
          </p>
          <p className="hero-sub hero-in text-body-lg text-fg-2" style={delay(520)}>
            {profile.heroSubline}
          </p>
          <div className="hero-ctas hero-in" style={delay(600)}>
            <Magnetic className="hero-cta-primary">
              <a href="#projects" className="btn btn-primary btn-lg">
                View projects
                <ArrowDown className="btn-nudge" size={18} strokeWidth={1.75} aria-hidden />
              </a>
            </Magnetic>
            <a href={profile.resume} download className="btn btn-secondary btn-lg">
              Download résumé
              <Download size={18} strokeWidth={1.75} aria-hidden />
            </a>
          </div>
          <ul className="hero-proof hero-in" style={delay(680)}>
            {proof.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div
          className="hero-panel hero-in"
          style={{ ...delay(450, 24), "--dur": "700ms" } as CSSProperties}
        >
          <SubmissionsPanel rows={rows} />
        </div>
      </div>
      <a href="#about" className="hero-cue">
        <span className="hero-cue-letter" aria-hidden="true">
          A
        </span>{" "}
        <span>Scroll</span>
        <span className="sr-only"> to About</span>
        <ArrowDown className="btn-nudge" size={14} strokeWidth={1.75} aria-hidden />
      </a>
    </section>
  );
}
