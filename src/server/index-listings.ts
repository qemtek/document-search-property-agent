import type { ListingSource } from '../shared/types';
import { DEFAULT_GENERATED_DATA_DIR, indexListingFeed, type IndexListingFeedInput } from './indexing/indexer';

type EmbeddingMode = IndexListingFeedInput['embedding'];

export function parseIndexArgs(args: string[]): IndexListingFeedInput {
  const values = new Map<string, string>();

  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (!key?.startsWith('--') || !value) throw new Error(`Invalid argument near ${key ?? '(end)'}`);
    values.set(key, value);
  }

  const inputPath = values.get('--input');
  const source = values.get('--source');
  const outputDir = values.get('--out') ?? DEFAULT_GENERATED_DATA_DIR;
  const embedding = values.get('--embedding') ?? 'deterministic';

  if (!inputPath) throw new Error('Missing --input');
  if (!isListingSource(source)) throw new Error('Invalid --source. Use zoopla or trulia.');
  if (!isEmbeddingMode(embedding)) throw new Error('Invalid --embedding. Use deterministic or openai.');

  return { inputPath, source, outputDir, embedding };
}

async function main(): Promise<void> {
  const result = await indexListingFeed(parseIndexArgs(process.argv.slice(2)));

  console.log(`Indexed ${result.listings} listings.`);
  console.log(`Wrote listings: ${result.listingsPath}`);
  console.log(`Wrote vectors: ${result.vectorsPath}`);
}

function isListingSource(value: unknown): value is ListingSource {
  return value === 'zoopla' || value === 'trulia';
}

function isEmbeddingMode(value: unknown): value is EmbeddingMode {
  return value === 'deterministic' || value === 'openai';
}

if (process.argv[1]?.endsWith('index-listings.ts')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
