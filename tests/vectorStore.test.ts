import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeterministicEmbeddingProvider, OpenAIEmbeddingProvider, cosineSimilarity } from '../src/server/search/embedding';
import { JsonVectorStore } from '../src/server/search/vectorStore';

describe('local vector store', () => {
  it('creates deterministic normalized embeddings with positive similarity for related text', async () => {
    const provider = new DeterministicEmbeddingProvider();
    const garden = await provider.embed('family garden near station');
    const gardenAgain = await provider.embed('family garden near station');
    const related = await provider.embed('station and garden for a family');
    const unrelated = await provider.embed('warehouse office lease');

    expect(gardenAgain).toEqual(garden);
    expect(vectorMagnitude(garden)).toBeCloseTo(1);
    expect(cosineSimilarity(garden, related)).toBeGreaterThan(cosineSimilarity(garden, unrelated));
  });

  it('returns zero similarity for zero vectors', () => {
    expect(cosineSimilarity([0, 0, 0], [1, 0, 0])).toBe(0);
    expect(cosineSimilarity([1, 0, 0], [0, 0, 0])).toBe(0);
  });

  it('throws a clear error for mismatched vector dimensions', () => {
    expect(() => cosineSimilarity([1, 0], [1, 0, 0])).toThrow('Vector dimensions must match');
  });

  it('throws a clear error when OpenAI embeddings are configured without an API key', () => {
    expect(() => new OpenAIEmbeddingProvider('')).toThrow('OPENAI_API_KEY is required for OpenAI embeddings');
    expect(() => new OpenAIEmbeddingProvider('   ')).toThrow('OPENAI_API_KEY is required for OpenAI embeddings');
  });

  it('treats a missing vector file as an empty store', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'property-agent-'));
    const store = new JsonVectorStore(path.join(dir, 'missing', 'vectors.json'));

    await expect(store.all()).resolves.toEqual([]);
    await expect(store.search([1, 0, 0], 3)).resolves.toEqual([]);
  });

  it('surfaces malformed JSON instead of treating it as an empty store', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'property-agent-'));
    const file = path.join(dir, 'vectors.json');
    await writeFile(file, '{not valid json');

    const store = new JsonVectorStore(file);
    await expect(store.all()).rejects.toThrow();
  });

  it('persists vectors to JSON and sorts hits by cosine score', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'property-agent-'));
    const file = path.join(dir, 'nested', 'vectors.json');
    const store = new JsonVectorStore(file);

    await store.upsert({ id: 'a', listingId: 'listing-a', text: 'garden home', embedding: [1, 0, 0] });
    await store.upsert({ id: 'b', listingId: 'listing-b', text: 'city flat', embedding: [0, 1, 0] });

    const hits = await store.search([1, 0, 0], 2);
    expect(hits.map((hit) => hit.listingId)).toEqual(['listing-a', 'listing-b']);
    expect(hits[0].score).toBeGreaterThan(hits[1].score);
    expect(JSON.parse(await readFile(file, 'utf8'))).toHaveLength(2);
  });

  it('replaces duplicate IDs on upsert and returns copies from all', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'property-agent-'));
    const file = path.join(dir, 'vectors.json');
    const store = new JsonVectorStore(file);

    await store.upsert({ id: 'a', listingId: 'listing-a', text: 'garden home', embedding: [1, 0, 0] });
    await store.upsert({ id: 'a', listingId: 'listing-a-updated', text: 'garden home updated', embedding: [0, 1, 0] });

    const records = await store.all();
    records.push({ id: 'b', listingId: 'listing-b', text: 'mutation attempt', embedding: [0, 0, 1] });

    expect(await store.all()).toEqual([
      { id: 'a', listingId: 'listing-a-updated', text: 'garden home updated', embedding: [0, 1, 0] },
    ]);
    expect(JSON.parse(await readFile(file, 'utf8'))).toHaveLength(1);
  });

  it('reads fresh records across multiple store instances', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'property-agent-'));
    const file = path.join(dir, 'vectors.json');
    const firstStore = new JsonVectorStore(file);
    const secondStore = new JsonVectorStore(file);

    await firstStore.upsert({ id: 'a', listingId: 'listing-a', text: 'garden home', embedding: [1, 0, 0] });
    expect(await secondStore.all()).toHaveLength(1);

    await secondStore.upsert({ id: 'b', listingId: 'listing-b', text: 'city flat', embedding: [0, 1, 0] });
    const hits = await firstStore.search([0, 1, 0], 2);

    expect(hits.map((hit) => hit.id)).toEqual(['b', 'a']);
  });

  it('returns cloned records from all and search', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'property-agent-'));
    const file = path.join(dir, 'vectors.json');
    const store = new JsonVectorStore(file);

    await store.upsert({ id: 'a', listingId: 'listing-a', text: 'garden home', embedding: [1, 0, 0] });

    const records = await store.all();
    records[0].listingId = 'mutated-listing';
    records[0].embedding[0] = 0;

    const hits = await store.search([1, 0, 0], 1);
    hits[0].listingId = 'mutated-hit';
    hits[0].embedding[0] = 0;

    expect(await store.all()).toEqual([{ id: 'a', listingId: 'listing-a', text: 'garden home', embedding: [1, 0, 0] }]);
  });
});

function vectorMagnitude(vector: number[]): number {
  return Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
}
