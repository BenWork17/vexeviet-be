import { config } from '@vexeviet/config';
import { createLogger } from '@vexeviet/common';
import { GeminiEmbeddingClient, type RagEmbeddingClient } from './embedding.client';
import { TravelKnowledgeStore } from './knowledge.store';
import {
  MysqlLiveRouteRetriever,
  type LiveRouteRetrieverPort,
} from './live-route.retriever';
import {
  cosineSimilarity,
  fuseWithRrf,
  normalizeVietnamese,
  scoreDocumentsBm25,
  tokenizeVietnamese,
  type ScoredDocEntry,
} from './text-search';
import type {
  IndexedKnowledgeDoc,
  RagCitation,
  RagContextPack,
  RagRetrievalMode,
  RetrievedKnowledgeChunk,
} from './rag.types';

const logger = createLogger('route-service:rag-retriever');

export interface RagRetrieveParams {
  destination: string;
  origin?: string | null;
  queryText: string;
  placeIds?: string[];
  topK?: number;
}

function cityMatchesDestination(docCity: string, destination: string): boolean {
  const normDoc = normalizeVietnamese(docCity);
  const normDest = normalizeVietnamese(destination);
  if (!normDoc || !normDest) return false;
  return normDoc.includes(normDest) || normDest.includes(normDoc);
}

export class TravelRagRetriever {
  private readonly store: TravelKnowledgeStore;
  private readonly embeddingClient: RagEmbeddingClient;
  private readonly liveRouteRetriever: LiveRouteRetrieverPort;
  private readonly defaultTopK: number;

  constructor(deps?: {
    store?: TravelKnowledgeStore;
    embeddingClient?: RagEmbeddingClient;
    liveRouteRetriever?: LiveRouteRetrieverPort;
    defaultTopK?: number;
  }) {
    this.embeddingClient = deps?.embeddingClient ?? new GeminiEmbeddingClient();
    this.store = deps?.store ?? new TravelKnowledgeStore({ embeddingClient: this.embeddingClient });
    this.liveRouteRetriever = deps?.liveRouteRetriever ?? new MysqlLiveRouteRetriever();
    this.defaultTopK = deps?.defaultTopK ?? config.ai.ragTopK;
  }

  getStore(): TravelKnowledgeStore {
    return this.store;
  }

