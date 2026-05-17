import crypto from 'node:crypto';

export type RawRow = Record<string, unknown>;

export function asString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export function parseNumber(value: unknown): number | null {
  const text = asString(value).replace(/,/g, '');
  const match = text.match(/(-?\d+(?:\.\d+)?)(?:\s*([km])\b)?/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed)) return null;

  const suffix = match[2]?.toLowerCase();
  if (suffix === 'm') return parsed * 1_000_000;
  if (suffix === 'k') return parsed * 1_000;
  return parsed;
}

export function parseInteger(value: unknown): number | null {
  const parsed = parseNumber(value);
  return parsed === null ? null : Math.trunc(parsed);
}

export function splitImages(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(asString).filter(Boolean);
  return asString(value)
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);
}

export function stripHtml(value: unknown): string {
  return asString(value)
    .replace(/<li[^>]*>/gi, ' ')
    .replace(/<\/li>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&pound;/gi, '£')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stableHash(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

export function stableRowId(row: RawRow, sourceUrl: string): string {
  return stableHash(sourceUrl || JSON.stringify(row));
}

export function buildSearchDocument(parts: Array<string | number | null | undefined>): string {
  return parts
    .map((part) => (part === null || part === undefined ? '' : String(part).trim()))
    .filter(Boolean)
    .join('\n');
}
