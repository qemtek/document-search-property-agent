import type { Listing } from '../../shared/types';
import { asString, buildSearchDocument, parseInteger, parseNumber, splitImages, stableRowId, stripHtml, type RawRow } from './provider';

export function mapZooplaRow(row: RawRow): Listing {
  const sourceUrl = asString(row.url);
  const id = asString(row.uniq_id) || asString(row.listing_id) || stableRowId(row, sourceUrl);
  const title = asString(row.name);
  const description = asString(row.description);
  const completeDescription = asString(row.complete_description);
  const featuresText = stripHtml(row.features);

  const listing: Listing = {
    id,
    source: 'zoopla',
    sourceUrl,
    title,
    address: asString(row.complete_address),
    location: asString(row.location),
    region: asString(row.region_name),
    postalArea: asString(row.postal_area),
    price: parseNumber(row.price),
    minPrice: parseNumber(row.min_price),
    maxPrice: parseNumber(row.max_price),
    currency: asString(row.currency) || 'GBP',
    bedrooms: parseInteger(row.num_beds),
    bathrooms: parseInteger(row.num_baths),
    sizeSqFeet: parseInteger(row.size_sq_feet),
    propertyType: asString(row.property_type),
    tenure: asString(row.tenure),
    agent: asString(row.agent),
    status: asString(row.listing_status),
    condition: asString(row.listing_condition),
    description,
    completeDescription,
    featuresText,
    imageUrls: splitImages(row.images),
    latitude: parseNumber(row.latitude),
    longitude: parseNumber(row.longitude),
    scrapedAt: asString(row.scraped_at),
    searchDocument: '',
    raw: row,
  };

  listing.searchDocument = buildSearchDocument([
    title,
    listing.address,
    listing.location,
    listing.region,
    listing.postalArea,
    listing.price,
    listing.bedrooms ? `${listing.bedrooms} bedrooms` : '',
    listing.bathrooms ? `${listing.bathrooms} bathrooms` : '',
    listing.propertyType,
    listing.tenure,
    listing.agent,
    description,
    completeDescription,
    featuresText,
  ]);

  return listing;
}
