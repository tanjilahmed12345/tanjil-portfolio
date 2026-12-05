"use client";

import Image from "next/image";
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Verdict } from "@/components/ui/Verdict";
import type { Project } from "@/content/types";
import { stepSlug } from "@/lib/dialog-hash";
import { displayHost, indexLabel } from "@/lib/project-view";

export type ProjectDialogData = Pick<
  Project,
  | "slug"
  | "name"
  | "projectType"
  | "category"
  | "description"
  | "highlights"
  | "tech"
  | "image"
  | "deployedLink"
  | "sourceCodeLink"
>;

interface ProjectDialogProps {
  projects: readonly ProjectDialogData[];
  /** The open project, or null while closed. */
  slug: string | null;
  onClose: () => void;
  onStep: (direction: 1 | -1) => void;
}

const DIALOG_SIZES =
  "(min-width: 80rem) 40rem, (min-width: 64rem) 55vw, (min-width: 48rem) 44rem, 100vw";

/**
 * Screenshot frame. Keyed by slug, so the failure and "scrolled" state reset when browsing. The
 * viewport is a real scroll container (native scrolling, keyboard scrollable); its height is the
 * image's natural height capped by CSS, so a short capture simply fits. Failure to load shows the
 * project name in the frame instead of a broken image.
 */
