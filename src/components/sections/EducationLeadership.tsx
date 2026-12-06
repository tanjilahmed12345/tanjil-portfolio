import { Reveal } from "@/components/ui/Reveal";
import { SkillIcon } from "@/components/ui/SkillIcon";
import { activities } from "@/content/activities";
import { education } from "@/content/education";

/** `year` is free text; the part before " · " is the date line, the rest is the highlight. */
function splitYear(year: string): { dates: string; note: string } {
  const at = year.indexOf(" · ");
  return at === -1
    ? { dates: year, note: "" }
    : { dates: year.slice(0, at), note: year.slice(at + 3) };
}

/**
 * Section G (design.md 6.9): an education timeline beside the leadership cards. Server component;
 * only `Reveal` is client.
 */
export function EducationLeadership() {
  return (
    <div className="eg">
      <div className="eg-col">
        <h3 className="cp-label text-mono-label">Education</h3>
        <div className="edu-timeline">
          <span aria-hidden="true" className="edu-line" />
          <ol role="list" className="edu-list">
            {education.map((item, index) => {
              const { dates, note } = splitYear(item.year);
              return (
                <Reveal key={item.institute} as="li" delay={index * 60} className="edu-item">
                  <span
                    aria-hidden="true"
                    className="edu-node"
                    data-current={index === 0 ? "" : undefined}
                  />
                  <p className="edu-dates font-mono text-mono-data">{dates}</p>
                  <h4 className="edu-institute font-display">{item.institute}</h4>
                  <p className="edu-degree">{item.degree}</p>
                  {note ? <p className="edu-note text-body-sm">{note}</p> : null}
                  <p className="edu-location font-mono text-mono-data">{item.location}</p>
                </Reveal>
              );
            })}
          </ol>
        </div>
      </div>
      <div className="eg-col lead-wrap">
        <h3 className="cp-label text-mono-label">Leadership</h3>
        <ul role="list" className="lead-grid">
          {activities.map((item, index) => (
            <Reveal key={item.role} as="li" delay={120 + index * 60} className="lead-item">
              <article className="lead-card">
                <span className="lead-icon" aria-hidden="true">
                  <SkillIcon icon={item.icon} size={20} />
                </span>
                <h4 className="lead-role font-display">{item.role}</h4>
                <p className="lead-org text-body-sm">{item.organization}</p>
                <p className="lead-duration font-mono text-mono-label">{item.duration}</p>
                <p className="lead-desc text-body-sm">{item.description}</p>
              </article>
            </Reveal>
          ))}
        </ul>
      </div>
    </div>
  );
}
