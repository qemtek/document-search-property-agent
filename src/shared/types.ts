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