  async retrieve(params: RagRetrieveParams): Promise<RagContextPack> {
    const topK = params.topK ?? this.defaultTopK;

    // 1. Ensure corpus loaded + lazily embed docs if Gemini API key is configured
    const allDocs = await this.store.ensureLoaded();
    await this.store.ensureVectorsReady();

    // Scope candidates to destination city first; fall back to full corpus if city has no dedicated docs
    const cityScoped = allDocs.filter((doc) => cityMatchesDestination(doc.city, params.destination));
    const candidates: IndexedKnowledgeDoc[] = cityScoped.length > 0 ? cityScoped : allDocs;

    // 2. Run query embedding + live MySQL bus route retrieval in parallel
    const queryTokens = tokenizeVietnamese(`${params.destination} ${params.queryText}`);
    const hasCandidateVectors = candidates.some((d) => d.vector !== null);

    const [queryVector, liveRoutes] = await Promise.all([
      (async (): Promise<Float32Array | null> => {
        if (!this.embeddingClient.isConfigured() || !hasCandidateVectors) return null;
        try {
          return await this.embeddingClient.embedQuery(`${params.destination}: ${params.queryText}`);
        } catch (err) {
          logger.warn(`Query embedding failed, falling back to BM25: ${(err as Error).message}`);
          return null;
        }
      })(),
      this.liveRouteRetriever.findRoutesForTrip({
        origin: params.origin,
        destination: params.destination,
        limit: 4,
      }),
    ]);

    // 3. Lexical BM25 ranking
    const bm25Map = scoreDocumentsBm25(
      queryTokens,
      candidates.map((doc) => ({ id: doc.id, tokens: doc.searchTokens }))
    );

    const placeIdSet = new Set(params.placeIds ?? []);
    const bm25Entries: ScoredDocEntry[] = candidates.map((doc) => {
      const base = bm25Map.get(doc.id) ?? 0;
      // Small deterministic boost when the user explicitly selected this place on the map
      const placeBoost = doc.metadata?.placeId && placeIdSet.has(doc.metadata.placeId) ? 2.5 : 0;
      return { id: doc.id, score: base + placeBoost };
    });

    // 4. Dense Vector Cosine Similarity ranking (when queryVector is available)
    const vectorMap = new Map<string, number>();
    const vectorEntries: ScoredDocEntry[] = [];
    let retrievalMode: RagRetrievalMode = 'lexical-only';

    if (queryVector) {
      for (const doc of candidates) {
        if (!doc.vector) continue;
        const sim = cosineSimilarity(queryVector, doc.vector);
        vectorMap.set(doc.id, sim);
        vectorEntries.push({ id: doc.id, score: sim });
      }
      if (vectorEntries.length > 0) {
        retrievalMode = 'hybrid';
      }
    }

    // 5. Fuse rankings via Reciprocal Rank Fusion (RRF)
    const rankings: Array<{ entries: ScoredDocEntry[]; weight?: number }> = [
      { entries: bm25Entries, weight: 1.0 },
    ];
    if (retrievalMode === 'hybrid') {
      rankings.push({ entries: vectorEntries, weight: 1.35 });
    }

    const fused = fuseWithRrf(rankings, 60).slice(0, topK);
    const docById = new Map(candidates.map((d) => [d.id, d]));

    const chunks: RetrievedKnowledgeChunk[] = [];
    fused.forEach((entry, idx) => {
      const doc = docById.get(entry.id);
      if (!doc) return;
      chunks.push({
        refId: `DOC-${idx + 1}`,
        doc,
        score: Math.round(entry.score * 1000) / 1000,
        bm25Score: Math.round((bm25Map.get(doc.id) ?? 0) * 100) / 100,
        vectorScore: vectorMap.has(doc.id)
          ? Math.round((vectorMap.get(doc.id) ?? 0) * 1000) / 1000
          : null,
      });
    });

    // 6. Build verifiable citations combining Knowledge Base docs + Live MySQL Bus Routes
    const citations: RagCitation[] = [
      ...chunks.map((chunk) => ({
        refId: chunk.refId,
        sourceType: 'knowledge_doc' as const,
        title: chunk.doc.title,
        city: chunk.doc.city,
        category: chunk.doc.category,
        snippet: chunk.doc.content.slice(0, 200),
        score: chunk.score,
      })),
      ...liveRoutes.map((route) => ({
        refId: route.refId,
        sourceType: 'bus_route' as const,
        title: `${route.operatorName} (${route.origin} → ${route.destination})`,
        city: route.destination,
        category: route.busType,
        snippet: `Giá ${route.priceVnd.toLocaleString('vi-VN')}đ · ${
          route.reviewCount > 0 ? `${route.averageRating}★ (${route.reviewCount} đánh giá)` : 'Đang mở bán'
        }${route.recentReviewSnippet ? ` · ${route.recentReviewSnippet}` : ''}`,
        score: 1,
        routeId: route.routeId,
      })),
    ];

    const vectorizedCount = allDocs.filter((d) => d.vector !== null).length;
    const vectorCoveragePercent =
      allDocs.length > 0 ? Math.round((vectorizedCount / allDocs.length) * 100) : 0;

    return {
      chunks,
      liveRoutes,
      citations,
      meta: {
        retrievalMode,
        retrievedDocs: chunks.length,
        liveRoutesFound: liveRoutes.length,
        embeddingModel: retrievalMode === 'hybrid' ? this.embeddingClient.modelName : null,
        indexedCorpusSize: allDocs.length,
        vectorCoveragePercent,
      },
    };
  }
}
