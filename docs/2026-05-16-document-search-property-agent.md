# Document Search Property Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone buyer-facing property search assistant demo that imports CrawlFeeds listing data, retrieves grounded matches, returns cited recommendations, and renders a local dashboard for chat, property cards, evidence, and lead capture.

**Architecture:** The demo lives under `demos/document-search-property-agent/` and is independent of the Astro marketing site. It uses provider adapters to normalise CrawlFeeds Zoopla/Trulia data into a shared listing model, deterministic local embeddings for testability, optional OpenAI-backed embeddings/answers for live runs, an Express API, and a Vite React dashboard.

**Tech Stack:** TypeScript, Vite, React, Vitest, Express, Zod, csv-parse, OpenAI SDK, local JSONL/JSON storage.

---

## File Structure

Create a self-contained demo folder:

- `demos/document-search-property-agent/package.json` - demo scripts and dependencies.
- `demos/document-search-property-agent/tsconfig.json` - TypeScript settings.
- `demos/document-search-property-agent/vite.config.ts` - Vite and Vitest config.
- `demos/document-search-property-agent/index.html` - dashboard HTML shell.
- `demos/document-search-property-agent/src/shared/types.ts` - shared listing, citation, chat, retrieval, and lead types.
- `demos/document-search-property-agent/src/server/adapters/provider.ts` - provider adapter interfaces and normalisation helpers.
- `demos/document-search-property-agent/src/server/adapters/zoopla.ts` - Zoopla CSV mapping.
- `demos/document-search-property-agent/src/server/adapters/trulia.ts` - Trulia JSON/CSV mapping.
- `demos/document-search-property-agent/src/server/adapters/load.ts` - CSV/JSON/JSONL loading and adapter dispatch.
- `demos/document-search-property-agent/src/server/documents/buildDocument.ts` - listing document and snippet construction.
- `demos/document-search-property-agent/src/server/search/embedding.ts` - deterministic and OpenAI embedding providers.
- `demos/document-search-property-agent/src/server/search/vectorStore.ts` - local JSON vector cache.
- `demos/document-search-property-agent/src/server/search/constraints.ts` - buyer-brief constraint extraction.
- `demos/document-search-property-agent/src/server/search/retriever.ts` - hard filters, semantic scoring, and relaxed alternatives.
- `demos/document-search-property-agent/src/server/agent/agent.ts` - answer generation, citation validation, and deterministic fallback.
- `demos/document-search-property-agent/src/server/storage/leads.ts` - JSONL lead storage.
- `demos/document-search-property-agent/src/server/app.ts` - Express app and API routes.
- `demos/document-search-property-agent/src/server/dev.ts` - local server entrypoint.
- `demos/document-search-property-agent/src/client/main.tsx` - React entrypoint.
- `demos/document-search-property-agent/src/client/App.tsx` - dashboard state and layout.
- `demos/document-search-property-agent/src/client/components/ChatPanel.tsx` - chat UI.
- `demos/document-search-property-agent/src/client/components/PropertyShortlist.tsx` - cards and selected listing state.
- `demos/document-search-property-agent/src/client/components/EvidenceDrawer.tsx` - citation evidence UI.
- `demos/document-search-property-agent/src/client/components/LeadCapture.tsx` - local demo lead form.
- `demos/document-search-property-agent/src/client/styles.css` - dashboard styling.
- `demos/document-search-property-agent/data/fixtures/zoopla-sample.csv` - small Zoopla fixture.
- `demos/document-search-property-agent/data/fixtures/trulia-sample.json` - small Trulia fixture.
- `demos/document-search-property-agent/data/generated/.gitkeep` - generated index and lead storage location.
- `demos/document-search-property-agent/tests/*.test.ts` - Vitest coverage for adapters, documents, retrieval, agent, API, and UI.

## Task 1: Scaffold Demo Package

**Files:**
- Create: `demos/document-search-property-agent/package.json`
- Create: `demos/document-search-property-agent/tsconfig.json`
- Create: `demos/document-search-property-agent/vite.config.ts`
- Create: `demos/document-search-property-agent/index.html`
- Create: `demos/document-search-property-agent/src/client/main.tsx`
- Create: `demos/document-search-property-agent/src/client/App.tsx`
- Create: `demos/document-search-property-agent/src/client/styles.css`
- Create: `demos/document-search-property-agent/src/server/dev.ts`
- Create: `demos/document-search-property-agent/data/generated/.gitkeep`

- [ ] **Step 1: Create the package scaffold**

Create the files exactly as follows.

`demos/document-search-property-agent/package.json`:

```json
{
  "name": "document-search-property-agent",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "server": "tsx src/server/dev.ts",
    "build": "tsc --noEmit && vite build",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@vitejs/plugin-react": "^5.0.0",
    "csv-parse": "^6.1.0",
    "express": "^5.1.0",
    "openai": "^6.0.0",
    "zod": "^4.0.0",
    "vite": "^7.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.0",
    "@testing-library/react": "^16.0.0",
    "@types/express": "^5.0.0",
    "@types/node": "^24.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "jsdom": "^27.0.0",
    "tsx": "^4.20.0",
    "typescript": "^5.9.0",
    "vitest": "^4.0.0"
  }
}
```

`demos/document-search-property-agent/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["DOM", "DOM.Iterable", "ES2022"],
    "allowJs": false,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "tests", "vite.config.ts"]
}
```

`demos/document-search-property-agent/vite.config.ts`:

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/api': 'http://127.0.0.1:4174',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [],
  },
});
```

`demos/document-search-property-agent/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Property Search Agent Demo</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client/main.tsx"></script>
  </body>
</html>
```

`demos/document-search-property-agent/src/client/main.tsx`:

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
```

`demos/document-search-property-agent/src/client/App.tsx`:

```tsx
export function App() {
  return (
    <main className="shell">
      <section className="hero">
        <p className="eyebrow">Pare Studio Demo</p>
        <h1>Property search agent</h1>
        <p>Ask for a home in plain English and get a cited shortlist from the listing corpus.</p>
      </section>
    </main>
  );
}
```

`demos/document-search-property-agent/src/client/styles.css`:

```css
:root {
  color: #17202a;
  background: #f6f1ea;
  font-family: "Avenir Next", "Segoe UI", sans-serif;
}

body {
  margin: 0;
}

.shell {
  min-height: 100vh;
  padding: 48px;
}

.hero {
  max-width: 720px;
}

.eyebrow {
  color: #9a5d3a;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

h1 {
  font-family: Georgia, serif;
  font-size: clamp(3rem, 8vw, 7rem);
  line-height: 0.92;
  margin: 0;
}

.hero p:last-child {
  color: #5b6470;
  font-size: 1.2rem;
  line-height: 1.6;
}
```

`demos/document-search-property-agent/src/server/dev.ts`:

```ts
console.log('Property agent API will run on http://127.0.0.1:4174 after Task 7.');
```

- [ ] **Step 2: Install dependencies**

Run:

```bash
npm install
```

Expected: `package-lock.json` is created in `demos/document-search-property-agent/` and dependency installation exits with code 0.

- [ ] **Step 3: Run the empty dashboard**

Run:

```bash
npm run build
```

Expected: TypeScript and Vite build pass.

- [ ] **Step 4: Commit**

Run:

```bash
git add demos/document-search-property-agent
git commit -m "Add property agent demo scaffold"
```

Expected: commit succeeds.

## Task 2: Shared Types and Provider Adapters

**Files:**
- Create: `demos/document-search-property-agent/src/shared/types.ts`
- Create: `demos/document-search-property-agent/src/server/adapters/provider.ts`
- Create: `demos/document-search-property-agent/src/server/adapters/zoopla.ts`
- Create: `demos/document-search-property-agent/src/server/adapters/trulia.ts`
- Create: `demos/document-search-property-agent/src/server/adapters/load.ts`
- Create: `demos/document-search-property-agent/data/fixtures/zoopla-sample.csv`
- Create: `demos/document-search-property-agent/data/fixtures/trulia-sample.json`
- Create: `demos/document-search-property-agent/tests/adapters.test.ts`

