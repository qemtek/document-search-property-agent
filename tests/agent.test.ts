import { afterEach, describe, expect, it } from 'vitest';
import { buildAgentResponse, validateAgentResponse } from '../src/server/agent/agent';
import type { AgentResponse, Listing, RetrievedListing } from '../src/shared/types';

const listingBase: Listing = {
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
};

const retrieved: RetrievedListing[] = [
  {
    listing: listingBase,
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
  {
    listing: {
      ...listingBase,
      id: 'listing-2',
      sourceUrl: 'https://example.com/listing-2',
      title: 'Relaxed maisonette option',
      price: 575000,
    },
    score: 0.7,
    matchType: 'relaxed',
    relaxedConstraints: ['price'],
    citations: [
      {
        snippetId: 'listing-2:summary:0',
        listingId: 'listing-2',
        sourceUrl: 'https://example.com/listing-2',
        sourceTitle: 'Relaxed maisonette option',
        sourceField: 'summary',
        chunkType: 'summary',
        text: 'Price: GBP 575000. Bedrooms: 3. Bathrooms: 2.',
        startOffset: 0,
        endOffset: 49,
      },
    ],
  },
];

function validResponse(overrides: Partial<AgentResponse> = {}): AgentResponse {
  return {
    message: 'Try this one.',
    needsFollowUp: false,
    followUpQuestion: null,
    recommendations: [
      {
        listingId: 'listing-1',
        matchReason: 'Fits the brief.',
        tradeOffs: [],
        citationIds: ['listing-1:featuresText:2'],
      },
    ],
    suggestedActions: ['Compare shortlist'],
    ...overrides,
  };
}

describe('answer agent', () => {
  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  it('builds a deterministic cited response from retrieved listings', async () => {
    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: false,
    });

    expect(response.needsFollowUp).toBe(false);
    expect(response.recommendations.map((recommendation) => recommendation.listingId)).toEqual([
      'listing-1',
      'listing-2',
    ]);
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
    expect(response.recommendations[1].tradeOffs).toEqual(['Relaxed: price']);
  });

  it('skips retrieved listings without citations in deterministic mode', async () => {
    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved: [{ ...retrieved[0], citations: [] }, retrieved[1]],
      useOpenAI: false,
    });

    expect(response.needsFollowUp).toBe(false);
    expect(response.recommendations.map((recommendation) => recommendation.listingId)).toEqual(['listing-2']);
    expect(response.recommendations[0].citationIds).toEqual(['listing-2:summary:0']);
  });

  it('returns a follow-up response when no retrieved listings have citations', async () => {
    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved: retrieved.map((item) => ({ ...item, citations: [] })),
      useOpenAI: false,
    });

    expect(response.needsFollowUp).toBe(true);
    expect(response.recommendations).toEqual([]);
  });

  it('returns a follow-up response when no listings were retrieved', async () => {
    const response = await buildAgentResponse({
      message: 'Need a mansion under 100k',
      retrieved: [],
      useOpenAI: false,
    });

    expect(response.needsFollowUp).toBe(true);
    expect(response.followUpQuestion).toContain('matters most');
    expect(response.recommendations).toEqual([]);
  });

  it('falls back to deterministic mode when OpenAI is requested without an API key', async () => {
    delete process.env.OPENAI_API_KEY;

    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: true,
    });

    expect(response.recommendations[0].listingId).toBe('listing-1');
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
  });

  it('falls back to deterministic mode when the OpenAI request fails', async () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: true,
      openAIResponseBuilder: async () => {
        throw new Error('API rejected request');
      },
    });

    expect(response.recommendations[0].listingId).toBe('listing-1');
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
  });

  it('falls back to deterministic mode when OpenAI returns empty content', async () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: true,
      openAIResponseBuilder: async () => '',
    });

    expect(response.recommendations[0].listingId).toBe('listing-1');
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
  });

  it('falls back to deterministic mode when OpenAI returns invalid JSON', async () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: true,
      openAIResponseBuilder: async () => '{"message"',
    });

    expect(response.recommendations[0].listingId).toBe('listing-1');
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
  });

  it('falls back to deterministic mode when OpenAI returns the wrong response shape', async () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: true,
      openAIResponseBuilder: async () => JSON.stringify({ recommendations: [] }),
    });

    expect(response.recommendations[0].listingId).toBe('listing-1');
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
  });

  it('falls back to deterministic mode when OpenAI cites an invalid citation', async () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const response = await buildAgentResponse({
      message: 'Need a 3 bed under 550k near station with garden',
      retrieved,
      useOpenAI: true,
      openAIResponseBuilder: async () =>
        JSON.stringify(
          validResponse({
            recommendations: [
              {
                listingId: 'listing-1',
                matchReason: 'Fits.',
                tradeOffs: [],
                citationIds: ['missing'],
              },
            ],
          }),
        ),
    });

    expect(response.recommendations[0].listingId).toBe('listing-1');
    expect(response.recommendations[0].citationIds).toEqual(['listing-1:featuresText:2']);
  });

  it('rejects recommendations for unknown listing IDs', () => {
    expect(() =>
      validateAgentResponse(
        validResponse({
          recommendations: [
            {
              listingId: 'unknown',
              matchReason: 'Fits.',
              tradeOffs: [],
              citationIds: ['listing-1:featuresText:2'],
            },
          ],
        }),
        retrieved,
      ),
    ).toThrow('Invalid listing');
  });

  it('rejects recommendations without citations', () => {
    expect(() =>
      validateAgentResponse(
        validResponse({
          recommendations: [
            {
              listingId: 'listing-1',
              matchReason: 'Fits.',
              tradeOffs: [],
              citationIds: [],
            },
          ],
        }),
        retrieved,
      ),
    ).toThrow('Missing citation');
  });

  it('rejects recommendations with unknown citation IDs', () => {
    expect(() =>
      validateAgentResponse(
        validResponse({
          recommendations: [
            {
              listingId: 'listing-1',
              matchReason: 'Fits.',
              tradeOffs: [],
              citationIds: ['missing'],
            },
          ],
        }),
        retrieved,
      ),
    ).toThrow('Invalid citation');
  });

  it('rejects citations that belong to a different listing', () => {
    expect(() =>
      validateAgentResponse(
        validResponse({
          recommendations: [
            {
              listingId: 'listing-1',
              matchReason: 'Fits.',
              tradeOffs: [],
              citationIds: ['listing-2:summary:0'],
            },
          ],
        }),
        retrieved,
      ),
    ).toThrow('Invalid citation');
  });

  it('rejects retrieved citations attached to the wrong listing', () => {
    const invalidRetrieved = [
      {
        ...retrieved[0],
        citations: [{ ...retrieved[0].citations[0], listingId: 'listing-2' }],
      },
    ];

    expect(() => validateAgentResponse(validResponse(), invalidRetrieved)).toThrow(
      'Invalid retrieved citation',
    );
  });

  it('rejects responses without a string message', () => {
    const response = {
      needsFollowUp: false,
      followUpQuestion: null,
      recommendations: [],
      suggestedActions: [],
    };

    expect(() => validateAgentResponse(response, retrieved)).toThrow('Invalid agent response: message');
  });

  it('rejects responses with a non-boolean follow-up flag', () => {
    const response = {
      ...validResponse(),
      needsFollowUp: 'false',
    };

    expect(() => validateAgentResponse(response, retrieved)).toThrow('Invalid agent response: needsFollowUp');
  });

  it('rejects malformed recommendation shapes before citation validation', () => {
    const response = {
      ...validResponse(),
      recommendations: [
        {
          listingId: 'listing-1',
          matchReason: 'Fits.',
          tradeOffs: 'none',
          citationIds: ['listing-1:featuresText:2'],
        },
      ],
    };

    expect(() => validateAgentResponse(response, retrieved)).toThrow(
      'Invalid agent response: recommendations[0].tradeOffs',
    );
  });
});
