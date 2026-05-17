import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Listing, ListingSource } from '../../shared/types';
import { loadListings } from '../adapters/load';
import { buildListingDocument } from '../documents/buildDocument';
import { DeterministicEmbeddingProvider, OpenAIEmbeddingProvider, type EmbeddingProvider } from '../search/embedding';
import type { VectorRecord } from '../search/vectorStore';

export interface IndexListingFeedInput {
  inputPath: string;
  outputDir: string;
  source: ListingSource;
  embedding: 'deterministic' | 'openai';
}

export interface IndexListingFeedResult {
  listings: number;
  vectors: number;
  listingsPath: string;
  vectorsPath: string;
}

export const DEFAULT_GENERATED_DATA_DIR = path.join(resolvePackageRoot(), 'data/generated');

export async function indexListingFeed(input: IndexListingFeedInput): Promise<IndexListingFeedResult> {
  const listingsPath = path.join(input.outputDir, 'listings.json');
  const vectorsPath = path.join(input.outputDir, 'vectors.json');
  const embeddingProvider = createEmbeddingProvider(input.embedding);
  const listings = (await loadListings(input.inputPath, input.source)).map(withSearchDocument);
  const vectors = await buildVectorRecords(listings, embeddingProvider);

  await mkdir(input.outputDir, { recursive: true });
  await writeFile(listingsPath, `${JSON.stringify(listings, null, 2)}\n`, 'utf8');
  await writeFile(vectorsPath, `${JSON.stringify(vectors, null, 2)}\n`, 'utf8');

  return {
    listings: listings.length,
    vectors: vectors.length,
    listingsPath,
    vectorsPath,
  };
}

export async function loadIndexedListings(outputDir: string): Promise<Listing[]> {
  try {
    return JSON.parse(await readFile(path.join(outputDir, 'listings.json'), 'utf8')) as Listing[];
  } catch (error) {
    if (isMissingFileError(error)) return [];
    throw error;
  }
}

function withSearchDocument(listing: Listing): Listing {
  return {
    ...listing,
    searchDocument: buildListingDocument(listing),
  };
}

async function buildVectorRecords(listings: Listing[], embeddingProvider: EmbeddingProvider): Promise<VectorRecord[]> {
  return Promise.all(
    listings.map(async (listing) => ({
      id: `${listing.id}:document`,
      listingId: listing.id,
      text: listing.searchDocument,
      embedding: await embeddingProvider.embed(listing.searchDocument),
    })),
  );
}

function createEmbeddingProvider(kind: IndexListingFeedInput['embedding']): EmbeddingProvider {
  if (kind === 'openai') return new OpenAIEmbeddingProvider();
  return new DeterministicEmbeddingProvider();
}

function isMissingFileError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function resolvePackageRoot(): string {
  let current = path.resolve(process.cwd());

  while (true) {
    const packageJsonPath = path.join(current, 'package.json');
    if (existsSync(packageJsonPath)) {
      try {
        if (JSON.parse(readFileSync(packageJsonPath, 'utf8')).name === 'document-search-property-agent') {
          return current;
        }
      } catch {
        // Keep walking.
      }
    }

    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return path.resolve('demos/document-search-property-agent');
}
