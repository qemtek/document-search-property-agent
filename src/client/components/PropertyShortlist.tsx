import { useState } from 'react';
import type { AgentRecommendation, RetrievedListing } from '../../shared/types';

interface PropertyShortlistProps {
  listings: RetrievedListing[];
  recommendations: AgentRecommendation[];
  selectedListingId: string | null;
  onSelect: (listingId: string) => void;
}

export function PropertyShortlist({
  listings,
  recommendations,
  selectedListingId,
  onSelect,
}: PropertyShortlistProps) {
  const recommendationsByListing = new Map(
    recommendations.map((recommendation) => [recommendation.listingId, recommendation]),
  );

  return (
    <section className="shortlist-panel" aria-labelledby="shortlist-title">
      <div className="panel-heading compact-heading">
        <p className="eyebrow">Shortlist</p>
        <h2 id="shortlist-title">Matched homes</h2>
      </div>

      {listings.length === 0 ? (
        <p className="empty-state">No shortlist yet.</p>
      ) : (
        <div className="property-list">
          {listings.map((item) => {
            const recommendation = recommendationsByListing.get(item.listing.id);
            const imageUrl = item.listing.imageUrls[0];
            const isSelected = item.listing.id === selectedListingId;

            return (
              <button
                aria-label={`Select ${item.listing.title}`}
                aria-pressed={isSelected}
                className={`property-card${isSelected ? ' selected' : ''}`}
                key={item.listing.id}
                type="button"
                onClick={() => onSelect(item.listing.id)}
              >
                <div className="property-card-inner">
                  <PropertyImage
                    imageUrl={imageUrl}
                    location={item.listing.location || item.listing.address}
                    matchType={item.matchType}
                    price={formatPrice(item.listing.price, item.listing.currency)}
                    title={item.listing.title}
                  />
                  <div className="property-copy">
                    <div>
                      <p className="price">{formatPrice(item.listing.price, item.listing.currency)}</p>
                      <h3 id={`property-title-${item.listing.id}`}>{item.listing.title}</h3>
                      <p className="location">{item.listing.location || item.listing.address}</p>
                    </div>
                    <dl className="property-facts">
                      <div>
                        <dt>Beds</dt>
                        <dd>{formatCount(item.listing.bedrooms, 'bed')}</dd>
                      </div>
                      <div>
                        <dt>Baths</dt>
                        <dd>{formatCount(item.listing.bathrooms, 'bath')}</dd>
                      </div>
                      <div>
                        <dt>Type</dt>
                        <dd>{item.listing.propertyType || 'Home'}</dd>
                      </div>
                    </dl>
                    {recommendation ? <p className="match-reason">{recommendation.matchReason}</p> : null}
                    {item.relaxedConstraints.length > 0 ? (
                      <p className="relaxed-note">Relaxed: {item.relaxedConstraints.join(', ')}</p>
                    ) : null}
                    <span className="select-property" aria-hidden="true">
                      {isSelected ? 'Selected' : 'View evidence'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface PropertyImageProps {
  imageUrl: string | undefined;
  location: string;
  matchType: RetrievedListing['matchType'];
  price: string;
  title: string;
}

function PropertyImage({ imageUrl, location, matchType, price, title }: PropertyImageProps) {
  const [hasImageError, setHasImageError] = useState(false);
  const shouldShowImage = Boolean(imageUrl) && !hasImageError;

  return (
    <div className="image-wrap">
      {shouldShowImage ? (
        <img src={imageUrl} alt={title} loading="lazy" onError={() => setHasImageError(true)} />
      ) : (
        <div className="image-fallback" aria-hidden="true">
          <span>{price}</span>
          <strong>{title}</strong>
          <small>{location}</small>
        </div>
      )}
      {matchType === 'relaxed' ? <span className="relaxed-pill">Relaxed</span> : null}
    </div>
  );
}

function formatPrice(price: number | null, currency: string): string {
  if (price === null) return 'Price on application';
  return `${currency} ${price.toLocaleString('en-GB')}`;
}

function formatCount(value: number | null, noun: string): string {
  if (value === null) return `- ${noun}s`;
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}
