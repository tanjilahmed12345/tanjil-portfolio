import { ArrowUp, ArrowUpRight, Download } from "lucide-react";
import { profile } from "@/content/profile";
import { SECTIONS } from "@/content/sections";
import { SHORT_NAMES } from "@/lib/section-names";
import { Reveal } from "@/components/ui/Reveal";

// Evaluated at build time; the page is statically rendered, so no hydration mismatch.
const YEAR = new Date().getFullYear();

const NEW_TAB = <span className="sr-only"> (opens in a new tab)</span>;

/** Footer (design.md 6.11): brand, section links, elsewhere links, back to top, wordmark. */
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-grid">
          <div className="footer-brand">
            <a
              href="#top"
              className="monogram"
              aria-label={`${profile.initials}: ${profile.name}, back to top`}
            >
              {profile.initials}
            </a>
            <div>
              <p className="footer-name">{profile.name}</p>
              <p className="footer-subtitle">{profile.footerSubtitle}</p>
            </div>
          </div>

          <nav aria-label="Footer sections" className="footer-sections">
            <p className="footer-head">Sections</p>
            <ul>
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="footer-link">
                    <span aria-hidden="true" className="footer-letter">
                      {s.letter}
                    </span>
                    {SHORT_NAMES[s.id] ?? s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="footer-elsewhere">
            <p className="footer-head">Elsewhere</p>
            <ul>
              <li>
                <a
                  href={profile.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  GitHub
                  <ArrowUpRight className="footer-arrow" size={14} strokeWidth={1.75} aria-hidden />
                  {NEW_TAB}
                </a>
              </li>
              <li>
                <a
                  href={profile.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  LinkedIn
                  <ArrowUpRight className="footer-arrow" size={14} strokeWidth={1.75} aria-hidden />
                  {NEW_TAB}
                </a>
              </li>
              <li>
                <a href={`mailto:${profile.email}`} className="footer-link">
                  Email
                </a>
              </li>
              <li>
                <a href={profile.resume} download className="footer-link">
                  Résumé
                  <Download
                    className="footer-arrow footer-arrow-down"
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden
                  />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-base">
          <p className="footer-copy">
            © {YEAR} {profile.name}
          </p>
          <a href="#top" className="btn btn-secondary btn-sm">
            Back to top
            <ArrowUp size={16} strokeWidth={1.75} aria-hidden />
          </a>
        </div>
      </div>

      <div className="footer-wordmark" aria-hidden="true">
        <Reveal
          variant="wordmark"
          threshold={0.3}
          rootMargin="0px"
          className="footer-wordmark-text"
        >
          Accepted<span className="footer-wordmark-dot">.</span>
        </Reveal>
      </div>
    </footer>
  );
}
