import type { Listing } from '../../shared/types';
import { asString, buildSearchDocument, parseInteger, parseNumber, splitImages, stableRowId, type RawRow } from './provider';

export function mapTruliaRow(row: RawRow): Listing {
  const sourceUrl = asString(row.url);
  const id = asString(row._id) || stableRowId(row, sourceUrl);
  const title = asString(row.title);
  const description = asString(row.description);
  const featuresText = asString(row.features);
  const breadcrumbs = asString(row.breadcrumbs);

  const listing: Listing = {
    id,
    source: 'trulia',
    sourceUrl,
    title,
    address: asString(row.street_address),
    location: asString(row.city),
    region: asString(row.state_code),
    postalArea: asString(row.zip_code),
    price: parseNumber(row.price),
    minPrice: parseNumber(row.price),
    maxPrice: parseNumber(row.price),
    currency: asString(row.currency_code) || 'USD',
    bedrooms: parseInteger(row.bedrooms),
    bathrooms: parseInteger(row.bathrooms),
    sizeSqFeet: parseInteger(row.floorSpace),
    propertyType: '',
    tenure: '',
    agent: '',
    status: asString(row.status),
    condition: '',
    description,
    completeDescription: breadcrumbs,
    featuresText,
    imageUrls: splitImages(row.images),
    latitude: parseNumber(row.latitude),
    longitude: parseNumber(row.longitude),
    scrapedAt: asString(row.crawled_at),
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
    description,
    breadcrumbs,
    featuresText,
  ]);

  return listing;
}
