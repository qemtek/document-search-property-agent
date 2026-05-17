import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexListingFeed, loadIndexedListings } from '../src/server/indexing/indexer';
import type { VectorRecord } from '../src/server/search/vectorStore';
import { JsonVectorStore } from '../src/server/search/vectorStore';

describe('listing indexer', () => {
  it('normalises a CrawlFeeds feed into listings and vectors', async () => {
    const outputDir = await mkdtemp(path.join(tmpdir(), 'property-index-'));
    const feedPath = path.resolve('data/fixtures/zoopla-sample.csv');

    const result = await indexListingFeed({
      inputPath: feedPath,
      outputDir,
      source: 'zoopla',
      embedding: 'deterministic',
    });

    expect(result.listings).toBe(2);
    expect(result.vectors).toBe(2);
    expect(result.listingsPath).toBe(path.join(outputDir, 'listings.json'));
    expect(result.vectorsPath).toBe(path.join(outputDir, 'vectors.json'));

    const listings = await loadIndexedListings(outputDir);
    expect(listings.map((listing) => listing.id)).toContain('23dff521-fdd8-5905-a438-69651e4bf379');
    expect(listings[0].searchDocument).toContain('Price: GBP');

    const vectors = JSON.parse(await readFile(result.vectorsPath, 'utf8')) as VectorRecord[];
    expect(vectors).toHaveLength(2);
    expect(vectors[0].id).toContain(':document');

    const store = new JsonVectorStore(result.vectorsPath);
    const hits = await store.search(vectors[0].embedding, 1);
    expect(hits[0].listingId).toBe(vectors[0].listingId);
  });

  it('returns an empty list when no generated listing index exists', async () => {
    const outputDir = await mkdtemp(path.join(tmpdir(), 'missing-property-index-'));

    await expect(stat(path.join(outputDir, 'listings.json'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(loadIndexedListings(outputDir)).resolves.toEqual([]);
  });
});