- [ ] **Step 1: Write failing adapter tests**

Create `tests/adapters.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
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
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- adapters.test.ts
```

Expected: FAIL because adapter files do not exist.

- [ ] **Step 3: Implement shared types and adapters**

Create `src/shared/types.ts`:

```ts
export type ListingSource = 'zoopla' | 'trulia';

export interface Listing {
  id: string;
  source: ListingSource;
  sourceUrl: string;
  title: string;
  address: string;
  location: string;
  region: string;
  postalArea: string;
  price: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  currency: string;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqFeet: number | null;
  propertyType: string;
  tenure: string;
  agent: string;
  status: string;
  condition: string;
  description: string;
  completeDescription: string;
  featuresText: string;
  imageUrls: string[];
  latitude: number | null;
  longitude: number | null;
  scrapedAt: string;
  searchDocument: string;
  raw: Record<string, unknown>;
}

export interface Citation {
  snippetId: string;
  listingId: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceField: string;
  chunkType: 'summary' | 'description' | 'features' | 'location';
  text: string;
  startOffset: number | null;
  endOffset: number | null;
}

export interface RetrievedListing {
  listing: Listing;
  score: number;
  matchType: 'exact' | 'relaxed';
  relaxedConstraints: string[];
  citations: Citation[];
}

export interface AgentRecommendation {
  listingId: string;
  matchReason: string;
  tradeOffs: string[];
  citationIds: string[];
}

export interface AgentResponse {
  message: string;
  needsFollowUp: boolean;
  followUpQuestion: string | null;
  recommendations: AgentRecommendation[];
  suggestedActions: string[];
}

export interface ChatRequest {
  sessionId?: string;
  message: string;
}

export interface ChatApiResponse {
  sessionId: string;
  response: AgentResponse;
  listings: RetrievedListing[];
}

export interface Lead {
  id: string;
  createdAt: string;
  name: string;
  email: string;
  phone: string;
  preferredViewingTime: string;
  listingIds: string[];
  buyerBrief: string;
  chatSessionId: string;
}
```

Create `src/server/adapters/provider.ts`:

```ts
import crypto from 'node:crypto';

export type RawRow = Record<string, unknown>;

export function asString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export function parseNumber(value: unknown): number | null {
  const text = asString(value).replace(/,/g, '');
  const match = text.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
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
    .replace(/\s+/g, ' ')
    .trim();
}

export function stableHash(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

export function buildSearchDocument(parts: Array<string | number | null | undefined>): string {
  return parts
    .map((part) => (part === null || part === undefined ? '' : String(part).trim()))
    .filter(Boolean)
    .join('\n');
}
```

Create `src/server/adapters/zoopla.ts`:

```ts
import type { Listing } from '../../shared/types';
import { asString, buildSearchDocument, parseInteger, parseNumber, splitImages, stableHash, stripHtml, type RawRow } from './provider';

export function mapZooplaRow(row: RawRow): Listing {
  const sourceUrl = asString(row.url);
  const id = asString(row.uniq_id) || asString(row.listing_id) || stableHash(sourceUrl);
  const title = asString(row.name);
  const description = asString(row.description);
  const completeDescription = asString(row.complete_description);
  const featuresText = stripHtml(row.features);

  const listing: Listing = {
    id,
    source: 'zoopla',
    sourceUrl,
    title,
    address: asString(row.complete_address),
    location: asString(row.location),
    region: asString(row.region_name),
    postalArea: asString(row.postal_area),
    price: parseNumber(row.price),
    minPrice: parseNumber(row.min_price),
    maxPrice: parseNumber(row.max_price),
    currency: asString(row.currency) || 'GBP',
    bedrooms: parseInteger(row.num_beds),
    bathrooms: parseInteger(row.num_baths),
    sizeSqFeet: parseInteger(row.size_sq_feet),
    propertyType: asString(row.property_type),
    tenure: asString(row.tenure),
    agent: asString(row.agent),
    status: asString(row.listing_status),
    condition: asString(row.listing_condition),
    description,
    completeDescription,
    featuresText,
    imageUrls: splitImages(row.images),
    latitude: parseNumber(row.latitude),
    longitude: parseNumber(row.longitude),
    scrapedAt: asString(row.scraped_at),
    searchDocument: '',
    raw: row,
  };

  listing.searchDocument = buildSearchDocument([
    title,
    listing.address,
    listing.location,
    listing.region,
    listing.postalArea,
    listing.price,
    listing.bedrooms ? `${listing.bedrooms} bedrooms` : '',
    listing.bathrooms ? `${listing.bathrooms} bathrooms` : '',
    listing.propertyType,
    listing.tenure,
    listing.agent,
    description,
    completeDescription,
    featuresText,
  ]);

  return listing;
}
```

Create `src/server/adapters/trulia.ts`:

```ts
import type { Listing } from '../../shared/types';
import { asString, buildSearchDocument, parseInteger, parseNumber, splitImages, stableHash, type RawRow } from './provider';

export function mapTruliaRow(row: RawRow): Listing {
  const sourceUrl = asString(row.url);
  const id = asString(row._id) || stableHash(sourceUrl);
  const title = asString(row.title);
  const description = asString(row.description);
  const featuresText = asString(row.features);
  const breadcrumbs = asString(row.breadcrumbs);

  const listing: Listing = {
    id,
    source: 'trulia',
    sourceUrl,
    title,
    address: asString(row.street_address),
    location: asString(row.city),
    region: asString(row.state_code),
    postalArea: asString(row.zip_code),
    price: parseNumber(row.price),
    minPrice: parseNumber(row.price),
    maxPrice: parseNumber(row.price),
    currency: asString(row.currency_code) || 'USD',
    bedrooms: parseInteger(row.bedrooms),
    bathrooms: parseInteger(row.bathrooms),
    sizeSqFeet: parseInteger(row.floorSpace),
    propertyType: '',
    tenure: '',
    agent: '',
    status: asString(row.status),
    condition: '',
    description,
    completeDescription: breadcrumbs,
    featuresText,
    imageUrls: splitImages(row.images),
    latitude: parseNumber(row.latitude),
    longitude: parseNumber(row.longitude),
    scrapedAt: asString(row.crawled_at),
    searchDocument: '',
    raw: row,
  };

  listing.searchDocument = buildSearchDocument([
    title,
    listing.address,
    listing.location,
    listing.region,
    listing.postalArea,
    listing.price,
    listing.bedrooms ? `${listing.bedrooms} bedrooms` : '',
    listing.bathrooms ? `${listing.bathrooms} bathrooms` : '',
    description,
    breadcrumbs,
    featuresText,
  ]);

  return listing;
}
```

Create `src/server/adapters/load.ts`:

```ts
import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import type { Listing, ListingSource } from '../../shared/types';
import type { RawRow } from './provider';
import { mapTruliaRow } from './trulia';
import { mapZooplaRow } from './zoopla';

export async function loadRows(path: string): Promise<RawRow[]> {
  const text = await readFile(path, 'utf8');
  if (path.endsWith('.jsonl')) {
    return text.split('\n').filter(Boolean).map((line) => JSON.parse(line) as RawRow);
  }
  if (path.endsWith('.json')) {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [parsed];
  }
  return parse(text, { columns: true, skip_empty_lines: true, trim: true }) as RawRow[];
}

export async function loadListings(path: string, source: ListingSource): Promise<Listing[]> {
  const rows = await loadRows(path);
  return rows.map((row) => (source === 'zoopla' ? mapZooplaRow(row) : mapTruliaRow(row)));
}
```

- [ ] **Step 4: Add fixture data**

Create `data/fixtures/zoopla-sample.csv` with two rows, including one row with multiple image URLs and one with missing `max_price`:

