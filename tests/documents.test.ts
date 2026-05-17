import { describe, expect, it } from 'vitest';
import { buildListingDocument, buildListingSnippets } from '../src/server/documents/buildDocument';
import type { Listing } from '../src/shared/types';

const listing: Listing = {
  id: 'listing-1',
  source: 'zoopla',
  sourceUrl: 'https://example.com/listing-1',
  title: '3 bed terraced house for sale',
  address: 'Horder Road, Fulham, London SW6',
  location: 'London',
  region: 'London',
  postalArea: 'SW',
  price: 550000,
  minPrice: 540000,
  maxPrice: 560000,
  currency: 'GBP',
  bedrooms: 3,
  bathrooms: 2,
  sizeSqFeet: 1074,
  propertyType: 'terraced',
  tenure: 'freehold',
  agent: 'Savills',
  status: 'for_sale',
  condition: 'pre-owned',
  description: 'A bright family home near parks and transport.',
  completeDescription: 'Low maintenance south-east facing garden and good storage.',
  featuresText: 'Garden. Near station. Freehold.',
  imageUrls: ['https://example.com/one.jpg'],
  latitude: 51.47,
  longitude: -0.2,
  scrapedAt: '05/14/23',
  searchDocument: '',
  raw: {},
};

describe('listing documents', () => {
  it('builds a readable searchable document', () => {
    const document = buildListingDocument(listing);

    expect(document).toContain('3 bed terraced house for sale');
    expect(document).toContain('Address: Horder Road, Fulham, London SW6');
    expect(document).toContain('Location: London');
    expect(document).toContain('Price: GBP 550000');
    expect(document).toContain('Bedrooms: 3');
    expect(document).toContain('Bathrooms: 2');
    expect(document).toContain('Property type: terraced');
    expect(document).toContain('Tenure: freehold');
    expect(document).toContain('Agent: Savills');
    expect(document).toContain('Description: A bright family home near parks and transport.');
    expect(document).toContain(
      'Full description: Low maintenance south-east facing garden and good storage.',
    );
    expect(document).toContain('Features: Garden. Near station. Freehold.');
  });

  it('builds stable citation snippets with source fields', () => {
    const snippets = buildListingSnippets(listing);

    expect(snippets.map((snippet) => snippet.sourceField)).toEqual([
      'summary',
      'description',
      'completeDescription',
      'featuresText',
      'location',
    ]);
    expect(snippets[0]).toEqual({
      snippetId: 'listing-1:summary:0',
      listingId: 'listing-1',
      sourceUrl: 'https://example.com/listing-1',
      sourceTitle: '3 bed terraced house for sale',
      sourceField: 'summary',
      chunkType: 'summary',
      text: 'Price: GBP 550000. Bedrooms: 3. Bathrooms: 2. Property type: terraced. Tenure: freehold. Location: Horder Road, Fulham, London SW6, London, London, SW.',
      startOffset: 0,
      endOffset: 151,
    });
    expect(snippets[1].snippetId).toBe('listing-1:description:1');
    expect(snippets[2].snippetId).toBe('listing-1:completeDescription:2');
    expect(snippets[3].snippetId).toBe('listing-1:featuresText:3');
    expect(snippets[4].snippetId).toBe('listing-1:location:4');
    expect(snippets[0].text).toContain('Bedrooms: 3');
    expect(snippets[1].text).toContain('bright family home');
  });

  it('omits empty document fields and empty snippets', () => {
    const sparseListing: Listing = {
      ...listing,
      price: null,
      bedrooms: null,
      bathrooms: null,
      propertyType: '',
      tenure: '',
      agent: '',
      description: '  ',
      completeDescription: '',
      featuresText: '',
      address: '',
      location: 'Fulham',
      region: '',
      postalArea: '',
    };

    const document = buildListingDocument(sparseListing);
    const snippets = buildListingSnippets(sparseListing);

    expect(document).not.toContain('Price:');
    expect(document).not.toContain('Bedrooms:');
    expect(document).not.toContain('Bathrooms:');
    expect(document).not.toContain('Property type:');
    expect(document).not.toContain('Tenure:');
    expect(document).not.toContain('Agent:');
    expect(snippets.map((snippet) => snippet.sourceField)).toEqual(['summary', 'location']);
    expect(snippets[0].text).toBe('Location: Fulham.');
    expect(snippets[1].text).toBe('Fulham');
  });
});
