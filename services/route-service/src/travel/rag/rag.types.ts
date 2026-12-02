export type KnowledgeCategory =
  | 'landmark'
  | 'food'
  | 'culture'
  | 'nature'
  | 'transport'
  | 'tips';

export interface KnowledgeMetadata {
  placeId?: string;
  bestTime?: string;
  hours?: string;
  estimatedCostVnd?: number;
  region?: 'Miền Bắc' | 'Miền Trung' | 'Miền Nam';
}

export interface KnowledgeDocument {
  slug: string;
  city: string;
  category: KnowledgeCategory;
  title: string;
  content: string;
  tags: string[];
  metadata?: KnowledgeMetadata;
}

export interface IndexedKnowledgeDoc extends KnowledgeDocument {
  id: string;
  contentHash: string;
  embeddingModel: string | null;
  vector: Float32Array | null;
  searchTokens: string[];
}

export type RagRetrievalMode = 'hybrid' | 'lexical-only';

export type RagCitationSourceType = 'knowledge_doc' | 'bus_route' | 'operator_review';

export interface RagCitation {
  refId: string;
  sourceType: RagCitationSourceType;
  title: string;
  city?: string;
  category?: string;
  snippet: string;
  score: number;
  routeId?: string;
}

export interface RetrievedKnowledgeChunk {
  refId: string;
  doc: IndexedKnowledgeDoc;
  score: number;
  bm25Score: number;
  vectorScore: number | null;
}

export interface LiveBusRouteEvidence {
  refId: string;
  routeId: string;
  operatorId: string;
  operatorName: string;
  origin: string;
  destination: string;
  busType: string;
  departureTime: string;
  durationMinutes: number;
  priceVnd: number;
  averageRating: number;
  reviewCount: number;
  recentReviewSnippet: string | null;
  reason?: string;
}

export interface RagRetrievalMeta {
  retrievalMode: RagRetrievalMode;
  retrievedDocs: number;
  liveRoutesFound: number;
  embeddingModel: string | null;
  indexedCorpusSize: number;
  vectorCoveragePercent: number;
}

export interface RagContextPack {
  chunks: RetrievedKnowledgeChunk[];
  liveRoutes: LiveBusRouteEvidence[];
  citations: RagCitation[];
  meta: RagRetrievalMeta;
}

export interface RagStatusSnapshot {
  corpusSize: number;
  indexedVectors: number;
  vectorCoveragePercent: number;
  embeddingModel: string;
  embeddingDimension: number;
  storageSource: 'mysql' | 'memory-fallback';
  hybridReady: boolean;
}

export interface TravelAskRequest {
  question: string;
  destination: string;
  origin?: string | null;
  departureDate?: string | null;
}

export interface TravelAskResult {
  answer: string;
  keyTakeaways: string[];
  citations: RagCitation[];
  recommendedBusRoutes: LiveBusRouteEvidence[];
  suggestedFollowUps: string[];
}
