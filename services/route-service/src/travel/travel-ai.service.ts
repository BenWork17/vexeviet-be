import crypto from 'crypto';
import { config } from '@vexeviet/config';
import { createLogger, getRequestId } from '@vexeviet/common';
import { cacheService } from '../services/cache.service';
import {
  TravelAnalysisResult,
  TravelAnalyzeRequest,
  TravelAnalyzeServiceOutput,
  TravelAskServiceOutput,
} from './travel.types';
import {
  buildDeterministicBaseline,
  buildDeterministicFallback,
  reconcileAnalysisWithMath,
} from './travel-math.service';
import { GeminiTravelClient, type TravelGeminiClient } from './gemini.client';
import { TravelRagRetriever } from './rag/rag.retriever';
import type {
  RagContextPack,
  RagStatusSnapshot,
  TravelAskRequest,
  TravelAskResult,
} from './rag/rag.types';

const logger = createLogger('route-service:travel-ai');

export interface TravelCachePort {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttl?: number): Promise<void>;
}

interface CachedTravelPayload {
  result: TravelAnalysisResult;
  model: string;
}

export function buildTravelCacheKey(input: TravelAnalyzeRequest, modelName: string): string {
  const canonical = {
    v: 2,
    model: modelName,
    origin: input.origin?.trim().toLowerCase() ?? null,
    destination: input.destination.trim().toLowerCase(),
    departureDate: input.departureDate ?? null,
    userPreference: input.userPreference?.trim().toLowerCase() ?? null,
    departurePoint: {
      lat: Number(input.departurePoint.lat.toFixed(4)),
      lng: Number(input.departurePoint.lng.toFixed(4)),
    },
    dayCount: input.dayCount,
    localTransportId: input.localTransportId,
    selectedPlaces: [...input.selectedPlaces]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((p) => ({
        id: p.id,
        cost: p.cost,
        durationHours: p.durationHours,
        activities: [...(p.selectedActivities ?? [])].sort(),
      })),
    dayPlans: (input.dayPlans ?? []).map((d) => ({
      day: d.day,
      startTime: d.startTime,
      placeIds: d.placeIds,
    })),
  };

  const hash = crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  return `travel:analyze:${hash}`;
}

function buildExtractiveRagFallbackAnswer(
  input: TravelAskRequest,
  ragContext: RagContextPack
): TravelAskResult {
  const topDocs = ragContext.chunks.slice(0, 3);
  const answerParts: string[] = [];

  if (topDocs.length > 0) {
    answerParts.push(
      `Dựa trên kho tri thức VeXeViet cho ${input.destination}, đây là các thông tin liên quan nhất đến câu hỏi của bạn:`
    );
    for (const chunk of topDocs) {
      answerParts.push(`• [${chunk.refId}] ${chunk.doc.title}: ${chunk.doc.content}`);
    }
  } else {
    answerParts.push(
      `Hiện kho tri thức chưa có bài viết chi tiết cho "${input.destination}". Bạn có thể chọn các điểm trên bản đồ để ước tính lịch trình và chi phí.`
    );
  }

  const best = ragContext.liveRoutes[0];
  if (best) {
    answerParts.push(
      `• [${best.refId}] Chuyến xe VeXeViet đang mở bán: ${best.operatorName} (${best.origin} → ${best.destination}, ${best.busType}) từ ${best.priceVnd.toLocaleString('vi-VN')}đ.`
    );
  }

  return {
    answer: answerParts.join('\n'),
    keyTakeaways: topDocs.map((c) => `[${c.refId}] ${c.doc.title}`),
    citations: ragContext.citations,
    recommendedBusRoutes: ragContext.liveRoutes,
    suggestedFollowUps: [
      `Món đặc sản nên thử khi đến ${input.destination}?`,
      `Di chuyển nội đô ở ${input.destination} nên chọn xe máy hay ô tô?`,
      input.origin
        ? `Chuyến xe từ ${input.origin} đi ${input.destination} nào đánh giá cao?`
        : `Nên đi ${input.destination} khung giờ nào để tránh đông?`,
    ],
  };
}

export class TravelAiService {
  private readonly geminiClient: TravelGeminiClient;
  private readonly cache: TravelCachePort;
  private readonly ragRetriever: TravelRagRetriever;
  private readonly cacheTtlSeconds: number;

  constructor(deps?: {
    geminiClient?: TravelGeminiClient;
    cache?: TravelCachePort;
    ragRetriever?: TravelRagRetriever;
    cacheTtlSeconds?: number;
  }) {
    this.geminiClient = deps?.geminiClient ?? new GeminiTravelClient();
    this.cache = deps?.cache ?? cacheService;
    this.ragRetriever = deps?.ragRetriever ?? new TravelRagRetriever();
    this.cacheTtlSeconds = deps?.cacheTtlSeconds ?? config.ai.cacheTtlSeconds;
  }

  async getRagStatus(): Promise<RagStatusSnapshot> {
    return this.ragRetriever.getStore().getStatus();
  }

  async reindexRag(): Promise<RagStatusSnapshot> {
    return this.ragRetriever.getStore().reindexCorpus();
  }

