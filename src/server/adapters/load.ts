import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import type { Listing, ListingSource } from '../../shared/types';
import type { RawRow } from './provider';
import { mapTruliaRow } from './trulia';
import { mapZooplaRow } from './zoopla';

export async function loadRows(path: string): Promise<RawRow[]> {
  const text = await readFile(path, 'utf8');
  const lowerPath = path.toLowerCase();
  if (lowerPath.endsWith('.jsonl')) {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as RawRow);
  }
  if (lowerPath.endsWith('.json')) {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [parsed];
  }
  if (!lowerPath.endsWith('.csv')) {
    throw new Error(`Unsupported listing feed extension: ${path}`);
  }
  return parse(text, { columns: true, skip_empty_lines: true, trim: true }) as RawRow[];
}

export async function loadListings(path: string, source: ListingSource): Promise<Listing[]> {
  const rows = await loadRows(path);
  return rows.map((row) => (source === 'zoopla' ? mapZooplaRow(row) : mapTruliaRow(row)));
}
