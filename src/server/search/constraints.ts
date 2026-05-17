export interface SearchConstraints {
  maxPrice: number | null;
  minPrice: number | null;
  minBedrooms: number | null;
  minBathrooms: number | null;
  propertyType: string | null;
  location: string | null;
}

const numberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

const propertyTypes = [
  'semi-detached',
  'maisonette',
  'townhouse',
  'terraced',
  'detached',
  'bungalow',
  'cottage',
  'apartment',
  'studio',
  'flat',
  'house',
] as const;

export function extractConstraints(query: string): SearchConstraints {
  const lower = query.toLowerCase();

  return {
    maxPrice: extractMaxPrice(lower),
    minPrice: extractMinPrice(lower),
    minBedrooms: extractRoomCount(lower, /(\d+|one|two|three|four|five|six)\s*(?:bed|beds|bedroom|bedrooms)\b/),
    minBathrooms: extractRoomCount(
      lower,
      /(\d+|one|two|three|four|five|six)\s*(?:bath|baths|bathroom|bathrooms)\b/,
    ),
    propertyType: extractPropertyType(lower),
    location: extractLocation(lower),
  };
}

function extractMaxPrice(text: string): number | null {
  const rangeAfterFrom = text.match(
    /\bfrom\s*£?\s*\d+(?:\.\d+)?\s*(?:k|m|million|thousand)?\s*(?:to|-)\s*£?\s*(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/,
  );
  const constrainedAmount = text.match(
    /(?:under|below|up to|max(?:imum)?|budget(?: of| is| around)?|less than|no more than)\s*£?\s*(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/,
  );
  const budgetAfterAmount = text.match(/£?\s*(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\s*budget\b/);
  const match = rangeAfterFrom ?? constrainedAmount ?? budgetAfterAmount;
  if (!match) return null;

  return parsePriceValue(match[1], match[2]);
}

function extractMinPrice(text: string): number | null {
  const constrainedAmount = text.match(
    /(?:over|above|from|minimum|min|at least|greater than|more than)\s*£?\s*(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/,
  );
  const match = constrainedAmount;
  if (!match) return null;
  if (match[0].startsWith('more than') && text.slice(Math.max(0, (match.index ?? 0) - 3), match.index) === 'no ') {
    return null;
  }

  return parsePriceValue(match[1], match[2]);
}

function parsePriceValue(amount: string, suffix: string | undefined): number | null {
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;

  if (suffix === 'm' || suffix === 'million') return Math.round(value * 1_000_000);
  if (suffix === 'k' || suffix === 'thousand') return Math.round(value * 1_000);
  if (value < 2000) return Math.round(value * 1_000);
  return Math.round(value);
}

function extractRoomCount(text: string, pattern: RegExp): number | null {
  const match = text.match(pattern);
  if (!match) return null;
  return numberWords[match[1]] ?? Number(match[1]);
}

function extractPropertyType(text: string): string | null {
  for (const type of propertyTypes) {
    if (text.includes(type)) {
      if (type === 'apartment') return 'flat';
      return type;
    }
  }
  return null;
}

function extractLocation(text: string): string | null {
  const match = text.match(
    /\b(?:in|around)\s+([a-z][a-z\s-]{2,30}?)(?=,|\.|\s+with\b|\s+under\b|\s+below\b|\s+up to\b|\s+for\b|$)/,
  );
  if (match) return match[1].trim();

  const nearMatch = text.match(
    /\bnear\s+([a-z][a-z\s-]{2,30}?)(?=,|\.|\s+with\b|\s+under\b|\s+below\b|\s+up to\b|\s+for\b|$)/,
  );
  if (!nearMatch) return null;

  const candidate = nearMatch[1].trim();
  if (['station', 'schools', 'school', 'parks', 'park', 'transport'].includes(candidate)) return null;
  return candidate;
}