  async analyzeTrip(input: TravelAnalyzeRequest): Promise<TravelAnalyzeServiceOutput> {
    const startedAt = Date.now();
    const requestId = getRequestId();

    // Step 1: Deterministic geo & cost baseline (exact math, never delegated to LLM)
    const baseline = buildDeterministicBaseline(input);

    // Step 2: Hybrid RAG Retrieval (Knowledge Base Vector+BM25 RRF + Live MySQL Routes & Reviews)
    const semanticQuery = [
      input.userPreference ?? '',
      input.selectedPlaces.map((p) => `${p.name} ${(p.selectedActivities ?? []).join(' ')}`).join(' '),
      input.localTransportId,
    ]
      .filter(Boolean)
      .join(' ');

    const ragContext = await this.ragRetriever.retrieve({
      origin: input.origin,
      destination: input.destination,
      queryText: semanticQuery,
      placeIds: input.selectedPlaces.map((p) => p.id),
    });

    // Step 3: Check Redis cache by normalized SHA-256 signature
    const cacheKey = buildTravelCacheKey(input, this.geminiClient.modelName);
    try {
      const cached = await this.cache.get<CachedTravelPayload>(cacheKey);
      if (cached && cached.result) {
        return {
          result: {
            ...cached.result,
            // Refresh live MySQL bus routes even on cached AI prose so prices/availability stay current
            recommendedBusRoutes:
              ragContext.liveRoutes.length > 0
                ? ragContext.liveRoutes
                : cached.result.recommendedBusRoutes ?? [],
            citations:
              cached.result.citations?.length > 0 ? cached.result.citations : ragContext.citations,
          },
          meta: {
            source: 'cache',
            model: cached.model,
            cached: true,
            latencyMs: Date.now() - startedAt,
            rag: ragContext.meta,
          },
        };
      }
    } catch (cacheErr) {
      logger.warn(`Travel cache lookup skipped [${requestId}]: ${(cacheErr as Error).message}`);
    }

    // Step 4: If Gemini is not configured, return grounded deterministic fallback transparently
    if (!this.geminiClient.isConfigured()) {
      logger.warn(`Travel AI fallback (missing GEMINI_API_KEY) [${requestId}]`);
      return {
        result: buildDeterministicFallback(input, baseline, ragContext),
        meta: {
          source: 'fallback',
          model: null,
          cached: false,
          latencyMs: Date.now() - startedAt,
          fallbackReason: 'AI_NOT_CONFIGURED',
          rag: ragContext.meta,
        },
      };
    }

    // Step 5: Augmented Generation via Gemini Interactions API + Zod verify + Math Reconciliation
    try {
      const enrichment = await this.geminiClient.enrichTrip(input, baseline, ragContext);
      const result = reconcileAnalysisWithMath(input, baseline, enrichment, ragContext);

      try {
        await this.cache.set<CachedTravelPayload>(
          cacheKey,
          { result, model: this.geminiClient.modelName },
          this.cacheTtlSeconds
        );
      } catch (cacheWriteErr) {
        logger.warn(
          `Travel cache write skipped [${requestId}]: ${(cacheWriteErr as Error).message}`
        );
      }

      return {
        result,
        meta: {
          source: 'ai',
          model: this.geminiClient.modelName,
          cached: false,
          latencyMs: Date.now() - startedAt,
          rag: ragContext.meta,
        },
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logger.error(`Travel AI upstream error, using deterministic fallback [${requestId}]: ${errMsg}`);

      const isTimeout = /timeout|abort/i.test(errMsg);
      return {
        result: buildDeterministicFallback(input, baseline, ragContext),
        meta: {
          source: 'fallback',
          model: this.geminiClient.modelName,
          cached: false,
          latencyMs: Date.now() - startedAt,
          fallbackReason: isTimeout ? 'AI_TIMEOUT' : 'AI_UPSTREAM_ERROR',
          rag: ragContext.meta,
        },
      };
    }
  }

  /**
   * Interactive RAG Concierge Q&A: retrieves top-K knowledge docs + live VeXeViet
   * bus routes/reviews and returns a grounded answer with verifiable citations.
   */
  async askTravelConcierge(input: TravelAskRequest): Promise<TravelAskServiceOutput> {
    const startedAt = Date.now();
    const requestId = getRequestId();

    const ragContext = await this.ragRetriever.retrieve({
      origin: input.origin,
      destination: input.destination,
      queryText: input.question,
    });

    if (!this.geminiClient.isConfigured() || !this.geminiClient.answerTravelQuestion) {
      return {
        result: buildExtractiveRagFallbackAnswer(input, ragContext),
        meta: {
          source: 'fallback',
          model: null,
          cached: false,
          latencyMs: Date.now() - startedAt,
          fallbackReason: 'AI_NOT_CONFIGURED',
          rag: ragContext.meta,
        },
      };
    }

    try {
      const generated = await this.geminiClient.answerTravelQuestion(input, ragContext);
      const validRefs = new Set(ragContext.citations.map((c) => c.refId));
      const usedSet = new Set((generated.usedRefIds ?? []).filter((ref) => validRefs.has(ref)));
      const filteredCitations =
        usedSet.size > 0
          ? ragContext.citations.filter((c) => usedSet.has(c.refId))
          : ragContext.citations.slice(0, 4);

      return {
        result: {
          answer: generated.answer,
          keyTakeaways: generated.keyTakeaways,
          citations: filteredCitations,
          recommendedBusRoutes: ragContext.liveRoutes,
          suggestedFollowUps: generated.suggestedFollowUps,
        },
        meta: {
          source: 'ai',
          model: this.geminiClient.modelName,
          cached: false,
          latencyMs: Date.now() - startedAt,
          rag: ragContext.meta,
        },
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logger.error(`Travel RAG ask failed, using extractive fallback [${requestId}]: ${errMsg}`);
      const isTimeout = /timeout|abort/i.test(errMsg);
      return {
        result: buildExtractiveRagFallbackAnswer(input, ragContext),
        meta: {
          source: 'fallback',
          model: this.geminiClient.modelName,
          cached: false,
          latencyMs: Date.now() - startedAt,
          fallbackReason: isTimeout ? 'AI_TIMEOUT' : 'AI_UPSTREAM_ERROR',
          rag: ragContext.meta,
        },
      };
    }
  }
}

export const travelAiService = new TravelAiService();
