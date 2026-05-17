import { describe, expect, it } from 'vitest';
import { buildListingDocument } from '../src/server/documents/buildDocument';
import { DeterministicEmbeddingProvider } from '../src/server/search/embedding';
import { extractConstraints } from '../src/server/search/constraints';
import { retrieveListings } from '../src/server/search/retriever';
import type { Listing } from '../src/shared/types';

class CountingEmbeddingProvider extends DeterministicEmbeddingProvider {
  readonly calls: string[] = [];

  override async embed(text: string): Promise<number[]> {
    this.calls.push(text);
    return super.embed(text);
  }
}

function listing(overrides: Partial<Listing>): Listing {
  const base: Listing = {
    id: 'base',
    source: 'zoopla',
    sourceUrl: 'https://example.com/base',
    title: 'Base listing',
    address: 'Base Street',
    location: 'London',
    region: 'London',
    postalArea: 'SW',
    price: 500000,
    minPrice: 500000,
    maxPrice: 500000,
    currency: 'GBP',
    bedrooms: 3,
    bathrooms: 1,
    sizeSqFeet: 1000,
    propertyType: 'terraced',
    tenure: 'freehold',
    agent: 'Demo Agent',
    status: 'for_sale',
    condition: 'pre-owned',
    description: 'Family home with garden near station',
    completeDescription: 'Close to schools and parks',
    featuresText: 'Garden. Parking. Near station.',
    imageUrls: ['https://example.com/home.jpg'],
    latitude: null,
    longitude: null,
    scrapedAt: '',
    searchDocument: '',
    raw: {},
  };
  const merged = { ...base, ...overrides };
  return { ...merged, searchDocument: merged.searchDocument || buildListingDocument(merged) };
}

describe('extractConstraints', () => {
  it('extracts natural buyer brief constraints', () => {
    expect(extractConstraints('semi-detached house in Fulham with 2 baths under £1.2m')).toEqual({
      maxPrice: 1200000,
      minPrice: null,
      minBedrooms: null,
      minBathrooms: 2,
      propertyType: 'semi-detached',
      location: 'fulham',
    });

    expect(extractConstraints('3 bed apartment near Clapham under 550k')).toMatchObject({
      maxPrice: 550000,
      minPrice: null,
      minBedrooms: 3,
      propertyType: 'flat',
      location: 'clapham',
    });
  });

  it('extracts edge price phrases and UK property types', () => {
    expect(extractConstraints('3 bed townhouse with £550k budget')).toMatchObject({
      maxPrice: 550000,
      minPrice: null,
      propertyType: 'townhouse',
    });
    expect(extractConstraints('studio budget £550k')).toMatchObject({
      maxPrice: 550000,
      minPrice: null,
      propertyType: 'studio',
    });
    expect(extractConstraints('maisonette no more than £550k')).toMatchObject({
      maxPrice: 550000,
      minPrice: null,
      propertyType: 'maisonette',
    });
  });

  it('extracts lower price bounds from buyer language', () => {
    expect(extractConstraints('Looking for a 2 bed under 400K but greater than 200k')).toMatchObject({
      maxPrice: 400000,
      minPrice: 200000,
      minBedrooms: 2,
    });
    expect(extractConstraints('flat from £250k to £425k')).toMatchObject({
      maxPrice: 425000,
      minPrice: 250000,
      propertyType: 'flat',
    });
    expect(extractConstraints('house at least 300000 and below 500000')).toMatchObject({
      maxPrice: 500000,
      minPrice: 300000,
      propertyType: 'house',
    });
  });
});

