import type { Citation, Listing, RetrievedListing } from '../../shared/types';
import { buildListingSnippets } from '../documents/buildDocument';
import { cosineSimilarity, type EmbeddingProvider } from './embedding';
import { extractConstraints, type SearchConstraints } from './constraints';

interface RetrieveInput {
  query: string;
  listings: Listing[];
  embeddingProvider: EmbeddingProvider;
  limit: number;
}

type ListingEmbeddingLookup = (listing: Listing) => Promise<number[]>;

export async function retrieveListings(input: RetrieveInput): Promise<RetrievedListing[]> {
  const constraints = extractConstraints(input.query);
  const queryEmbedding = await input.embeddingProvider.embed(input.query);
  const listingEmbeddingCache = new Map<string, Promise<number[]>>();
  const embedListing: ListingEmbeddingLookup = (listing) => {
    const text = searchableText(listing);
    const key = `${listing.id}\u0000${text}`;
    const cached = listingEmbeddingCache.get(key);
    if (cached) return cached;

    const embedding = input.embeddingProvider.embed(text);
    listingEmbeddingCache.set(key, embedding);
    return embedding;
  };
  const usefulExactCount = Math.min(3, input.limit);
  const exact = await rankListings(
    input.listings,
    constraints,
    new Set(),
    input.query,
    queryEmbedding,
    embedListing,
  );

  if (exact.length >= usefulExactCount || input.limit <= 0) return exact.slice(0, input.limit);

  const relaxed = await buildRelaxedAlternatives(input, constraints, queryEmbedding, embedListing);
  return uniqueByListingId([...exact, ...relaxed]).slice(0, input.limit);
}

async function buildRelaxedAlternatives(
  input: RetrieveInput,
  constraints: SearchConstraints,
  queryEmbedding: number[],
  embedListing?: ListingEmbeddingLookup,
): Promise<RetrievedListing[]> {
  const relaxOrder: Array<keyof SearchConstraints> = [
    'propertyType',
    'location',
    'minBathrooms',
    'minBedrooms',
    'maxPrice',
    'minPrice',
  ];
  const results: RetrievedListing[] = [];
  const activeConstraints = relaxOrder.filter((key) => constraints[key] !== null);

  for (const relaxedKeys of relaxationCombinations(activeConstraints)) {
    const relaxedKeySet = new Set(relaxedKeys);

    const relaxedConstraints = { ...constraints };
    for (const key of relaxedKeySet) {
      relaxedConstraints[key] = null;
    }
    const ranked = await rankListings(
      input.listings,
      relaxedConstraints,
      relaxedKeySet,
      input.query,
      queryEmbedding,
      embedListing ?? ((listing) => input.embeddingProvider.embed(searchableText(listing))),
    );
    results.push(...ranked);
    if (uniqueByListingId(results).length >= input.limit) break;
  }

  return results;
}

async function rankListings(
  listings: Listing[],
  constraints: SearchConstraints,
  relaxedConstraints: Set<keyof SearchConstraints>,
  query: string,
  queryEmbedding: number[],
  embedListing: ListingEmbeddingLookup,
): Promise<RetrievedListing[]> {
  const filtered = listings.filter((listing) => passesConstraints(listing, constraints, relaxedConstraints));
  const ranked = await Promise.all(
    filtered.map(async (listing) => {
      const embedding = await embedListing(listing);
      const semanticScore = cosineSimilarity(queryEmbedding, embedding);
      const score = semanticScore + structuredBoost(query, listing, constraints);

      return {
        listing,
        score,
        matchType: relaxedConstraints.size > 0 ? 'relaxed' : 'exact',
        relaxedConstraints: [...relaxedConstraints].map(labelFor),
        citations: bestCitations(listing, query),
      } satisfies RetrievedListing;
    }),
  );

  return ranked.sort((a, b) => b.score - a.score);
}

