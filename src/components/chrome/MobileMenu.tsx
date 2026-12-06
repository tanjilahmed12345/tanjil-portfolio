"use client";

import { Download, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SECTIONS } from "@/content/sections";
import { profile } from "@/content/profile";
import { lockActiveSection } from "@/lib/active-section";
import { useActiveSection } from "./SectionIndex";

/**
 * Disclosure menu for the section index below md. Non-modal: no focus trap, Esc closes and
 * returns focus to the button (spec 8.6). Closes on selection, on a tap outside the rows and
 * when the viewport grows past the breakpoint.
 */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const active = useActiveSection();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // the menu owns this Esc (the Stack selection must not also clear)
      setOpen(false);
      button.current?.focus();
    };
    const mql = window.matchMedia("(min-width: 48rem)");
    const onWide = () => mql.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    mql.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      mql.removeEventListener("change", onWide);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-btn menu-btn"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="section-sheet"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? (
          <X size={20} strokeWidth={1.75} aria-hidden />
        ) : (
          <Menu size={20} strokeWidth={1.75} aria-hidden />
        )}
      </button>
      <div
        id="section-sheet"
        className="sheet"
        hidden={!open}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <nav aria-label="Sections" className="sheet-nav">
          <ul>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  aria-current={active === s.id ? "location" : undefined}
                  data-primary={s.id === "contact" ? "" : undefined}
                  className="sheet-row"
                  onClick={() => {
                    lockActiveSection(s.id);
                    setOpen(false);
                  }}
                >
                  <span aria-hidden="true" className="sheet-chip">
                    {s.letter}
                  </span>
                  <span>{s.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a
          href={profile.resume}
          download
          className="btn btn-secondary sheet-resume"
          onClick={() => setOpen(false)}
        >
          <Download size={18} strokeWidth={1.75} aria-hidden />
          Résumé
        </a>
      </div>
    </>
  );
}
