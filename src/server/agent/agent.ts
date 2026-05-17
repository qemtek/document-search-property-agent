import OpenAI from 'openai';
import type { AgentResponse, RetrievedListing } from '../../shared/types';

type OpenAIResponseBuilder = (input: AgentInput) => Promise<string | null | undefined>;

export interface AgentInput {
  message: string;
  retrieved: RetrievedListing[];
  useOpenAI: boolean;
  openAIResponseBuilder?: OpenAIResponseBuilder;
}

export async function buildAgentResponse(input: AgentInput): Promise<AgentResponse> {
  if (input.retrieved.length === 0) {
    return buildNoMatchResponse();
  }

  if (input.useOpenAI) {
    const response = await tryBuildOpenAIResponse(input);
    if (response) return response;
  }

  return validateAgentResponse(buildDeterministicResponse(input.retrieved), input.retrieved);
}

export function validateAgentResponse(response: unknown, retrieved: RetrievedListing[]): AgentResponse {
  assertAgentResponseShape(response);
  assertRetrievedCitationInvariants(retrieved);

  const citationIdsByListingId = new Map(
    retrieved.map((item) => [
      item.listing.id,
      new Set(item.citations.map((citation) => citation.snippetId)),
    ]),
  );

  for (const recommendation of response.recommendations) {
    const validCitationIds = citationIdsByListingId.get(recommendation.listingId);
    if (!validCitationIds) throw new Error(`Invalid listing: ${recommendation.listingId}`);
    if (recommendation.citationIds.length === 0) {
      throw new Error(`Missing citation: ${recommendation.listingId}`);
    }

    for (const citationId of recommendation.citationIds) {
      if (!validCitationIds.has(citationId)) throw new Error(`Invalid citation: ${citationId}`);
    }
  }

  return response;
}

async function tryBuildOpenAIResponse(input: AgentInput): Promise<AgentResponse | null> {
  try {
    const content = await buildOpenAIResponseContent(input);
    if (!content) return null;

    return validateAgentResponse(JSON.parse(content), input.retrieved);
  } catch {
    return null;
  }
}

function assertAgentResponseShape(response: unknown): asserts response is AgentResponse {
  if (!isRecord(response)) throw new Error('Invalid agent response: response');
  if (typeof response.message !== 'string') throw new Error('Invalid agent response: message');
  if (typeof response.needsFollowUp !== 'boolean') {
    throw new Error('Invalid agent response: needsFollowUp');
  }
  if (response.followUpQuestion !== null && typeof response.followUpQuestion !== 'string') {
    throw new Error('Invalid agent response: followUpQuestion');
  }
  if (!Array.isArray(response.recommendations)) {
    throw new Error('Invalid agent response: recommendations');
  }
  if (!Array.isArray(response.suggestedActions) || !response.suggestedActions.every(isString)) {
    throw new Error('Invalid agent response: suggestedActions');
  }

  response.recommendations.forEach((recommendation, index) => {
    const path = `recommendations[${index}]`;
    if (!isRecord(recommendation)) throw new Error(`Invalid agent response: ${path}`);
    if (typeof recommendation.listingId !== 'string') {
      throw new Error(`Invalid agent response: ${path}.listingId`);
    }
    if (typeof recommendation.matchReason !== 'string') {
      throw new Error(`Invalid agent response: ${path}.matchReason`);
    }
    if (!Array.isArray(recommendation.tradeOffs) || !recommendation.tradeOffs.every(isString)) {
      throw new Error(`Invalid agent response: ${path}.tradeOffs`);
    }
    if (!Array.isArray(recommendation.citationIds) || !recommendation.citationIds.every(isString)) {
      throw new Error(`Invalid agent response: ${path}.citationIds`);
    }
  });
}

