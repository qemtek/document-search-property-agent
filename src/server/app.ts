import { randomUUID } from 'node:crypto';
import express from 'express';
import type { Listing } from '../shared/types';
import { buildAgentResponse } from './agent/agent';
import { buildListingDocument } from './documents/buildDocument';
import { DEFAULT_GENERATED_DATA_DIR, loadIndexedListings } from './indexing/indexer';
import { DeterministicEmbeddingProvider } from './search/embedding';
import { retrieveListings } from './search/retriever';
import { LeadStore } from './storage/leads';

export interface AppOptions {
  useOpenAI: boolean;
  listings?: Listing[];
  leadStore?: LeadStore;
}

export function createApp(options: AppOptions) {
  const app = express();
  const listings = options.listings ?? fixtureListings();
  const listingIds = new Set(listings.map((listing) => listing.id));
  const embeddingProvider = new DeterministicEmbeddingProvider();
  const leadStore = options.leadStore ?? new LeadStore();

  app.use(express.json());

  app.post('/api/chat', async (req, res, next) => {
    try {
      const message = String(req.body?.message ?? '').trim();
      if (!message) return res.status(400).json({ error: 'message is required' });

      const retrieved = await retrieveListings({
        query: message,
        listings,
        embeddingProvider,
        limit: 5,
      });
      const response = await buildAgentResponse({
        message,
        retrieved,
        useOpenAI: options.useOpenAI,
      });

      return res.json({
        sessionId: String(req.body?.sessionId || randomUUID()),
        response,
        listings: retrieved,
      });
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
      const leadInput = {
        name: String(req.body?.name ?? ''),
        email: String(req.body?.email ?? ''),
        phone: String(req.body?.phone ?? ''),
        preferredViewingTime: String(req.body?.preferredViewingTime ?? ''),
        listingIds: Array.isArray(req.body?.listingIds) ? req.body.listingIds.map(String) : [],
        buyerBrief: String(req.body?.buyerBrief ?? ''),
        chatSessionId: String(req.body?.chatSessionId ?? ''),
      };
      const validationError = validateLeadInput(leadInput, listingIds);
      if (validationError) return res.status(400).json({ error: validationError });

      const lead = await leadStore.add(leadInput);

      return res.json({
        lead,
        notice: 'Captured in local demo storage only. No viewing request was sent.',
      });
    } catch (error) {
      return next(error);
    }
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (isJsonParseError(error)) return res.status(400).json({ error: 'Malformed JSON request body' });

    console.error(error);
    return res.status(500).json({ error: 'internal server error' });
  });

  return app;
}

export async function loadServerListings(outputDir = DEFAULT_GENERATED_DATA_DIR): Promise<Listing[]> {
  const indexedListings = await loadIndexedListings(outputDir);
  return indexedListings.length > 0 ? indexedListings : fixtureListings();
}

type LeadInput = Parameters<LeadStore['add']>[0];

function validateLeadInput(input: LeadInput, knownListingIds: Set<string>): string | null {
  const errors: string[] = [];
  const listingIds = input.listingIds.map((id) => id.trim()).filter(Boolean);

  if (!input.name.trim()) errors.push('name is required');
  if (!input.email.trim() && !input.phone.trim()) errors.push('contact method is required');
  if (!input.preferredViewingTime.trim()) errors.push('preferredViewingTime is required');
  if (listingIds.length === 0) errors.push('listingIds must include at least one listing');
  if (!input.buyerBrief.trim()) errors.push('buyerBrief is required');
  if (!input.chatSessionId.trim()) errors.push('chatSessionId is required');

  const unknownListingIds = listingIds.filter((id) => !knownListingIds.has(id));
  if (unknownListingIds.length > 0) errors.push(`Unknown listingIds: ${unknownListingIds.join(', ')}`);

  return errors.length > 0 ? errors.join('; ') : null;
}

function isJsonParseError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    (error as { type?: unknown }).type === 'entity.parse.failed'
  );
}

export function fixtureListings(): Listing[] {
  return [
    listingFixture({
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
      bedrooms: 3,
      bathrooms: 2,
      sizeSqFeet: 1080,
      propertyType: 'terraced',
      tenure: 'freehold',
      description: 'A practical family home close to the station.',
      completeDescription: 'Includes a private garden, parking, and several nearby schools.',
      featuresText: 'Garden. Parking. Near station. Family home.',
      imageUrls: ['https://images.unsplash.com/photo-1568605114967-8130f3a36994'],
      latitude: 51.47,
      longitude: -0.2,
    }),
    listingFixture({
      id: 'fixture-fulham-flat',
      source: 'trulia',
      sourceUrl: 'https://example.com/fulham-flat',
      title: '2 bed flat in Fulham with balcony',
      address: 'Fulham Road, London SW6',
      location: 'Fulham',
      region: 'London',
      postalArea: 'SW6',
      price: 725000,
      minPrice: 725000,
      maxPrice: 725000,
      bedrooms: 2,
      bathrooms: 2,
      sizeSqFeet: 820,
      propertyType: 'flat',
      tenure: 'leasehold',
      description: 'Bright apartment near shops and transport links.',
      completeDescription: 'Two bathrooms, open-plan living, and a private balcony.',
      featuresText: 'Balcony. Two bathrooms. Close to transport. Lift access.',
      imageUrls: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688'],
      latitude: 51.48,
      longitude: -0.2,
    }),
  ];
}

function listingFixture(overrides: Partial<Listing> & Pick<Listing, 'id' | 'title' | 'sourceUrl'>): Listing {
  const listing: Listing = {
    id: overrides.id,
    source: overrides.source ?? 'zoopla',
    sourceUrl: overrides.sourceUrl,
    title: overrides.title,
    address: overrides.address ?? '',
    location: overrides.location ?? 'London',
    region: overrides.region ?? 'London',
    postalArea: overrides.postalArea ?? '',
    price: overrides.price ?? null,
    minPrice: overrides.minPrice ?? overrides.price ?? null,
    maxPrice: overrides.maxPrice ?? overrides.price ?? null,
    currency: overrides.currency ?? 'GBP',
    bedrooms: overrides.bedrooms ?? null,
    bathrooms: overrides.bathrooms ?? null,
    sizeSqFeet: overrides.sizeSqFeet ?? null,
    propertyType: overrides.propertyType ?? '',
    tenure: overrides.tenure ?? '',
    agent: overrides.agent ?? 'Pare Estates',
    status: overrides.status ?? 'for_sale',
    condition: overrides.condition ?? 'pre-owned',
    description: overrides.description ?? '',
    completeDescription: overrides.completeDescription ?? '',
    featuresText: overrides.featuresText ?? '',
    imageUrls: overrides.imageUrls ?? [],
    latitude: overrides.latitude ?? null,
    longitude: overrides.longitude ?? null,
    scrapedAt: overrides.scrapedAt ?? new Date(0).toISOString(),
    searchDocument: '',
    raw: overrides.raw ?? {},
  };

  return {
    ...listing,
    searchDocument: overrides.searchDocument ?? buildListingDocument(listing),
  };
}