```csv
name,url,listing_id,listings_category,listing_status,listing_condition,complete_address,num_baths,num_beds,currency,price,max_price,min_price,size_sq_feet,region_name,property_type,property_highlight,tenure,location,postal_area,agent,description,latitude,longitude,images,complete_description,features,uniq_id,scraped_at
3 bed terraced house for sale,https://www.zoopla.co.uk/for-sale/details/64504818/,64504818,residential,for_sale,pre-owned,"Horder Road, Fulham, London SW6",2,3,GBP,1150000,1200000,1100000,1074,London,terraced,,freehold,London,SW,Savills,"A charming three bedroom period property.",51.475256,-0.205,"https://example.com/one.jpg, https://example.com/two.jpg","Low maintenance south-east facing garden.","<ul><li>Freehold</li><li>Garden</li></ul>",23dff521-fdd8-5905-a438-69651e4bf379,05/14/23
2 bed flat for sale,https://www.zoopla.co.uk/for-sale/details/62810645/,62810645,residential,sold,pre-owned,"Coach House Court, Loughborough LE11",1,2,GBP,147500,,140000,,East Midlands,flat,,leasehold,Loughborough,LE,Nick Humphreys Estate Agents,"Town centre ground floor apartment.",52.770042,-1.2,https://example.com/flat.jpg,"Allocated parking and private courtyard.","<ul><li>Parking Space</li><li>No Chain</li></ul>",de9d7d51-7922-56a2-8d29-6e4dc1e26e9c,05/14/23
```

Create `data/fixtures/trulia-sample.json`:

```json
[
  {
    "title": "6264 Cedarhurst Dr, Lake, MI 48632 | Trulia",
    "url": "https://www.trulia.com/p/mi/lake/example",
    "description": "Affordable 2 bedroom cottage with private deck.",
    "state_code": "MI",
    "city": "Lake",
    "zip_code": "48632",
    "street_address": "6264 Cedarhurst Dr",
    "longitude": -84.97,
    "latitude": 43.93,
    "price": 125000,
    "currency_code": "USD",
    "bedrooms": "2 Beds",
    "bathrooms": "1 Bath",
    "floorSpace": "950 sqft",
    "images": "https://example.com/trulia.jpg",
    "breadcrumbs": "Sold | MI | Lake | 48632",
    "features": "Parking: Garage | Outdoor: Porch",
    "status": "Recently Sold",
    "_id": "61e78cbb-14c2-5a0d-ab6a-de1eb4bb99ee",
    "crawled_at": "09/02/2021, 15:02:20",
    "last_updated_at": "09/02/2021, 15:02:20"
  }
]
```

- [ ] **Step 5: Run tests to verify pass**

Run:

```bash
npm test -- adapters.test.ts
```

Expected: PASS for both provider adapter tests.

- [ ] **Step 6: Commit**

Run:

```bash
git add demos/document-search-property-agent
git commit -m "Add CrawlFeeds listing adapters"
```

Expected: commit succeeds.

## Task 3: Listing Documents and Citation Snippets

**Files:**
- Create: `demos/document-search-property-agent/src/server/documents/buildDocument.ts`
- Create: `demos/document-search-property-agent/tests/documents.test.ts`

- [ ] **Step 1: Write failing document tests**

Create `tests/documents.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Listing } from '../src/shared/types';
import { buildListingDocument, buildListingSnippets } from '../src/server/documents/buildDocument';

const listing: Listing = {
  id: 'listing-1',
  source: 'zoopla',
  sourceUrl: 'https://example.com/listing-1',
  title: '3 bed terraced house for sale',
  address: 'Horder Road, Fulham, London SW6',
  location: 'London',
  region: 'London',
  postalArea: 'SW',
  price: 550000,
  minPrice: 540000,
  maxPrice: 560000,
  currency: 'GBP',
  bedrooms: 3,
  bathrooms: 2,
  sizeSqFeet: 1074,
  propertyType: 'terraced',
  tenure: 'freehold',
  agent: 'Savills',
  status: 'for_sale',
  condition: 'pre-owned',
  description: 'A bright family home near parks and transport.',
  completeDescription: 'Low maintenance south-east facing garden and good storage.',
  featuresText: 'Garden. Near station. Freehold.',
  imageUrls: ['https://example.com/one.jpg'],
  latitude: 51.47,
  longitude: -0.2,
  scrapedAt: '05/14/23',
  searchDocument: '',
  raw: {},
};

describe('listing documents', () => {
  it('builds a readable searchable document', () => {
    const document = buildListingDocument(listing);
    expect(document).toContain('3 bed terraced house for sale');
    expect(document).toContain('Price: GBP 550000');
    expect(document).toContain('Features: Garden. Near station. Freehold.');
  });

  it('builds stable citation snippets with source fields', () => {
    const snippets = buildListingSnippets(listing);
    expect(snippets.map((snippet) => snippet.sourceField)).toEqual([
      'description',
      'completeDescription',
      'featuresText',
      'location',
    ]);
    expect(snippets[0].snippetId).toBe('listing-1:description:0');
    expect(snippets[0].sourceUrl).toBe('https://example.com/listing-1');
    expect(snippets[0].text).toContain('bright family home');
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- documents.test.ts
```

Expected: FAIL because `buildDocument.ts` does not exist.

- [ ] **Step 3: Implement document builder**

Create `src/server/documents/buildDocument.ts`:

```ts
import type { Citation, Listing } from '../../shared/types';

function present(value: string | number | null): string {
  if (value === null) return '';
  return String(value).trim();
}

function line(label: string, value: string | number | null): string {
  const text = present(value);
  return text ? `${label}: ${text}` : '';
}

export function buildListingDocument(listing: Listing): string {
  return [
    listing.title,
    line('Address', listing.address),
    line('Location', listing.location),
    line('Region', listing.region),
    line('Postal area', listing.postalArea),
    listing.price === null ? '' : `Price: ${listing.currency} ${listing.price}`,
    listing.bedrooms === null ? '' : `Bedrooms: ${listing.bedrooms}`,
    listing.bathrooms === null ? '' : `Bathrooms: ${listing.bathrooms}`,
    listing.sizeSqFeet === null ? '' : `Size: ${listing.sizeSqFeet} sq ft`,
    line('Property type', listing.propertyType),
    line('Tenure', listing.tenure),
    line('Agent', listing.agent),
    line('Description', listing.description),
    line('Full description', listing.completeDescription),
    line('Features', listing.featuresText),
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildListingSnippets(listing: Listing): Citation[] {
  const fields: Array<{
    sourceField: string;
    chunkType: Citation['chunkType'];
    text: string;
  }> = [
    { sourceField: 'description', chunkType: 'description', text: listing.description },
    { sourceField: 'completeDescription', chunkType: 'description', text: listing.completeDescription },
    { sourceField: 'featuresText', chunkType: 'features', text: listing.featuresText },
    {
      sourceField: 'location',
      chunkType: 'location',
      text: [listing.address, listing.location, listing.region, listing.postalArea].filter(Boolean).join(', '),
    },
  ];

  return fields
    .map((field, index) => ({
      snippetId: `${listing.id}:${field.sourceField}:${index}`,
      listingId: listing.id,
      sourceUrl: listing.sourceUrl,
      sourceTitle: listing.title,
      sourceField: field.sourceField,
      chunkType: field.chunkType,
      text: field.text.trim(),
      startOffset: 0,
      endOffset: field.text.trim().length,
    }))
    .filter((snippet) => snippet.text.length > 0);
}
```

- [ ] **Step 4: Run tests to verify pass**

Run:

```bash
npm test -- documents.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add demos/document-search-property-agent/src/server/documents demos/document-search-property-agent/tests/documents.test.ts
git commit -m "Add listing document citations"
```

Expected: commit succeeds.

## Task 4: Local Embeddings and Vector Store

**Files:**
- Create: `demos/document-search-property-agent/src/server/search/embedding.ts`
- Create: `demos/document-search-property-agent/src/server/search/vectorStore.ts`
- Create: `demos/document-search-property-agent/tests/vectorStore.test.ts`

