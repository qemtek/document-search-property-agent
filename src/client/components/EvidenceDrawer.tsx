import type { RetrievedListing } from '../../shared/types';

interface EvidenceDrawerProps {
  listing: RetrievedListing | null;
}

export function EvidenceDrawer({ listing }: EvidenceDrawerProps) {
  return (
    <section className="evidence-panel" aria-labelledby="evidence-title">
      <div className="panel-heading compact-heading">
        <p className="eyebrow">Evidence</p>
        <h2 id="evidence-title">Listing snippets</h2>
      </div>

      {!listing ? (
        <p className="empty-state">No evidence selected.</p>
      ) : (
        <div className="citation-stack">
          {listing.citations.map((citation) => (
            <article className="citation-card" key={citation.snippetId}>
              <blockquote>{citation.text}</blockquote>
              <div className="citation-meta">
                <span>{citation.sourceTitle}</span>
                <span>{citation.sourceField}</span>
                <span>{citation.chunkType}</span>
                <a href={citation.sourceUrl} target="_blank" rel="noreferrer">
                  Source
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
