import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { config } from '@vexeviet/config';
import { createLogger } from '@vexeviet/common';
import { cacheService } from '../../services/cache.service';
import { l2Normalize } from './text-search';

const logger = createLogger('route-service:rag-embedding');
const QUERY_EMBEDDING_TTL_SECONDS = 24 * 60 * 60; // 24 hours

export interface RagEmbeddingClient {
  readonly modelName: string;
  readonly dimension: number;
  isConfigured(): boolean;
  embedDocuments(texts: string[]): Promise<Float32Array[]>;
  embedQuery(text: string): Promise<Float32Array>;
}

export interface EmbeddingCachePort {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttl?: number): Promise<void>;
}

export class GeminiEmbeddingClient implements RagEmbeddingClient {
  private client: GoogleGenAI | null = null;
  private readonly apiKey: string;
  public readonly modelName: string;
  public readonly dimension: number;
  private readonly cache: EmbeddingCachePort;

  constructor(options?: {
    apiKey?: string;
    modelName?: string;
    dimension?: number;
    cache?: EmbeddingCachePort;
  }) {
    this.apiKey = (options?.apiKey ?? config.ai.geminiApiKey).trim();
    this.modelName =
      (options?.modelName ?? config.ai.embeddingModel).trim() || 'gemini-embedding-001';
    this.dimension = options?.dimension ?? config.ai.ragEmbeddingDim;
    this.cache = options?.cache ?? cacheService;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  private getClient(): GoogleGenAI {
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }

  async embedDocuments(texts: string[]): Promise<Float32Array[]> {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured for embeddings');
    }
    if (texts.length === 0) return [];

    const ai = this.getClient();
    const batchSize = 20;
    const vectors: Float32Array[] = [];

    for (let start = 0; start < texts.length; start += batchSize) {
      const slice = texts.slice(start, start + batchSize);
      const response = await ai.models.embedContent({
        model: this.modelName,
        contents: slice,
        config: {
          taskType: 'RETRIEVAL_DOCUMENT',
          outputDimensionality: this.dimension,
        },
      });

      const embeddings = response.embeddings ?? [];
      if (embeddings.length !== slice.length) {
        throw new Error(
          `Embedding batch size mismatch: expected ${slice.length}, got ${embeddings.length}`
        );
      }

      for (const emb of embeddings) {
        vectors.push(l2Normalize(emb.values ?? []));
      }
    }

    return vectors;
  }

  async embedQuery(text: string): Promise<Float32Array> {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured for embeddings');
    }

    const normalizedInput = text.trim();
    const cacheKey = `travel:rag:qemb:${this.modelName}:${this.dimension}:${crypto
      .createHash('sha256')
      .update(normalizedInput)
      .digest('hex')}`;

    try {
      const cached = await this.cache.get<number[]>(cacheKey);
      if (Array.isArray(cached) && cached.length > 0) {
        return new Float32Array(cached);
      }
    } catch (err) {
      logger.warn(`Query embedding cache read skipped: ${(err as Error).message}`);
    }

    const ai = this.getClient();
    const response = await ai.models.embedContent({
      model: this.modelName,
      contents: normalizedInput,
      config: {
        taskType: 'RETRIEVAL_QUERY',
        outputDimensionality: this.dimension,
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error('Gemini embedding API returned empty vector');
    }

    const normalizedVec = l2Normalize(values);

    try {
      await this.cache.set<number[]>(
        cacheKey,
        Array.from(normalizedVec),
        QUERY_EMBEDDING_TTL_SECONDS
      );
    } catch (err) {
      logger.warn(`Query embedding cache write skipped: ${(err as Error).message}`);
    }

    return normalizedVec;
  }
}