describe('retrieveListings', () => {
  it('applies price and bedroom filters before ranking', async () => {
    const results = await retrieveListings({
      query: '3 bed family home under 550k with garden near station',
      listings: [
        listing({ id: 'match', price: 525000, bedrooms: 3 }),
        listing({ id: 'too-expensive', price: 700000, bedrooms: 4 }),
        listing({ id: 'too-small', price: 400000, bedrooms: 2 }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 1,
    });

    expect(results.map((result) => result.listing.id)).toEqual(['match']);
    expect(results[0].matchType).toBe('exact');
    expect(results[0].citations.map((citation) => citation.sourceField)).toContain('featuresText');
  });

  it('applies lower price filters before ranking', async () => {
    const results = await retrieveListings({
      query: '2 bed flat under 400k but greater than 200k',
      listings: [
        listing({ id: 'match', price: 315000, bedrooms: 2, propertyType: 'flat' }),
        listing({ id: 'too-cheap', price: 147500, bedrooms: 2, propertyType: 'flat' }),
        listing({ id: 'too-expensive', price: 425000, bedrooms: 2, propertyType: 'flat' }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 1,
    });

    expect(results.map((result) => result.listing.id)).toEqual(['match']);
    expect(results[0].matchType).toBe('exact');
  });

  it('applies bathrooms, property type, and location as hard filters', async () => {
    const results = await retrieveListings({
      query: '2 bed flat in Fulham with 2 bathrooms under 750000',
      listings: [
        listing({
          id: 'match',
          location: 'Fulham',
          address: 'Fulham Road',
          price: 700000,
          bedrooms: 2,
          bathrooms: 2,
          propertyType: 'flat',
        }),
        listing({ id: 'wrong-location', location: 'Clapham', address: 'Clapham High Street' }),
        listing({ id: 'wrong-type', location: 'Fulham', propertyType: 'terraced' }),
        listing({ id: 'too-few-baths', location: 'Fulham', bathrooms: 1, propertyType: 'flat' }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 1,
    });

    expect(results.map((result) => result.listing.id)).toEqual(['match']);
  });

  it('returns labelled relaxed alternatives when exact matches are too sparse', async () => {
    const results = await retrieveListings({
      query: '4 bed family home under 500k with garden near station',
      listings: [
        listing({ id: 'over-budget', price: 540000, bedrooms: 4 }),
        listing({ id: 'fewer-beds', price: 490000, bedrooms: 3 }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 3,
    });

    expect(results).toHaveLength(2);
    expect(results.every((result) => result.matchType === 'relaxed')).toBe(true);
    expect(results.flatMap((result) => result.relaxedConstraints)).toContain('price');
    expect(results.flatMap((result) => result.relaxedConstraints)).toContain('bedrooms');
  });

  it('fills a sparse exact result set with labelled relaxed alternatives', async () => {
    const results = await retrieveListings({
      query: '4 bed family home under 500k with garden near station',
      listings: [
        listing({ id: 'exact', price: 490000, bedrooms: 4 }),
        listing({ id: 'over-budget', price: 540000, bedrooms: 4 }),
        listing({ id: 'fewer-beds', price: 480000, bedrooms: 3 }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 3,
    });

    expect(results).toHaveLength(3);
    expect(results[0].listing.id).toBe('exact');
    expect(results[0].matchType).toBe('exact');
    expect(results.slice(1).every((result) => result.matchType === 'relaxed')).toBe(true);
    expect(results.flatMap((result) => result.relaxedConstraints)).toContain('price');
    expect(results.flatMap((result) => result.relaxedConstraints)).toContain('bedrooms');
  });

  it('excludes unknown numeric values from exact matches when constraints are explicit', async () => {
    const results = await retrieveListings({
      query: '3 bed family home with 2 bathrooms under 550k',
      listings: [
        listing({ id: 'exact', price: 525000, bedrooms: 3, bathrooms: 2 }),
        listing({ id: 'unknown-price', price: null, bedrooms: 3, bathrooms: 2 }),
        listing({ id: 'unknown-bedrooms', price: 525000, bedrooms: null, bathrooms: 2 }),
        listing({ id: 'unknown-bathrooms', price: 525000, bedrooms: 3, bathrooms: null }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 1,
    });

    expect(results.map((result) => result.listing.id)).toEqual(['exact']);
    expect(results.every((result) => result.matchType === 'exact')).toBe(true);
  });

  it('allows unknown numeric values only when the relevant constraint is relaxed', async () => {
    const results = await retrieveListings({
      query: '3 bed family home with 2 bathrooms under 550k',
      listings: [
        listing({ id: 'unknown-price', price: null, bedrooms: 3, bathrooms: 2 }),
        listing({ id: 'unknown-bedrooms', price: 525000, bedrooms: null, bathrooms: 2 }),
        listing({ id: 'unknown-bathrooms', price: 525000, bedrooms: 3, bathrooms: null }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 3,
    });

    expect(results).toHaveLength(3);
    expect(results.every((result) => result.matchType === 'relaxed')).toBe(true);
    expect(results.find((result) => result.listing.id === 'unknown-price')?.relaxedConstraints).toEqual([
      'price',
    ]);
    expect(results.find((result) => result.listing.id === 'unknown-bedrooms')?.relaxedConstraints).toEqual([
      'bedrooms',
    ]);
    expect(results.find((result) => result.listing.id === 'unknown-bathrooms')?.relaxedConstraints).toEqual([
      'bathrooms',
    ]);
  });

  it('uses cumulative relaxation for fallback listings that violate multiple constraints', async () => {
    const results = await retrieveListings({
      query: '4 bed terraced family home under 500k with garden near station',
      listings: [
        listing({ id: 'multi-constraint-fallback', price: 540000, bedrooms: 4, propertyType: 'detached' }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 3,
    });

    expect(results).toHaveLength(1);
    expect(results[0].listing.id).toBe('multi-constraint-fallback');
    expect(results[0].matchType).toBe('relaxed');
    expect(results[0].relaxedConstraints).toEqual(['property type', 'price']);
  });

  it('embeds each listing at most once per retrieval call', async () => {
    const embeddingProvider = new CountingEmbeddingProvider();
    const listings = [
      listing({ id: 'exact', price: 490000, bedrooms: 4, propertyType: 'terraced' }),
      listing({ id: 'over-budget', price: 540000, bedrooms: 4, propertyType: 'terraced' }),
      listing({ id: 'wrong-type', price: 490000, bedrooms: 4, propertyType: 'detached' }),
      listing({ id: 'multi-constraint-fallback', price: 540000, bedrooms: 4, propertyType: 'detached' }),
    ];

    await retrieveListings({
      query: '4 bed terraced family home under 500k with garden near station',
      listings,
      embeddingProvider,
      limit: 4,
    });

    for (const item of listings) {
      expect(embeddingProvider.calls.filter((text) => text === item.searchDocument)).toHaveLength(1);
    }
  });

  it('selects structured citations for bedroom, budget, and property type queries', async () => {
    const results = await retrieveListings({
      query: '3 bed terraced home under 550k',
      listings: [listing({ id: 'structured', price: 525000, bedrooms: 3, propertyType: 'terraced' })],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 1,
    });

    expect(results[0].citations[0]).toMatchObject({
      sourceField: 'summary',
      chunkType: 'summary',
    });
    expect(results[0].citations[0].text).toContain('Bedrooms: 3');
    expect(results[0].citations[0].text).toContain('Property type: terraced');
    expect(results[0].citations[0].text).toContain('Price: GBP 525000');
  });
});
