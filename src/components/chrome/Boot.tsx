import { Check } from "lucide-react";
import { profile } from "@/content/profile";
import { BootController } from "./BootController";

/**
 * Intro boot overlay (spec 8.7, design.md 6.0). Server markup, hidden by default: the inline head
 * script sets <html data-boot="1"> only when the boot should run, and the whole timeline is CSS
 * (globals.css). The inline display:none keeps it out of sight even if the stylesheet never loads;
 * the data-boot rule overrides it with !important. The decorative content is aria-hidden; the Skip button is not, so assistive
 * technology users always have a way out while the page behind is inert.
 */
export function Boot() {
  return (
    <div id="boot" className="boot" style={{ display: "none" }}>
      <div aria-hidden="true" className="boot-body">
        <p className="boot-mark">{profile.initials}</p>
        <div className="boot-line" />
        <div className="boot-status">
          <p className="boot-run">
            Running on test <span className="boot-count" />
          </p>
          <p className="boot-ok">
            <span className="boot-chip">
              <Check size={12} strokeWidth={2.5} aria-hidden />
              Accepted
            </span>
          </p>
        </div>
        <p className="boot-who">
          {profile.name} · {profile.title}
        </p>
      </div>
      <button type="button" className="boot-skip" data-boot-skip>
        Skip intro
        <kbd className="kbd" aria-hidden="true">
          Esc
        </kbd>
      </button>
      <BootController />
    </div>
  );
}
