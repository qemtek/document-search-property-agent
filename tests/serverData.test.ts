import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadServerListings } from '../src/server/app';
import { indexListingFeed } from '../src/server/indexing/indexer';

describe('server listing source', () => {
  it('loads generated indexed listings when available', async () => {
    const outputDir = await mkdtemp(path.join(tmpdir(), 'server-generated-listings-'));
    await indexListingFeed({
      inputPath: path.resolve('data/fixtures/zoopla-sample.csv'),
      outputDir,
      source: 'zoopla',
      embedding: 'deterministic',
    });

    const listings = await loadServerListings(outputDir);

    expect(listings).toHaveLength(2);
    expect(listings[0].id).toBe('23dff521-fdd8-5905-a438-69651e4bf379');
  });

  it('falls back to fixture listings when no generated index exists', async () => {
    const outputDir = await mkdtemp(path.join(tmpdir(), 'server-missing-listings-'));

    const listings = await loadServerListings(outputDir);

    expect(listings.map((listing) => listing.id)).toContain('fixture-family-home');
  });
});
