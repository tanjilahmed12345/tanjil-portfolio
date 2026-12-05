import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { ProjectDialogLoader } from "@/components/interactive/ProjectDialogLoader";
import { ProjectFilter, type FilterKey } from "@/components/interactive/ProjectFilter";
import { Reveal } from "@/components/ui/Reveal";
import { projects } from "@/content/projects";
import type { Project } from "@/content/types";
import {
  displayHost,
  imageRatio,
  indexLabel,
  isTall,
  splitType,
  wideSlugs,
} from "@/lib/project-view";

const FILTER_KEYS: readonly FilterKey[] = ["all", "personal", "client"];

// Card images render at roughly a third of the viewport from xl (two columns beside the rail),
// about half from lg, and full width below. Spec 8.3 gives 33vw / 50vw / 100vw; the middle
// breakpoints here follow the actual column widths in the grid so the browser picks a fitting file.
const CARD_SIZES = "(min-width: 80rem) 36vw, (min-width: 64rem) 48vw, 100vw";

function ProjectCard({
  project,
  index,
  wideIn,
}: {
  project: Project;
  index: number;
  wideIn: readonly string[];
}) {
  const { slug, name, category, description, highlights, tech, image, deployedLink } = project;
  const [typeHead, typeRest] = splitType(project.projectType);
  const tall = isTall(image);
  const ids = {
    name: `project-${slug}-name`,
  };
  return (
    <li
      className="project-item"
      data-category={category}
      data-wide={wideIn.length > 0 ? wideIn.join(" ") : undefined}
    >
      {/* Fragment target: keeps `#project-<slug>` meaningful without JS and when showModal is missing. */}
      <span id={`project-${slug}`} className="project-anchor" aria-hidden="true" />
      <Reveal className="project-reveal" delay={(index % 2) * 60}>
        <article
          id={`project-${slug}-card`}
          className="project-card"
          data-project-slug={slug}
          data-category={category}
          data-uses={project.stack.join(" ")}
          aria-labelledby={ids.name}
        >
          <div className="project-frame">
            <div className="project-bar" aria-hidden="true">
              <span className="project-bar-dot" />
              <span className="project-bar-host font-mono text-mono-data">
                {displayHost(deployedLink)}
              </span>
              <ArrowUpRight className="project-bar-arrow" focusable="false" />
            </div>
            <div
              className="project-shot"
              data-tall={tall ? "" : undefined}
              data-initial={name.charAt(0)}
              style={{ "--img-ratio": imageRatio(image).toFixed(4) } as React.CSSProperties}
            >
              <Image
                className="project-img"
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                sizes={CARD_SIZES}
                quality={70}
                loading="lazy"
              />
            </div>
          </div>
          <div className="project-body">
            <div className="project-meta font-mono text-mono-label">
              <span className="project-index">{indexLabel(index)}</span>
              <span className="project-cat">{category}</span>
              <span className="project-type">
                {typeHead}
                {typeRest ? <span className="js-hide">{typeRest}</span> : null}
              </span>
            </div>
            <h3 id={ids.name} className="project-title font-display text-heading">
              <span className="project-title-text">{name}</span>
            </h3>
            <p className="project-desc">{description}</p>
            <ul role="list" className="project-highlights js-hide">
              {highlights.map((highlight) => (
                <li key={highlight}>{highlight}</li>
              ))}
            </ul>
            <ul role="list" className="project-tags" aria-label={`${name} technologies`}>
              {tech.map((item) => (
                <li key={item} className="tag font-mono">
                  {item}
                </li>
              ))}
            </ul>
            <div className="project-actions">
              <a
                className="btn btn-secondary btn-sm project-link"
                href={deployedLink}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Live site for ${name} (opens in a new tab)`}
              >
                Live site
                <ArrowUpRight aria-hidden="true" focusable="false" className="project-link-icon" />
              </a>
              {project.sourceCodeLink ? (
                <a
                  className="btn btn-secondary btn-sm project-link"
                  href={project.sourceCodeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Source code for ${name} (opens in a new tab)`}
                >
                  Source
                  <ArrowUpRight
                    aria-hidden="true"
                    focusable="false"
                    className="project-link-icon"
                  />
                </a>
              ) : null}
              <a
                className="project-details"
                href={`#project-${slug}`}
                aria-label={`Details for ${name}`}
              >
                Details
                <ArrowRight aria-hidden="true" focusable="false" className="project-details-icon" />
              </a>
            </div>
          </div>
        </article>
      </Reveal>
    </li>
  );
}

/**
 * Projects body (design.md 6.5, spec 8.3). Server component: every card, with all of its text,
 * links and screenshot, is in the HTML. Islands: `ProjectFilter` (hidden without JS) wraps the
 * grid; `ProjectDialogLoader` is a tiny always-loaded host that lazy-loads the dialog chunk.
 */
export function Projects() {
  const wide = wideSlugs(projects, FILTER_KEYS);
  const counts: Record<FilterKey, number> = {
    all: projects.length,
    personal: projects.filter((p) => p.category === "personal").length,
    client: projects.filter((p) => p.category === "client").length,
  };
  const dialogData = projects.map((p) => ({
    slug: p.slug,
    name: p.name,
    projectType: p.projectType,
    category: p.category,
    description: p.description,
    highlights: p.highlights,
    tech: p.tech,
    image: p.image,
    deployedLink: p.deployedLink,
    sourceCodeLink: p.sourceCodeLink,
  }));
  return (
    <>
      <ProjectFilter counts={counts}>
        <ul role="list" className="project-grid">
          {projects.map((project, index) => (
            <ProjectCard
              key={project.slug}
              project={project}
              index={index}
              wideIn={FILTER_KEYS.filter((key) => wide[key] === project.slug)}
            />
          ))}
        </ul>
      </ProjectFilter>
      <ProjectDialogLoader projects={dialogData} />
    </>
  );
}