function Media({ project, stepped }: { project: ProjectDialogData; stepped: boolean }) {
  const { name, image } = project;
  const viewport = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const measure = useCallback(() => {
    const el = viewport.current;
    if (el) setOverflowing(el.scrollHeight - el.clientHeight > 8);
  }, []);

  // The viewport's height depends on the window (svh caps, orientation, the sheet layout), and the
  // image's own size changes with it, so re-measure when either resizes, not just on image load.
  useEffect(() => {
    const el = viewport.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure, failed]);

  return (
    <div className="pd-frame" data-stepped={stepped ? "" : undefined}>
      <div className="pd-bar" aria-hidden="true">
        <span className="project-bar-dot" />
        <span className="font-mono text-mono-data">{displayHost(project.deployedLink)}</span>
      </div>
      <div
        ref={viewport}
        className="pd-viewport"
        role="region"
        tabIndex={0}
        aria-label={`${name} screenshot, scrollable`}
        onScroll={() => setScrolled(true)}
      >
        {failed ? (
          <div className="pd-fallback font-display" data-testid="screenshot-fallback">
            {name}
          </div>
        ) : (
          <Image
            className="pd-img"
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes={DIALOG_SIZES}
            quality={70}
            loading="eager"
            onLoad={measure}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      {overflowing && !scrolled && !failed ? (
        <span className="pd-hint font-mono text-mono-chip" aria-hidden="true">
          Scroll ↓
        </span>
      ) : null}
    </div>
  );
}

function ProjectBody({
  project,
  index,
  total,
  direction,
  titleRef,
}: {
  project: ProjectDialogData;
  index: number;
  total: number;
  direction: "next" | "prev" | null;
  titleRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const { name, projectType, category, description, highlights, tech } = project;
  return (
    <div className="pd-body">
      <div className="pd-shot-col">
        <Media key={project.slug} project={project} stepped={direction !== null} />
      </div>
      <div className="pd-content" data-dir={direction ?? undefined} key={project.slug}>
        <p className="pd-type font-mono text-mono-label">{projectType}</p>
        <h3
          id="pd-title"
          ref={titleRef}
          tabIndex={-1}
          className="pd-name font-display text-display-md"
        >
          {name}
        </h3>
        <p className="pd-cat font-mono text-mono-chip">
          <span>{category}</span>
        </p>
        <p id="pd-desc" className="pd-desc text-body">
          {description}
        </p>
        <h4 className="pd-sub font-mono text-mono-label">Highlights</h4>
        <ol className="pd-highlights">
          {highlights.map((highlight) => (
            <li key={highlight}>{highlight}</li>
          ))}
        </ol>
        <h4 className="pd-sub font-mono text-mono-label">Stack</h4>
        <ul role="list" className="project-tags">
          {tech.map((item) => (
            <li key={item} className="tag font-mono">
              {item}
            </li>
          ))}
        </ul>
        {project.sourceCodeLink ? null : (
          <p className="pd-private font-mono text-mono-data">Source code is not public.</p>
        )}
        <div className="pd-links">
          <div className="pd-live">
            <a
              className="btn btn-primary pd-link"
              href={project.deployedLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Visit live site for ${name} (opens in a new tab)`}
            >
              Visit live site
              <ArrowUpRight aria-hidden="true" focusable="false" size={16} />
            </a>
            <Verdict kind="live" className="pd-verdict" />
          </div>
          {project.sourceCodeLink ? (
            <a
              className="btn btn-secondary pd-link"
              href={project.sourceCodeLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Source code for ${name} (opens in a new tab)`}
            >
              <span className="pd-src-long">View source</span>
              <span className="pd-src-short" aria-hidden="true">
                Source
              </span>
              <ArrowUpRight aria-hidden="true" focusable="false" size={16} />
            </a>
          ) : null}
        </div>
      </div>
      <span className="sr-only" role="status">
        {direction ? `${name}, project ${index + 1} of ${total}` : ""}
      </span>
    </div>
  );
}

/**
 * Project detail dialog (design.md 6.13, spec 8.3). Lazy chunk; mounted by `ProjectDialogLoader`.
 * `Dialog` owns the native modal behaviour; this component owns content, prev/next (wrapping over
 * all projects in data order, also bound to `[` and `]`) and focus on the title at open.
 */
export function ProjectDialog({ projects, slug, onClose, onStep }: ProjectDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The direction applies only to the project a prev/next step landed on, so a fresh open does not animate.
  const [nav, setNav] = useState<{ to: string; dir: "next" | "prev" } | null>(null);
  const index = slug ? projects.findIndex((p) => p.slug === slug) : -1;
  const project = index >= 0 ? projects[index] : undefined;
  const direction = nav && nav.to === slug ? nav.dir : null;

  const step = (dir: 1 | -1) => {
    if (slug) {
      const to = stepSlug(
        projects.map((p) => p.slug),
        slug,
        dir,
      );
      setNav({ to, dir: dir === 1 ? "next" : "prev" });
    }
    onStep(dir);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "[") step(-1);
    else if (event.key === "]") step(1);
  };

  // Prev/next swap the content, which can drop focus to <body> (the old title or a removed control
  // was focused). Bring it back to the title so keys and screen reader context keep working.
  useEffect(() => {
    const title = titleRef.current;
    if (!title) return;
    const dialog = title.closest("dialog");
    if (dialog?.open && !dialog.contains(document.activeElement))
      title.focus({ preventScroll: true });
  }, [slug]);

  return (
    <Dialog
      open={project !== undefined}
      onRequestClose={onClose}
      labelledBy="pd-title"
      describedBy="pd-desc"
      className="project-dialog"
      initialFocusRef={titleRef}
      onKeyDown={onKeyDown}
    >
      {project ? (
        <div className="pd-panel">
          <header className="pd-head">
            <p className="pd-head-label font-mono text-mono-label">
              {indexLabel(index)} · {project.category}
            </p>
            <div className="pd-nav">
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous project"
                title="Previous project ( [ )"
                onClick={() => step(-1)}
              >
                <ChevronLeft aria-hidden="true" focusable="false" size={20} />
              </button>
              <span className="pd-count font-mono text-mono-data" aria-hidden="true">
                {index + 1} / {projects.length}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Next project"
                title="Next project ( ] )"
                onClick={() => step(1)}
              >
                <ChevronRight aria-hidden="true" focusable="false" size={20} />
              </button>
            </div>
            <button
              type="button"
              className="icon-btn pd-close"
              aria-label="Close project details"
              onClick={onClose}
            >
              <X aria-hidden="true" focusable="false" size={20} />
            </button>
          </header>
          <ProjectBody
            project={project}
            index={index}
            total={projects.length}
            direction={direction}
            titleRef={titleRef}
          />
        </div>
      ) : null}
    </Dialog>
  );
}
