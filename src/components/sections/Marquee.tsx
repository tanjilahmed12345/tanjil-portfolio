import { marqueeWords } from "@/content/marquee";

/**
 * Marquee band between Stack and Competitive programming (design.md 6.6, spec 8.4). Pure CSS: one
 * list is the accessible source, an identical `aria-hidden` + `inert` copy makes the -50% loop
 * seamless. Reduced motion hides the copy and wraps the words statically.
 */
export function Marquee() {
  return (
    <div className="marquee">
      <div className="marquee-viewport">
        <div className="marquee-track">
          <ul role="list" className="marquee-list" aria-label="What I build for">
            {marqueeWords.map((word) => (
              <li key={word} className="marquee-item">
                {word}
              </li>
            ))}
          </ul>
          <ul role="list" className="marquee-list marquee-dup" aria-hidden="true" inert>
            {marqueeWords.map((word) => (
              <li key={word} className="marquee-item">
                {word}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
