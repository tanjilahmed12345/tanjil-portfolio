import { Download } from "lucide-react";
import { profile } from "@/content/profile";
import { MobileMenu } from "./MobileMenu";
import { PaletteTrigger } from "./PaletteTrigger";
import { ScrollProgress } from "./ScrollProgress";
import { ActiveSectionLabel, SectionIndex } from "./SectionIndex";
import { ThemeToggle } from "./ThemeToggle";

/**
 * Fixed, solid, full-bleed chrome (design.md 6.1). Server shell: the monogram and résumé link are
 * plain markup; the index, palette trigger, toggle, menu and progress bar are the client islands.
 */
export function Header() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <a
          href="#top"
          className="monogram"
          aria-label={`${profile.initials}: ${profile.name}, back to top`}
        >
          {profile.initials}
        </a>
        <SectionIndex />
        <ActiveSectionLabel />
        <div className="header-actions">
          <PaletteTrigger />
          <ThemeToggle />
          <a href={profile.resume} download className="btn btn-secondary btn-sm resume-link">
            <Download size={16} strokeWidth={1.75} aria-hidden />
            Résumé
          </a>
          <MobileMenu />
        </div>
      </div>
      <ScrollProgress />
    </header>
  );
}