- [ ] **Step 1: Write failing vector tests**

Create `tests/vectorStore.test.ts`:

```ts
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeterministicEmbeddingProvider, cosineSimilarity } from '../src/server/search/embedding';
import { JsonVectorStore } from '../src/server/search/vectorStore';

describe('local vector store', () => {
  it('creates deterministic embeddings with positive similarity for related text', async () => {
    const provider = new DeterministicEmbeddingProvider();
    const garden = await provider.embed('family garden near station');
    const related = await provider.embed('station and garden for a family');
    const unrelated = await provider.embed('warehouse office lease');

    expect(cosineSimilarity(garden, related)).toBeGreaterThan(cosineSimilarity(garden, unrelated));
  });

  it('persists vectors to JSON', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'property-agent-'));
    const file = path.join(dir, 'vectors.json');
    const store = new JsonVectorStore(file);

    await store.upsert({ id: 'a', listingId: 'listing-a', text: 'garden home', embedding: [1, 0, 0] });
    await store.upsert({ id: 'b', listingId: 'listing-b', text: 'city flat', embedding: [0, 1, 0] });

    const hits = await store.search([1, 0, 0], 1);
    expect(hits[0].listingId).toBe('listing-a');
    expect(JSON.parse(await readFile(file, 'utf8'))).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- vectorStore.test.ts
```

Expected: FAIL because search files do not exist.

- [ ] **Step 3: Implement embeddings and vector store**

Create `src/server/search/embedding.ts`:

```ts
import OpenAI from 'openai';

export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>;
}

export class DeterministicEmbeddingProvider implements EmbeddingProvider {
  private readonly dimensions = 64;

  async embed(text: string): Promise<number[]> {
    const vector = new Array(this.dimensions).fill(0);
    for (const token of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
      let hash = 0;
      for (let i = 0; i < token.length; i += 1) hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
      vector[hash % this.dimensions] += 1;
    }
    return normalize(vector);
  }
}

export class OpenAIEmbeddingProvider implements EmbeddingProvider {
  private readonly client: OpenAI;

  constructor(apiKey = process.env.OPENAI_API_KEY) {
    if (!apiKey) throw new Error('OPENAI_API_KEY is required for OpenAI embeddings');
    this.client = new OpenAI({ apiKey });
  }

  async embed(text: string): Promise<number[]> {
    const result = await this.client.embeddings.create({
      model: 'text-embedding-3-small',
      input: text,
    });
    return result.data[0].embedding;
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let aMag = 0;
  let bMag = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    dot += a[i] * b[i];
    aMag += a[i] * a[i];
    bMag += b[i] * b[i];
  }
  if (aMag === 0 || bMag === 0) return 0;
  return dot / (Math.sqrt(aMag) * Math.sqrt(bMag));
}

function normalize(vector: number[]): number[] {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return magnitude === 0 ? vector : vector.map((value) => value / magnitude);
}
```

Create `src/server/search/vectorStore.ts`:

```ts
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
  private records: VectorRecord[] | null = null;

  constructor(private readonly filePath: string) {}

  async upsert(record: VectorRecord): Promise<void> {
    const records = await this.load();
    const index = records.findIndex((item) => item.id === record.id);
    if (index >= 0) records[index] = record;
    else records.push(record);
    await this.save(records);
  }

  async search(queryEmbedding: number[], limit: number): Promise<VectorHit[]> {
    const records = await this.load();
    return records
      .map((record) => ({ ...record, score: cosineSimilarity(queryEmbedding, record.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async all(): Promise<VectorRecord[]> {
    return [...(await this.load())];
  }

  private async load(): Promise<VectorRecord[]> {
    if (this.records) return this.records;
    try {
      this.records = JSON.parse(await readFile(this.filePath, 'utf8')) as VectorRecord[];
    } catch {
      this.records = [];
    }
    return this.records;
  }

  private async save(records: VectorRecord[]): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, `${JSON.stringify(records, null, 2)}\n`);
    this.records = records;
  }
}
```

- [ ] **Step 4: Run tests to verify pass**

Run:

```bash
npm test -- vectorStore.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add demos/document-search-property-agent/src/server/search demos/document-search-property-agent/tests/vectorStore.test.ts
git commit -m "Add local property vector store"
```

Expected: commit succeeds.

## Task 5: Constraint Extraction and Retriever

**Files:**
- Create: `demos/document-search-property-agent/src/server/search/constraints.ts`
- Create: `demos/document-search-property-agent/src/server/search/retriever.ts`
- Create: `demos/document-search-property-agent/tests/retriever.test.ts`

- [ ] **Step 1: Write failing retriever tests**

Create `tests/retriever.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Listing } from '../src/shared/types';
import { DeterministicEmbeddingProvider } from '../src/server/search/embedding';
import { retrieveListings } from '../src/server/search/retriever';

function listing(overrides: Partial<Listing>): Listing {
  return {
    id: 'base',
    source: 'zoopla',
    sourceUrl: 'https://example.com/base',
    title: 'Base listing',
    address: 'Base Street',
    location: 'London',
    region: 'London',
    postalArea: 'SW',
    price: 500000,
    minPrice: 500000,
    maxPrice: 500000,
    currency: 'GBP',
    bedrooms: 3,
    bathrooms: 1,
    sizeSqFeet: 1000,
    propertyType: 'terraced',
    tenure: 'freehold',
    agent: 'Demo Agent',
    status: 'for_sale',
    condition: 'pre-owned',
    description: 'Family home with garden near station',
    completeDescription: 'Close to schools and parks',
    featuresText: 'Garden. Parking. Near station.',
    imageUrls: ['https://example.com/home.jpg'],
    latitude: null,
    longitude: null,
    scrapedAt: '',
    searchDocument: 'Family home with garden near station close to schools',
    raw: {},
    ...overrides,
  };
}

describe('retriever', () => {
  it('applies price and bedroom filters before ranking', async () => {
    const results = await retrieveListings({
      query: '3 bed family home under 550k with garden near station',
      listings: [
        listing({ id: 'match', price: 525000, bedrooms: 3 }),
        listing({ id: 'too-expensive', price: 700000, bedrooms: 4 }),
        listing({ id: 'too-small', price: 400000, bedrooms: 2 }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 3,
    });

    expect(results.map((result) => result.listing.id)).toEqual(['match']);
    expect(results[0].matchType).toBe('exact');
  });

  it('returns labelled relaxed alternatives when exact matches are too sparse', async () => {
    const results = await retrieveListings({
      query: '4 bed family home under 500k with garden near station',
      listings: [
        listing({ id: 'over-budget', price: 540000, bedrooms: 4 }),
        listing({ id: 'fewer-beds', price: 490000, bedrooms: 3 }),
      ],
      embeddingProvider: new DeterministicEmbeddingProvider(),
      limit: 3,
    });

    expect(results).toHaveLength(2);
    expect(results.every((result) => result.matchType === 'relaxed')).toBe(true);
    expect(results.flatMap((result) => result.relaxedConstraints)).toContain('price');
    expect(results.flatMap((result) => result.relaxedConstraints)).toContain('bedrooms');
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- retriever.test.ts
```

Expected: FAIL because constraint and retriever files do not exist.

- [ ] **Step 3: Implement constraints and retrieval**

Create `src/server/search/constraints.ts`:

```ts
export interface SearchConstraints {
  maxPrice: number | null;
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

export function extractConstraints(query: string): SearchConstraints {
  const lower = query.toLowerCase();
  return {
    maxPrice: extractMaxPrice(lower),
    minBedrooms: extractRoomCount(lower, /(\d+|one|two|three|four|five|six)\s*(bed|bedroom)/),
    minBathrooms: extractRoomCount(lower, /(\d+|one|two|three|four|five|six)\s*(bath|bathroom)/),
    propertyType: extractPropertyType(lower),
    location: extractLocation(lower),
  };
}

function extractMaxPrice(text: string): number | null {
  const match = text.match(/(?:under|below|up to|max(?:imum)?|budget)\s*£?\s*(\d+(?:\.\d+)?)\s*(k|m)?/);
  if (!match) return null;
  const value = Number(match[1]);
  const suffix = match[2];
  if (suffix === 'm') return Math.round(value * 1_000_000);
  if (suffix === 'k' || value < 2000) return Math.round(value * 1000);
  return Math.round(value);
}

function extractRoomCount(text: string, pattern: RegExp): number | null {
  const match = text.match(pattern);
  if (!match) return null;
  return numberWords[match[1]] ?? Number(match[1]);
}

function extractPropertyType(text: string): string | null {
  for (const type of ['flat', 'apartment', 'terraced', 'detached', 'semi-detached', 'bungalow', 'cottage']) {
    if (text.includes(type)) return type === 'apartment' ? 'flat' : type;
  }
  return null;
}

function extractLocation(text: string): string | null {
  const match = text.match(/\b(?:in|near|around)\s+([a-z][a-z\s-]{2,30})(?:,|\.| with| under| near|$)/);
  return match ? match[1].trim() : null;
}
```

Create `src/server/search/retriever.ts`:

```ts
import type { Citation, Listing, RetrievedListing } from '../../shared/types';
import { buildListingSnippets } from '../documents/buildDocument';
import type { EmbeddingProvider } from './embedding';
import { cosineSimilarity } from './embedding';
import { extractConstraints, type SearchConstraints } from './constraints';

interface RetrieveInput {
  query: string;
  listings: Listing[];
  embeddingProvider: EmbeddingProvider;
  limit: number;
}

export async function retrieveListings(input: RetrieveInput): Promise<RetrievedListing[]> {
  const constraints = extractConstraints(input.query);
  const queryEmbedding = await input.embeddingProvider.embed(input.query);
  const exact = await rankListings(input.listings, constraints, [], input.query, queryEmbedding, input.embeddingProvider);
  if (exact.length >= Math.min(3, input.limit)) return exact.slice(0, input.limit);

  const relaxed = await buildRelaxedAlternatives(input, constraints, queryEmbedding);
  return [...exact, ...relaxed]
    .filter((result, index, all) => all.findIndex((item) => item.listing.id === result.listing.id) === index)
    .slice(0, input.limit);
}

async function buildRelaxedAlternatives(
  input: RetrieveInput,
  constraints: SearchConstraints,
  queryEmbedding: number[],
): Promise<RetrievedListing[]> {
  const relaxOrder: Array<keyof SearchConstraints> = ['propertyType', 'location', 'minBedrooms', 'maxPrice'];
  const results: RetrievedListing[] = [];
  for (const key of relaxOrder) {
    if (constraints[key] === null) continue;
    const relaxedConstraints = { ...constraints, [key]: null };
    const ranked = await rankListings(input.listings, relaxedConstraints, [labelFor(key)], input.query, queryEmbedding, input.embeddingProvider);
    results.push(...ranked);
    if (results.length >= input.limit) break;
  }
  return results;
}

async function rankListings(
  listings: Listing[],
  constraints: SearchConstraints,
  relaxedConstraints: string[],
  query: string,
  queryEmbedding: number[],
  embeddingProvider: EmbeddingProvider,
): Promise<RetrievedListing[]> {
  const filtered = listings.filter((listing) => passesConstraints(listing, constraints));
  const ranked = await Promise.all(
    filtered.map(async (listing) => {
      const embedding = await embeddingProvider.embed(listing.searchDocument || listing.description || listing.title);
      const semanticScore = cosineSimilarity(queryEmbedding, embedding);
      const boost = structuredBoost(query, listing);
      const citations = bestCitations(listing, query);
      return {
        listing,
        score: semanticScore + boost,
        matchType: relaxedConstraints.length > 0 ? 'relaxed' : 'exact',
        relaxedConstraints,
        citations,
      } satisfies RetrievedListing;
    }),
  );
  return ranked.sort((a, b) => b.score - a.score);
}

function passesConstraints(listing: Listing, constraints: SearchConstraints): boolean {
  if (constraints.maxPrice !== null && listing.price !== null && listing.price > constraints.maxPrice) return false;
  if (constraints.minBedrooms !== null && listing.bedrooms !== null && listing.bedrooms < constraints.minBedrooms) return false;
  if (constraints.minBathrooms !== null && listing.bathrooms !== null && listing.bathrooms < constraints.minBathrooms) return false;
  if (constraints.propertyType && !listing.propertyType.toLowerCase().includes(constraints.propertyType)) return false;
  if (constraints.location) {
    const haystack = `${listing.location} ${listing.region} ${listing.postalArea} ${listing.address}`.toLowerCase();
    if (!haystack.includes(constraints.location.toLowerCase())) return false;
  }
  return true;
}

function structuredBoost(query: string, listing: Listing): number {
  const lower = query.toLowerCase();
  const text = `${listing.featuresText} ${listing.description} ${listing.completeDescription}`.toLowerCase();
  let boost = 0;
  for (const phrase of ['garden', 'parking', 'station', 'school', 'low maintenance', 'freehold']) {
    if (lower.includes(phrase) && text.includes(phrase)) boost += 0.08;
  }
  return boost;
}

function bestCitations(listing: Listing, query: string): Citation[] {
  const tokens = new Set(query.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  return buildListingSnippets(listing)
    .map((snippet) => ({
      snippet,
      overlap: (snippet.text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((token) => tokens.has(token)).length,
    }))
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 2)
    .map((item) => item.snippet);
}

function labelFor(key: keyof SearchConstraints): string {
  if (key === 'maxPrice') return 'price';
  if (key === 'minBedrooms') return 'bedrooms';
  if (key === 'minBathrooms') return 'bathrooms';
  if (key === 'propertyType') return 'property type';
  return 'location';
}
```

- [ ] **Step 4: Run tests to verify pass**

Run:

```bash
npm test -- retriever.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add demos/document-search-property-agent/src/server/search demos/document-search-property-agent/tests/retriever.test.ts
git commit -m "Add property retrieval logic"
```

Expected: commit succeeds.

## Task 6: Answer Agent and Citation Enforcement

**Files:**
- Create: `demos/document-search-property-agent/src/server/agent/agent.ts`
- Create: `demos/document-search-property-agent/tests/agent.test.ts`

- [ ] **Step 1: Write failing agent tests**

Create `tests/agent.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { RetrievedListing } from '../src/shared/types';
import { buildAgentResponse, validateAgentResponse } from '../src/server/agent/agent';

const retrieved: RetrievedListing[] = [
  {
    listing: {
      id: 'listing-1',
      source: 'zoopla',
      sourceUrl: 'https://example.com/listing-1',
      title: 'Family terrace near station',
      address: 'Station Road',
      location: 'London',
      region: 'London',
      postalArea: 'SW',
      price: 525000,
      minPrice: 525000,
      maxPrice: 525000,
      currency: 'GBP',
      bedrooms: 3,
      bathrooms: 2,
      sizeSqFeet: 1100,
      propertyType: 'terraced',
      tenure: 'freehold',
      agent: 'Demo Agent',
      status: 'for_sale',
      condition: 'pre-owned',
      description: 'Family terrace near station.',
      completeDescription: 'Garden and nearby schools.',
      featuresText: 'Garden. Parking. Near station.',
      imageUrls: ['https://example.com/one.jpg'],
      latitude: null,
      longitude: null,
      scrapedAt: '',
      searchDocument: '',
      raw: {},
    },
    score: 0.9,
    matchType: 'exact',
    relaxedConstraints: [],
    citations: [
      {
        snippetId: 'listing-1:featuresText:2',
        listingId: 'listing-1',
        sourceUrl: 'https://example.com/listing-1',
        sourceTitle: 'Family terrace near station',
        sourceField: 'featuresText',
        chunkType: 'features',
        text: 'Garden. Parking. Near station.',
        startOffset: 0,
        endOffset: 31,
      },
    ],
  },
];

describe('answer agent', () => {
  it('builds a deterministic cited response from retrieved listings', async () => {
    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: false,
    });

    expect(response.needsFollowUp).toBe(false);
    expect(response.recommendations[0].listingId).toBe('listing-1');
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
  });

  it('rejects recommendations without valid citations', () => {
    expect(() =>
      validateAgentResponse(
        {
          message: 'Try this one.',
          needsFollowUp: false,
          followUpQuestion: null,
          recommendations: [{ listingId: 'listing-1', matchReason: 'Fits.', tradeOffs: [], citationIds: ['missing'] }],
          suggestedActions: ['Request a viewing'],
        },
        retrieved,
      ),
    ).toThrow('Invalid citation');
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- agent.test.ts
```