function passesConstraints(
  listing: Listing,
  constraints: SearchConstraints,
  relaxedConstraints = new Set<keyof SearchConstraints>(),
): boolean {
  if (
    constraints.maxPrice !== null &&
    !relaxedConstraints.has('maxPrice') &&
    (listing.price === null || listing.price > constraints.maxPrice)
  ) {
    return false;
  }
  if (
    constraints.minPrice !== null &&
    !relaxedConstraints.has('minPrice') &&
    (listing.price === null || listing.price < constraints.minPrice)
  ) {
    return false;
  }
  if (
    constraints.minBedrooms !== null &&
    !relaxedConstraints.has('minBedrooms') &&
    (listing.bedrooms === null || listing.bedrooms < constraints.minBedrooms)
  ) {
    return false;
  }
  if (
    constraints.minBathrooms !== null &&
    !relaxedConstraints.has('minBathrooms') &&
    (listing.bathrooms === null || listing.bathrooms < constraints.minBathrooms)
  ) {
    return false;
  }
  if (constraints.propertyType && !matchesPropertyType(listing.propertyType, constraints.propertyType)) {
    return false;
  }
  if (constraints.location && !listingLocationText(listing).includes(constraints.location)) return false;

  return true;
}

function matchesPropertyType(listingType: string, constraint: string): boolean {
  const normalizedType = listingType.toLowerCase();
  if (constraint === 'flat') {
    return normalizedType.includes('flat') || normalizedType.includes('apartment');
  }
  return normalizedType.includes(constraint);
}

function structuredBoost(query: string, listing: Listing, constraints: SearchConstraints): number {
  const lowerQuery = query.toLowerCase();
  const listingText = searchableText(listing).toLowerCase();
  let boost = 0;

  for (const phrase of ['garden', 'parking', 'station', 'school', 'schools', 'low maintenance', 'freehold']) {
    if (lowerQuery.includes(phrase) && listingText.includes(phrase)) boost += 0.08;
  }
  if (constraints.propertyType && matchesPropertyType(listing.propertyType, constraints.propertyType)) boost += 0.05;
  if (constraints.location && listingLocationText(listing).includes(constraints.location)) boost += 0.05;
  if (constraints.minBedrooms !== null && listing.bedrooms !== null && listing.bedrooms >= constraints.minBedrooms) {
    boost += 0.04;
  }
  if (constraints.minPrice !== null && listing.price !== null && listing.price >= constraints.minPrice) {
    boost += 0.03;
  }
  if (constraints.minBathrooms !== null && listing.bathrooms !== null && listing.bathrooms >= constraints.minBathrooms) {
    boost += 0.04;
  }

  return boost;
}

function bestCitations(listing: Listing, query: string): Citation[] {
  const queryTokens = new Set(query.toLowerCase().match(/[a-z0-9]+/g) ?? []);

  return buildListingSnippets(listing)
    .map((snippet, index) => ({
      snippet,
      index,
      overlap: (snippet.text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((token) =>
        queryTokens.has(token),
      ).length,
    }))
    .sort((a, b) => b.overlap - a.overlap || a.index - b.index)
    .slice(0, 2)
    .map((item) => item.snippet);
}

function labelFor(key: keyof SearchConstraints): string {
  if (key === 'maxPrice') return 'price';
  if (key === 'minPrice') return 'price';
  if (key === 'minBedrooms') return 'bedrooms';
  if (key === 'minBathrooms') return 'bathrooms';
  if (key === 'propertyType') return 'property type';
  return 'location';
}

function searchableText(listing: Listing): string {
  return listing.searchDocument || `${listing.title} ${listing.description} ${listing.completeDescription} ${listing.featuresText}`;
}

function listingLocationText(listing: Listing): string {
  return `${listing.location} ${listing.region} ${listing.postalArea} ${listing.address}`.toLowerCase();
}

function uniqueByListingId(results: RetrievedListing[]): RetrievedListing[] {
  return results.filter(
    (result, index, all) => all.findIndex((item) => item.listing.id === result.listing.id) === index,
  );
}

function relaxationCombinations(keys: Array<keyof SearchConstraints>): Array<Array<keyof SearchConstraints>> {
  const combinations: Array<Array<keyof SearchConstraints>> = [];

  for (let size = 1; size <= keys.length; size += 1) {
    collectCombinations(keys, size, 0, [], combinations);
  }

  return combinations;
}

function collectCombinations(
  keys: Array<keyof SearchConstraints>,
  size: number,
  startIndex: number,
  current: Array<keyof SearchConstraints>,
  combinations: Array<Array<keyof SearchConstraints>>,
): void {
  if (current.length === size) {
    combinations.push([...current]);
    return;
  }

  for (let index = startIndex; index < keys.length; index += 1) {
    current.push(keys[index]);
    collectCombinations(keys, size, index + 1, current, combinations);
    current.pop();
  }
}
