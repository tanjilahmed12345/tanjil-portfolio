import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { experience } from "@/content/experience";
import { projects } from "@/content/projects";
import { formatDuration } from "@/lib/duration";

/** Projects whose name appears (case-insensitive) in any of a role's bullets, in data order. */
function relatedProjects(details: readonly string[]) {
  const text = details.join(" ").toLowerCase();
  return projects.filter((project) => text.includes(project.name.toLowerCase()));
}

/**
 * Experience body (design.md 6.4): a vertical timeline, newest role first. Duration and the
 * computed length sit in a left meta column from md; below md the rail moves to the left edge and
 * the meta sits above the role. The rail's accent fill is scroll-linked in CSS (no JS) and rests
 * fully drawn without support or under reduced motion. Server component; only `Reveal` is client.
 * Bullet numbers are CSS counters, so the list text stays exactly the data.
 */
export function Experience() {
  return (
    <div className="exp-timeline">
      <span aria-hidden="true" className="exp-line" />
      <span aria-hidden="true" className="exp-line-fill" />
      <ul role="list" className="exp-roles">
        {experience.map((item, index) => {
          const length = formatDuration(item.duration);
          const related = relatedProjects(item.details);
          return (
            <li key={item.id} className="exp-role" data-current={index === 0 ? "" : undefined}>
              <Reveal className="exp-meta font-mono">
                <p className="exp-duration text-mono-data">{item.duration}</p>
                {length ? <p className="exp-length text-mono-data">{length}</p> : null}
              </Reveal>
              <span aria-hidden="true" className="exp-node" />
              <div className="exp-body">
                <Reveal>
                  <h3 className="exp-title font-display text-heading text-fg">{item.role}</h3>
                  <p className="exp-org">{item.organization}</p>
                </Reveal>
                <ul role="list" className="exp-details">
                  {item.details.map((detail, i) => (
                    <Reveal key={detail} as="li" delay={Math.min(i, 4) * 60} className="exp-item">
                      {detail}
                    </Reveal>
                  ))}
                </ul>
                {related.length > 0 ? (
                  <Reveal className="exp-related">
                    <p className="exp-related-label font-mono text-mono-label">Related projects</p>
                    <ul role="list" className="exp-chips">
                      {related.map((project) => (
                        <li key={project.slug}>
                          <a
                            href={`#project-${project.slug}`}
                            className="exp-chip font-mono text-mono-data"
                          >
                            {project.name}
                            <ArrowUpRight
                              aria-hidden="true"
                              focusable="false"
                              className="exp-chip-arrow"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </Reveal>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