Expected: FAIL because `agent.ts` does not exist.

- [ ] **Step 3: Implement deterministic agent and validation**

Create `src/server/agent/agent.ts`:

```ts
import OpenAI from 'openai';
import type { AgentResponse, RetrievedListing } from '../../shared/types';

interface AgentInput {
  message: string;
  retrieved: RetrievedListing[];
  useOpenAI: boolean;
}

export async function buildAgentResponse(input: AgentInput): Promise<AgentResponse> {
  if (input.retrieved.length === 0) {
    return {
      message: 'I could not find a close match in the current listings. Try widening the budget, location, or bedroom requirement.',
      needsFollowUp: true,
      followUpQuestion: 'Which matters most: budget, location, or number of bedrooms?',
      recommendations: [],
      suggestedActions: ['Broaden search'],
    };
  }

  if (input.useOpenAI) {
    return validateAgentResponse(await buildOpenAIResponse(input), input.retrieved);
  }

  return validateAgentResponse(buildDeterministicResponse(input.retrieved), input.retrieved);
}

export function validateAgentResponse(response: AgentResponse, retrieved: RetrievedListing[]): AgentResponse {
  const validListingIds = new Set(retrieved.map((item) => item.listing.id));
  const validCitationIds = new Set(retrieved.flatMap((item) => item.citations.map((citation) => citation.snippetId)));

  for (const recommendation of response.recommendations) {
    if (!validListingIds.has(recommendation.listingId)) throw new Error(`Invalid listing: ${recommendation.listingId}`);
    if (recommendation.citationIds.length === 0) throw new Error(`Missing citation: ${recommendation.listingId}`);
    for (const citationId of recommendation.citationIds) {
      if (!validCitationIds.has(citationId)) throw new Error(`Invalid citation: ${citationId}`);
    }
  }

  return response;
}

function buildDeterministicResponse(retrieved: RetrievedListing[]): AgentResponse {
  const recommendations = retrieved.slice(0, 5).map((item) => ({
    listingId: item.listing.id,
    matchReason: `${item.listing.title} is a strong match for the brief based on its listing details.`,
    tradeOffs: item.matchType === 'relaxed' ? [`Relaxed: ${item.relaxedConstraints.join(', ')}`] : [],
    citationIds: item.citations.map((citation) => citation.snippetId),
  }));

  return {
    message: 'I found a shortlist from the indexed listings. Each recommendation is grounded in the source snippets shown in the evidence panel.',
    needsFollowUp: false,
    followUpQuestion: null,
    recommendations,
    suggestedActions: ['Compare shortlist', 'Request a viewing'],
  };
}

async function buildOpenAIResponse(input: AgentInput): Promise<AgentResponse> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return buildDeterministicResponse(input.retrieved);

  const client = new OpenAI({ apiKey });
  const context = input.retrieved.map((item) => ({
    listing: {
      id: item.listing.id,
      title: item.listing.title,
      price: item.listing.price,
      location: item.listing.location,
      bedrooms: item.listing.bedrooms,
      bathrooms: item.listing.bathrooms,
      matchType: item.matchType,
      relaxedConstraints: item.relaxedConstraints,
    },
    citations: item.citations,
  }));

  const completion = await client.chat.completions.create({
    model: 'gpt-4.1-mini',
    messages: [
      {
        role: 'system',
        content:
          'You are a buyer-facing estate agency assistant. Return only JSON matching this shape: { "message": string, "needsFollowUp": boolean, "followUpQuestion": string|null, "recommendations": [{ "listingId": string, "matchReason": string, "tradeOffs": string[], "citationIds": string[] }], "suggestedActions": string[] }. Only cite citation IDs provided in context. Do not book viewings or invent facts.',
      },
      {
        role: 'user',
        content: JSON.stringify({ buyerMessage: input.message, context }),
      },
    ],
    response_format: { type: 'json_object' },
  });

  return JSON.parse(completion.choices[0].message.content ?? '{}') as AgentResponse;
}
```

- [ ] **Step 4: Run tests to verify pass**

Run:

```bash
npm test -- agent.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add demos/document-search-property-agent/src/server/agent demos/document-search-property-agent/tests/agent.test.ts
git commit -m "Add cited property answer agent"
```

Expected: commit succeeds.

## Task 7: API, Lead Storage, and Fixture Index

**Files:**
- Create: `demos/document-search-property-agent/src/server/storage/leads.ts`
- Create: `demos/document-search-property-agent/src/server/app.ts`
- Modify: `demos/document-search-property-agent/src/server/dev.ts`
- Create: `demos/document-search-property-agent/tests/api.test.ts`

- [ ] **Step 1: Write failing API tests**

Create `tests/api.test.ts`:

```ts
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app';

describe('property agent API', () => {
  it('returns a cited chat response', async () => {
    const app = createApp({ useOpenAI: false });
    const response = await request(app)
      .post('/api/chat')
      .send({ message: 'Need a 3 bed under 550k with garden near station' })
      .expect(200);

    expect(response.body.sessionId).toBeTruthy();
    expect(response.body.response.recommendations.length).toBeGreaterThan(0);
    expect(response.body.listings[0].citations.length).toBeGreaterThan(0);
  });

  it('stores local demo leads', async () => {
    const app = createApp({ useOpenAI: false });
    const response = await request(app)
      .post('/api/leads')
      .send({
        name: 'Ada Buyer',
        email: 'ada@example.com',
        phone: '',
        preferredViewingTime: 'Friday afternoon',
        listingIds: ['fixture-family-home'],
        buyerBrief: 'Need a family home',
        chatSessionId: 'session-1',
      })
      .expect(200);

    expect(response.body.lead.name).toBe('Ada Buyer');
    expect(response.body.notice).toContain('local demo');
  });
});
```

- [ ] **Step 2: Install API test dependency**

Run:

```bash
npm install -D supertest @types/supertest
```

Expected: packages install successfully.

- [ ] **Step 3: Run tests to verify failure**

Run:

```bash
npm test -- api.test.ts
```

Expected: FAIL because `app.ts` and `leads.ts` do not exist.

- [ ] **Step 4: Implement API and local fixture listings**

Create `src/server/storage/leads.ts`:

```ts
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { Lead } from '../../shared/types';

export class LeadStore {
  constructor(private readonly filePath = 'data/generated/leads.jsonl') {}

  async add(input: Omit<Lead, 'id' | 'createdAt'>): Promise<Lead> {
    const lead: Lead = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      ...input,
    };
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, `${JSON.stringify(lead)}\n`);
    return lead;
  }
}
```

Create `src/server/app.ts`:

```ts
import express from 'express';
import type { Listing } from '../shared/types';
import { buildAgentResponse } from './agent/agent';
import { DeterministicEmbeddingProvider } from './search/embedding';
import { retrieveListings } from './search/retriever';
import { LeadStore } from './storage/leads';

interface AppOptions {
  useOpenAI: boolean;
  listings?: Listing[];
}

export function createApp(options: AppOptions) {
  const app = express();
  const embeddingProvider = new DeterministicEmbeddingProvider();
  const listings = options.listings ?? fixtureListings();
  const leadStore = new LeadStore();

  app.use(express.json());

  app.post('/api/chat', async (req, res, next) => {
    try {
      const message = String(req.body.message ?? '').trim();
      if (!message) return res.status(400).json({ error: 'message is required' });
      const retrieved = await retrieveListings({ query: message, listings, embeddingProvider, limit: 5 });
      const response = await buildAgentResponse({ message, retrieved, useOpenAI: options.useOpenAI });
      return res.json({ sessionId: req.body.sessionId || crypto.randomUUID(), response, listings: retrieved });
    } catch (error) {
      return next(error);
    }
  });

  app.get('/api/listings/:id', (req, res) => {
    const listing = listings.find((item) => item.id === req.params.id);
    if (!listing) return res.status(404).json({ error: 'listing not found' });
    return res.json({ listing });
  });

  app.post('/api/leads', async (req, res, next) => {
    try {
      const lead = await leadStore.add({
        name: String(req.body.name ?? ''),
        email: String(req.body.email ?? ''),
        phone: String(req.body.phone ?? ''),
        preferredViewingTime: String(req.body.preferredViewingTime ?? ''),
        listingIds: Array.isArray(req.body.listingIds) ? req.body.listingIds.map(String) : [],
        buyerBrief: String(req.body.buyerBrief ?? ''),
        chatSessionId: String(req.body.chatSessionId ?? ''),
      });
      return res.json({ lead, notice: 'Captured in local demo storage only. No viewing request was sent.' });
    } catch (error) {
      return next(error);
    }
  });

  return app;
}

function fixtureListings(): Listing[] {
  return [
    {
      id: 'fixture-family-home',
      source: 'zoopla',
      sourceUrl: 'https://example.com/family-home',
      title: '3 bed terrace near station with garden',
      address: 'Station Road, London SW',
      location: 'London',
      region: 'London',
      postalArea: 'SW',
      price: 525000,
      minPrice: 525000,
      maxPrice: 525000,
      currency: 'GBP',
      bedrooms: 3,
      bathrooms: 2,
      sizeSqFeet: 1080,
      propertyType: 'terraced',
      tenure: 'freehold',
      agent: 'Pare Estates',
      status: 'for_sale',
      condition: 'pre-owned',
      description: 'A practical family home close to the station.',
      completeDescription: 'Includes a private garden, parking, and several nearby schools.',
      featuresText: 'Garden. Parking. Near station. Family home.',
      imageUrls: ['https://images.unsplash.com/photo-1568605114967-8130f3a36994'],
      latitude: 51.47,
      longitude: -0.2,
      scrapedAt: '',
      searchDocument: '3 bed family home under 550k with garden parking near station schools',
      raw: {},
    },
  ];
}
```

Modify `src/server/dev.ts`:

```ts
import { createApp } from './app';

const port = 4174;
createApp({ useOpenAI: Boolean(process.env.OPENAI_API_KEY) }).listen(port, '127.0.0.1', () => {
  console.log(`Property agent API running on http://127.0.0.1:${port}`);
});
```

- [ ] **Step 5: Run tests to verify pass**

Run:

```bash
npm test -- api.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

Run:

```bash
git add demos/document-search-property-agent
git commit -m "Add property agent API"
```

Expected: commit succeeds.

## Task 8: Dashboard UI

**Files:**
- Modify: `demos/document-search-property-agent/src/client/App.tsx`
- Create: `demos/document-search-property-agent/src/client/components/ChatPanel.tsx`
- Create: `demos/document-search-property-agent/src/client/components/PropertyShortlist.tsx`
- Create: `demos/document-search-property-agent/src/client/components/EvidenceDrawer.tsx`
- Create: `demos/document-search-property-agent/src/client/components/LeadCapture.tsx`
- Modify: `demos/document-search-property-agent/src/client/styles.css`
- Create: `demos/document-search-property-agent/tests/dashboard.test.tsx`

- [ ] **Step 1: Write failing dashboard tests**

Create `tests/dashboard.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/client/App';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('dashboard', () => {
  it('submits a chat message and renders recommendations', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sessionId: 'session-1',
          response: {
            message: 'I found a shortlist.',
            needsFollowUp: false,
            followUpQuestion: null,
            recommendations: [
              {
                listingId: 'listing-1',
                matchReason: 'Matches your garden and station brief.',
                tradeOffs: [],
                citationIds: ['listing-1:featuresText:0'],
              },
            ],
            suggestedActions: ['Request a viewing'],
          },
          listings: [
            {
              listing: {
                id: 'listing-1',
                title: '3 bed terrace near station',
                price: 525000,
                currency: 'GBP',
                location: 'London',
                bedrooms: 3,
                bathrooms: 2,
                propertyType: 'terraced',
                imageUrls: ['https://example.com/home.jpg'],
                sourceUrl: 'https://example.com/listing-1',
              },
              citations: [
                {
                  snippetId: 'listing-1:featuresText:0',
                  text: 'Garden. Parking. Near station.',
                  sourceField: 'featuresText',
                  sourceUrl: 'https://example.com/listing-1',
                  sourceTitle: '3 bed terrace near station',
                },
              ],
              matchType: 'exact',
              relaxedConstraints: [],
              score: 0.9,
            },
          ],
        }),
        { headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<App />);
    await userEvent.type(screen.getByLabelText('Buyer brief'), 'Need a family home near station');
    await userEvent.click(screen.getByRole('button', { name: 'Ask agent' }));

    expect(await screen.findByText('I found a shortlist.')).toBeInTheDocument();
    expect(screen.getByText('3 bed terrace near station')).toBeInTheDocument();
    expect(screen.getByText('Garden. Parking. Near station.')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- dashboard.test.tsx
```

Expected: FAIL because the dashboard still renders only the scaffold hero.

- [ ] **Step 3: Implement dashboard components**

Implement a concise version first. Keep all displayed text purposeful and avoid instructional filler.

`src/client/App.tsx`:

```tsx
import { useState } from 'react';
import type { ChatApiResponse } from '../shared/types';
import { ChatPanel } from './components/ChatPanel';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { LeadCapture } from './components/LeadCapture';
import { PropertyShortlist } from './components/PropertyShortlist';

export function App() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [brief, setBrief] = useState('');
  const [response, setResponse] = useState<ChatApiResponse | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(message: string) {
    setLoading(true);
    const result = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, message }),
    });
    const body = (await result.json()) as ChatApiResponse;
    setSessionId(body.sessionId);
    setBrief(message);
    setResponse(body);
    setLoading(false);
  }

  return (
    <main className="dashboard">
      <ChatPanel loading={loading} response={response?.response ?? null} onSubmit={submit} />
      <aside className="side-panel">
        <PropertyShortlist listings={response?.listings ?? []} recommendations={response?.response.recommendations ?? []} />
        <EvidenceDrawer listings={response?.listings ?? []} />
        <LeadCapture sessionId={sessionId ?? ''} buyerBrief={brief} listingIds={(response?.response.recommendations ?? []).map((item) => item.listingId)} />
      </aside>
    </main>
  );
}
```

`src/client/components/ChatPanel.tsx`:

```tsx
import { useState } from 'react';
import type { AgentResponse } from '../../shared/types';

interface Props {
  loading: boolean;
  response: AgentResponse | null;
  onSubmit: (message: string) => Promise<void>;
}

export function ChatPanel({ loading, response, onSubmit }: Props) {
  const [message, setMessage] = useState('I need a 3 bed family home under £550k with a garden, near a station.');

  return (
    <section className="chat-panel">
      <p className="eyebrow">Pare Studio Demo</p>
      <h1>Property search agent</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit(message);
        }}
      >
        <label htmlFor="buyer-brief">Buyer brief</label>
        <textarea id="buyer-brief" value={message} onChange={(event) => setMessage(event.target.value)} />
        <button type="submit" disabled={loading}>{loading ? 'Searching...' : 'Ask agent'}</button>
      </form>
      {response && (
        <div className="agent-message">
          <p>{response.message}</p>
          {response.followUpQuestion && <p>{response.followUpQuestion}</p>}
        </div>
      )}
    </section>
  );
}
```

