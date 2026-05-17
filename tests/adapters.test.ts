import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { loadListings, loadRows } from '../src/server/adapters/load';
import { mapTruliaRow } from '../src/server/adapters/trulia';
import { mapZooplaRow } from '../src/server/adapters/zoopla';

describe('provider adapters', () => {
  it('maps a Zoopla row into the shared Listing model', () => {
    const listing = mapZooplaRow({
      name: '3 bed terraced house for sale',
      url: 'https://www.zoopla.co.uk/for-sale/details/64504818/',
      listing_id: '64504818',
      listings_category: 'residential',
      listing_status: 'for_sale',
      listing_condition: 'pre-owned',
      complete_address: 'Horder Road, Fulham, London SW6',
      num_baths: '2',
      num_beds: '3',
      currency: 'GBP',
      price: '1150000',
      max_price: '1200000',
      min_price: '1100000',
      size_sq_feet: '1074',
      region_name: 'London',
      property_type: 'terraced',
      property_highlight: '',
      tenure: 'freehold',
      location: 'London',
      postal_area: 'SW',
      agent: 'Savills',
      description: 'A charming three bedroom period property.',
      latitude: '51.475256',
      longitude: '-0.205',
      images: 'https://example.com/one.jpg, https://example.com/two.jpg',
      complete_description: 'Low maintenance south-east facing garden.',
      features: '<ul><li>Freehold</li><li>Garden</li></ul>',
      uniq_id: '23dff521-fdd8-5905-a438-69651e4bf379',
      scraped_at: '05/14/23',
    });

    expect(listing.id).toBe('23dff521-fdd8-5905-a438-69651e4bf379');
    expect(listing.price).toBe(1150000);
    expect(listing.minPrice).toBe(1100000);
    expect(listing.maxPrice).toBe(1200000);
    expect(listing.bedrooms).toBe(3);
    expect(listing.bathrooms).toBe(2);
    expect(listing.imageUrls).toHaveLength(2);
    expect(listing.featuresText).toContain('Garden');
  });

  it('maps a Trulia row into the shared Listing model', () => {
    const listing = mapTruliaRow({
      title: '6264 Cedarhurst Dr, Lake, MI 48632 | Trulia',
      url: 'https://www.trulia.com/p/mi/lake/example',
      description: 'Affordable 2 bedroom cottage with private deck.',
      state_code: 'MI',
      city: 'Lake',
      zip_code: '48632',
      street_address: '6264 Cedarhurst Dr',
      longitude: -84.97,
      latitude: 43.93,
      price: 125000,
      currency_code: 'USD',
      bedrooms: '2 Beds',
      bathrooms: '1 Bath',
      floorSpace: '950 sqft',
      images: 'https://example.com/trulia.jpg',
      breadcrumbs: 'Sold | MI | Lake | 48632',
      features: 'Parking: Garage | Outdoor: Porch',
      status: 'Recently Sold',
      _id: '61e78cbb-14c2-5a0d-ab6a-de1eb4bb99ee',
      crawled_at: '09/02/2021, 15:02:20',
      last_updated_at: '09/02/2021, 15:02:20',
    });

    expect(listing.id).toBe('61e78cbb-14c2-5a0d-ab6a-de1eb4bb99ee');
    expect(listing.source).toBe('trulia');
    expect(listing.region).toBe('MI');
    expect(listing.postalArea).toBe('48632');
    expect(listing.bedrooms).toBe(2);
    expect(listing.bathrooms).toBe(1);
    expect(listing.sizeSqFeet).toBe(950);
  });

  it('uses row content for fallback IDs when provider IDs and URLs are missing', () => {
    const firstZoopla = mapZooplaRow({ name: 'Fallback one', price: '100000' });
    const secondZoopla = mapZooplaRow({ name: 'Fallback two', price: '100000' });
    const firstTrulia = mapTruliaRow({ title: 'Fallback one', price: '100000' });
    const secondTrulia = mapTruliaRow({ title: 'Fallback two', price: '100000' });

    expect(firstZoopla.id).not.toBe(secondZoopla.id);
    expect(firstTrulia.id).not.toBe(secondTrulia.id);
  });

  it('parses compact numeric listing values without breaking room counts', () => {
    const listing = mapZooplaRow({
      name: 'Compact values',
      price: '£1.2m',
      min_price: '550k',
      max_price: '1,250,000',
      num_beds: '2 Beds',
      num_baths: '1 Bath',
      size_sq_feet: '1,074 sqft',
    });

    expect(listing.price).toBe(1200000);
    expect(listing.minPrice).toBe(550000);
    expect(listing.maxPrice).toBe(1250000);
    expect(listing.bedrooms).toBe(2);
    expect(listing.bathrooms).toBe(1);
    expect(listing.sizeSqFeet).toBe(1074);
  });

  it('cleans HTML, decodes common entities, applies currency defaults, splits images, and keeps blanks null', () => {
    const zoopla = mapZooplaRow({
      name: 'Entity rich listing',
      price: '',
      currency: '',
      num_beds: '',
      images: [' https://example.com/a.jpg ', '', 'https://example.com/b.jpg'],
      features: '<ul><li>Garden &amp; porch&nbsp;with &pound;5 &#39;fee&#39; &quot;views&quot;</li></ul>',
    });
    const trulia = mapTruliaRow({
      title: 'Default currency listing',
      price: '',
      currency_code: '',
      bedrooms: '',
      images: ' https://example.com/one.jpg, , https://example.com/two.jpg ',
    });

    expect(zoopla.currency).toBe('GBP');
    expect(zoopla.price).toBeNull();
    expect(zoopla.bedrooms).toBeNull();
    expect(zoopla.imageUrls).toEqual(['https://example.com/a.jpg', 'https://example.com/b.jpg']);
    expect(zoopla.featuresText).toBe('Garden & porch with £5 \'fee\' "views"');
    expect(trulia.currency).toBe('USD');
    expect(trulia.price).toBeNull();
    expect(trulia.bedrooms).toBeNull();
    expect(trulia.imageUrls).toEqual(['https://example.com/one.jpg', 'https://example.com/two.jpg']);
  });

  it('loads CSV, JSON, JSONL, and dispatches rows through provider adapters', async () => {
    const fixtureDir = join(process.cwd(), 'data', 'fixtures');
    const tempDir = await mkdtemp(join(tmpdir(), 'property-agent-adapters-'));
    const jsonlPath = join(tempDir, 'sample.JSONL');
    const csvCopyPath = join(tempDir, 'zoopla-copy.CSV');
    const jsonlRows = [
      { title: 'JSONL one', url: 'https://example.com/one', price: '550k' },
      { title: 'JSONL two', url: 'https://example.com/two', price: '£1.2m' },
    ];
    await writeFile(jsonlPath, `\n${JSON.stringify(jsonlRows[0])}\n   \n${JSON.stringify(jsonlRows[1])}\n`, 'utf8');
    await writeFile(
      csvCopyPath,
      'name,url,price,uniq_id\nCSV copy,https://example.com/csv,550k,csv-id\n',
      'utf8',
    );

    const csvRows = await loadRows(csvCopyPath);
    const jsonRows = await loadRows(join(fixtureDir, 'trulia-sample.json'));
    const jsonlLoadedRows = await loadRows(jsonlPath);
    const zooplaListings = await loadListings(join(fixtureDir, 'zoopla-sample.csv'), 'zoopla');
    const truliaListings = await loadListings(join(fixtureDir, 'trulia-sample.json'), 'trulia');

    expect(csvRows).toHaveLength(1);
    expect(jsonRows).toHaveLength(1);
    expect(jsonlLoadedRows).toEqual(jsonlRows);
    expect(zooplaListings).toHaveLength(2);
    expect(zooplaListings[0].source).toBe('zoopla');
    expect(truliaListings).toHaveLength(1);
    expect(truliaListings[0].source).toBe('trulia');
  });

  it('rejects unsupported fixture extensions', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'property-agent-adapters-'));
    const unsupportedPath = join(tempDir, 'sample.txt');
    await writeFile(unsupportedPath, 'not a supported feed', 'utf8');

    await expect(loadRows(unsupportedPath)).rejects.toThrow('Unsupported listing feed extension');
  });
});
