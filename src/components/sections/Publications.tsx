import { Fragment } from "react";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { profile } from "@/content/profile";
import { publications } from "@/content/publications";

/** Author list with the portfolio owner's name marked; the text is exactly the data string. */
function Authors({ authors }: { authors: string }) {
  const parts = authors.split(profile.name);
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? <strong className="pub-me">{profile.name}</strong> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/**
 * Section F (design.md 6.8): each paper is one external link row that reads like a citation.
 * Server component; only `Reveal` is client.
 */
export function Publications() {
  return (
    <ol role="list" className="pub-list">
      {publications.map((pub, index) => (
        <Reveal key={pub.link} as="li" delay={index * 90} className="pub-item">
          <a className="pub-row" href={pub.link} target="_blank" rel="noopener noreferrer">
            <span className="pub-index font-mono text-mono-data" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="pub-body">
              <h3 className="pub-title font-display text-heading">
                <span className="pub-title-text">{pub.title}</span>
                <span className="sr-only"> (IEEE Xplore, opens in a new tab)</span>
              </h3>
              <p className="pub-authors text-body-sm">
                <Authors authors={pub.authors} />
              </p>
              <p className="pub-venue font-mono text-mono-data">{pub.venue}</p>
            </div>
            <span className="pub-link font-mono text-mono-data" aria-hidden="true">
              IEEE Xplore
              <ArrowUpRight focusable="false" className="pub-arrow" />
            </span>
          </a>
        </Reveal>
      ))}
    </ol>
  );
}