function assertRetrievedCitationInvariants(retrieved: RetrievedListing[]): void {
  for (const item of retrieved) {
    for (const citation of item.citations) {
      if (citation.listingId !== item.listing.id) {
        throw new Error(`Invalid retrieved citation: ${citation.snippetId}`);
      }
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function buildDeterministicResponse(retrieved: RetrievedListing[]): AgentResponse {
  const citedListings = retrieved.filter((item) => item.citations.length > 0);
  if (citedListings.length === 0) return buildNoMatchResponse();

  const recommendations = citedListings.slice(0, 5).map((item) => ({
    listingId: item.listing.id,
    matchReason: buildMatchReason(item),
    tradeOffs:
      item.matchType === 'relaxed' && item.relaxedConstraints.length > 0
        ? [`Relaxed: ${item.relaxedConstraints.join(', ')}`]
        : [],
    citationIds: item.citations.map((citation) => citation.snippetId),
  }));

  return {
    message:
      'I found a cited shortlist from the indexed listings. Review the evidence snippets before deciding which homes to compare.',
    needsFollowUp: false,
    followUpQuestion: null,
    recommendations,
    suggestedActions: ['Compare shortlist', 'Request more details'],
  };
}

function buildNoMatchResponse(): AgentResponse {
  return {
    message:
      'I could not find a close cited match in the current listings. Try widening the budget, location, or bedroom requirement.',
    needsFollowUp: true,
    followUpQuestion: 'Which matters most: budget, location, or number of bedrooms?',
    recommendations: [],
    suggestedActions: ['Broaden search'],
  };
}

function buildMatchReason(item: RetrievedListing): string {
  const facts = [
    item.listing.price === null ? null : `${item.listing.currency} ${item.listing.price.toLocaleString('en-GB')}`,
    item.listing.bedrooms === null ? null : `${item.listing.bedrooms} bed`,
    item.listing.bathrooms === null ? null : `${item.listing.bathrooms} bath`,
    item.listing.location || null,
    item.listing.propertyType || null,
  ].filter((fact): fact is string => Boolean(fact));

  const factText = facts.length > 0 ? ` (${facts.join(', ')})` : '';
  return `${item.listing.title}${factText} is included based on the retrieved listing evidence.`;
}

async function buildOpenAIResponseContent(input: AgentInput): Promise<string | null | undefined> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  if (input.openAIResponseBuilder) return input.openAIResponseBuilder(input);

  const client = new OpenAI({ apiKey });
  const completion = await client.chat.completions.create({
    model: 'gpt-4.1-mini',
    messages: [
      {
        role: 'system',
        content:
          'You are a buyer-facing estate agency assistant. Return only JSON matching this exact shape: { "message": string, "needsFollowUp": boolean, "followUpQuestion": string|null, "recommendations": [{ "listingId": string, "matchReason": string, "tradeOffs": string[], "citationIds": string[] }], "suggestedActions": string[] }. Use only facts provided in context. Do not invent facts. Do not book viewings. Do not claim a viewing has been scheduled. Only cite citation IDs provided in context, and only cite IDs attached to the recommended listing.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          buyerMessage: input.message,
          retrievedListings: buildOpenAIContext(input.retrieved),
        }),
      },
    ],
    response_format: { type: 'json_object' },
  });

  return completion.choices[0]?.message.content;
}

function buildOpenAIContext(retrieved: RetrievedListing[]) {
  return retrieved.map((item) => ({
    listing: {
      id: item.listing.id,
      title: item.listing.title,
      price: item.listing.price,
      currency: item.listing.currency,
      location: item.listing.location,
      bedrooms: item.listing.bedrooms,
      bathrooms: item.listing.bathrooms,
      propertyType: item.listing.propertyType,
      tenure: item.listing.tenure,
      matchType: item.matchType,
      relaxedConstraints: item.relaxedConstraints,
    },
    citations: item.citations.map((citation) => ({
      snippetId: citation.snippetId,
      listingId: citation.listingId,
      sourceField: citation.sourceField,
      chunkType: citation.chunkType,
      text: citation.text,
    })),
  }));
}
