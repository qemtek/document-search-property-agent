import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { cosineSimilarity } from './embedding';

export interface VectorRecord {
  id: string;
  listingId: string;
  text: string;
  embedding: number[];
}

export interface VectorHit extends VectorRecord {
  score: number;
}

export class JsonVectorStore {
  constructor(private readonly filePath: string) {}

  async upsert(record: VectorRecord): Promise<void> {
    const records = await this.load();
    const index = records.findIndex((item) => item.id === record.id);
    const nextRecord = cloneRecord(record);

    if (index >= 0) {
      records[index] = nextRecord;
    } else {
      records.push(nextRecord);
    }

    await this.save(records);
  }

  async search(queryEmbedding: number[], limit: number): Promise<VectorHit[]> {
    const records = await this.load();

    return records
      .map((record) => ({ ...record, score: cosineSimilarity(queryEmbedding, record.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(cloneHit);
  }

  async all(): Promise<VectorRecord[]> {
    return (await this.load()).map(cloneRecord);
  }

  private async load(): Promise<VectorRecord[]> {
    try {
      return JSON.parse(await readFile(this.filePath, 'utf8')) as VectorRecord[];
    } catch (error) {
      if (isMissingFileError(error)) return [];
      throw error;
    }
  }

  private async save(records: VectorRecord[]): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, `${JSON.stringify(records, null, 2)}\n`);
  }
}

function cloneRecord(record: VectorRecord): VectorRecord {
  return { ...record, embedding: [...record.embedding] };
}

function cloneHit(hit: VectorHit): VectorHit {
  return { ...hit, embedding: [...hit.embedding] };
}

function isMissingFileError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}
