import Image from "next/image";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import { RichText } from "@/components/ui/RichText";
import { SkillIcon } from "@/components/ui/SkillIcon";
import { about } from "@/content/about";
import { profile } from "@/content/profile";

/**
 * About body (design.md 6.3), rendered inside the lettered `Section` shell. Left: the portrait
 * as a contestant badge. Right: eyebrow, statement, three paragraphs, four counted stats and the
 * facts list. Everything is server-rendered from the content modules; only `Reveal` and
 * `CountUp` are client islands. The statement is an h3 under the section's h2 ("About") and is
 * set one step below the h2 so the section title stays the dominant line.
 */
export function About() {
  const codeforces = about.facts.find((fact) => fact.label === "Codeforces")?.value;

  return (
    <div className="about-grid">
      <div className="about-portrait-col">
        <Reveal className="about-badge-wrap">
          <figure className="badge">
            <div className="badge-frame">
              <Image
                src={profile.photo}
                alt={`Portrait of ${profile.name}`}
                width={800}
                height={800}
                sizes="(min-width: 768px) 320px, 88px"
                className="badge-photo"
              />
            </div>
            <figcaption className="badge-caption">
              <span className="badge-name">{profile.name}</span>
              {codeforces ? (
                <span className="badge-sub font-mono text-mono-data">{`Codeforces ${codeforces}`}</span>
              ) : null}
            </figcaption>
          </figure>
        </Reveal>
      </div>

      <div className="about-copy-col">
        <Reveal delay={60}>
          <p className="about-eyebrow font-mono text-mono-label">{about.eyebrow}</p>
          <h3 className="about-heading font-display text-display-md text-fg">{about.heading}</h3>
        </Reveal>

        <div className="about-copy">
          {about.paragraphs.map((paragraph, index) => (
            <Reveal key={index} as="p" delay={120 + index * 60} className="about-paragraph">
              <RichText value={paragraph} />
            </Reveal>
          ))}
        </div>

        <ul role="list" className="about-stats">
          {about.stats.map((stat, index) => (
            <Reveal
              key={stat.label}
              as="li"
              delay={index * 60}
              className="about-stat"
              aria-label={`${stat.label}: ${stat.value}`}
            >
              <span className="about-stat-value font-mono text-fg">
                <CountUp value={stat.value} />
              </span>
              <span className="about-stat-label font-mono text-mono-label">{stat.label}</span>
            </Reveal>
          ))}
        </ul>

        <dl className="about-facts">
          {about.facts.map((fact, index) => (
            <Reveal key={fact.label} delay={index * 40} className="about-fact">
              <dt className="about-fact-label font-mono text-mono-label">
                <SkillIcon icon={fact.icon} size={16} className="about-fact-icon" />
                {fact.label}
              </dt>
              <dd className="about-fact-value">{fact.value}</dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </div>
  );
}