`src/client/components/PropertyShortlist.tsx`:

```tsx
import type { AgentRecommendation, RetrievedListing } from '../../shared/types';

interface Props {
  listings: RetrievedListing[];
  recommendations: AgentRecommendation[];
}

export function PropertyShortlist({ listings, recommendations }: Props) {
  return (
    <section className="shortlist">
      <h2>Shortlist</h2>
      {recommendations.map((recommendation) => {
        const retrieved = listings.find((item) => item.listing.id === recommendation.listingId);
        if (!retrieved) return null;
        const listing = retrieved.listing;
        return (
          <article className="property-card" key={listing.id}>
            {listing.imageUrls[0] && <img src={listing.imageUrls[0]} alt="" />}
            <div>
              <p className="price">{listing.currency} {listing.price?.toLocaleString('en-GB')}</p>
              <h3>{listing.title}</h3>
              <p>{listing.location} · {listing.bedrooms} beds · {listing.bathrooms} baths · {listing.propertyType}</p>
              <p>{recommendation.matchReason}</p>
              {retrieved.matchType === 'relaxed' && <p className="relaxed">Closest alternative: {retrieved.relaxedConstraints.join(', ')}</p>}
            </div>
          </article>
        );
      })}
    </section>
  );
}
```

`src/client/components/EvidenceDrawer.tsx`:

```tsx
import type { RetrievedListing } from '../../shared/types';

interface Props {
  listings: RetrievedListing[];
}

export function EvidenceDrawer({ listings }: Props) {
  return (
    <section className="evidence">
      <h2>Evidence</h2>
      {listings.flatMap((item) =>
        item.citations.map((citation) => (
          <blockquote key={citation.snippetId}>
            <p>{citation.text}</p>
            <cite>{citation.sourceTitle} · {citation.sourceField}</cite>
          </blockquote>
        )),
      )}
    </section>
  );
}
```

`src/client/components/LeadCapture.tsx`:

```tsx
interface Props {
  sessionId: string;
  buyerBrief: string;
  listingIds: string[];
}

export function LeadCapture({ sessionId, buyerBrief, listingIds }: Props) {
  return (
    <section className="lead-capture">
      <h2>Viewing interest</h2>
      <p>This is local demo capture only. No viewing request is sent.</p>
      <form>
        <input name="name" placeholder="Name" />
        <input name="email" placeholder="Email" />
        <input name="phone" placeholder="Phone" />
        <input name="preferredViewingTime" placeholder="Preferred time" />
        <input type="hidden" name="sessionId" value={sessionId} readOnly />
        <input type="hidden" name="buyerBrief" value={buyerBrief} readOnly />
        <input type="hidden" name="listingIds" value={listingIds.join(',')} readOnly />
        <button type="button">Capture locally</button>
      </form>
    </section>
  );
}
```

Replace `src/client/styles.css` with responsive dashboard styling:

```css
:root {
  color: #17202a;
  background: #f4efe7;
  font-family: "Avenir Next", "Segoe UI", sans-serif;
}

body { margin: 0; }

.dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(360px, 520px);
  min-height: 100vh;
}

.chat-panel {
  padding: 48px;
}

.eyebrow {
  color: #9a5d3a;
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

h1 {
  font-family: Georgia, serif;
  font-size: clamp(3rem, 7vw, 6.5rem);
  line-height: 0.92;
  margin: 0 0 32px;
}

label {
  display: block;
  font-weight: 700;
  margin-bottom: 8px;
}

textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 160px;
  border: 1px solid #d8c8b8;
  border-radius: 8px;
  padding: 18px;
  font: inherit;
  resize: vertical;
}

button {
  margin-top: 12px;
  border: 0;
  border-radius: 8px;
  background: #17202a;
  color: white;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  padding: 12px 18px;
}

.agent-message {
  margin-top: 28px;
  max-width: 760px;
  color: #404b57;
  font-size: 1.1rem;
  line-height: 1.6;
}

.side-panel {
  background: #fffaf4;
  border-left: 1px solid #e5d8ca;
  display: grid;
  gap: 24px;
  align-content: start;
  padding: 28px;
}

.property-card {
  background: white;
  border: 1px solid #eaded2;
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 14px;
}

.property-card img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  display: block;
}

.property-card div {
  padding: 16px;
}

.price {
  color: #9a5d3a;
  font-weight: 800;
  margin: 0;
}

.relaxed {
  color: #806142;
  font-size: 0.9rem;
}

blockquote {
  border-left: 3px solid #9a5d3a;
  margin: 0 0 12px;
  padding-left: 12px;
}

cite {
  color: #6d7780;
  font-size: 0.82rem;
}

.lead-capture input {
  box-sizing: border-box;
  display: block;
  width: 100%;
  margin: 8px 0;
  border: 1px solid #d8c8b8;
  border-radius: 6px;
  padding: 10px;
}

@media (max-width: 860px) {
  .dashboard {
    display: block;
  }

  .chat-panel,
  .side-panel {
    padding: 24px;
  }

  .side-panel {
    border-left: 0;
    border-top: 1px solid #e5d8ca;
  }
}
```

- [ ] **Step 4: Run tests to verify pass**

Run:

```bash
npm test -- dashboard.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add demos/document-search-property-agent/src/client demos/document-search-property-agent/tests/dashboard.test.tsx
git commit -m "Add property agent dashboard"
```

Expected: commit succeeds.

## Task 9: Final Verification and Run Instructions

**Files:**
- Create: `demos/document-search-property-agent/README.md`
- Modify if needed: files touched by failing verification only.

- [ ] **Step 1: Add README**

Create `README.md`:

```md
# Document Search Property Agent Demo

Buyer-facing property search assistant for the Pare Studio document-search feasibility work.

## Run

Install dependencies:

```bash
npm install
```

Start the API:

```bash
npm run server
```

Start the dashboard in another terminal:

```bash
npm run dev
```

Open `http://127.0.0.1:5174`.

## Test

```bash
npm test
npm run build
```

## Data

The first provider target is CrawlFeeds Zoopla UK. Fixture data lives in `data/fixtures/`. Generated leads and vector caches belong in `data/generated/` and should not contain real personal data.

## Demo Boundary

The lead form stores local demo records only. It does not send a viewing request, email an agent, or update a CRM.
```

- [ ] **Step 2: Run full test suite**

Run:

```bash
npm test
```

Expected: all Vitest tests pass.

- [ ] **Step 3: Run production build**

Run:

```bash
npm run build
```

Expected: TypeScript and Vite build pass.

- [ ] **Step 4: Start local API**

Run:

```bash
npm run server
```

Expected: server logs `Property agent API running on http://127.0.0.1:4174`.

- [ ] **Step 5: Start local dashboard**

Run in a second terminal:

```bash
npm run dev
```

Expected: Vite serves the dashboard at `http://127.0.0.1:5174`.

- [ ] **Step 6: Manual smoke test**

Open `http://127.0.0.1:5174` and ask:

```text
I need a 3 bed family home under £550k with a garden, near a station.
```

Expected:

- agent returns a shortlist
- property card renders an image
- evidence section shows cited snippets
- lead capture panel says it is local demo capture only

- [ ] **Step 7: Commit**

Run:

```bash
git add demos/document-search-property-agent
git commit -m "Document property agent demo"
```

Expected: commit succeeds.

## Self-Review Notes

- Spec coverage: provider adapters, listing normalisation, citation snippets, local retrieval, relaxed alternatives, answer validation, dashboard, evidence drawer, local lead capture, tests, and run instructions are all covered.
- Type consistency: the plan uses `Listing`, `Citation`, `RetrievedListing`, `AgentResponse`, `ChatApiResponse`, and `Lead` from `src/shared/types.ts` throughout.
- Execution risk: dependency installation requires network access. If `npm install` fails due to restricted network, rerun with escalation and explain that dependencies are required for the standalone demo package.
