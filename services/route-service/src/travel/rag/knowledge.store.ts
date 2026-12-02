import crypto from 'crypto';
import { Prisma, prisma } from '@vexeviet/database';
import { createLogger } from '@vexeviet/common';
import { TRAVEL_KNOWLEDGE_CORPUS } from './travel-knowledge.corpus';
import { GeminiEmbeddingClient, type RagEmbeddingClient } from './embedding.client';
import { l2Normalize, tokenizeVietnamese } from './text-search';
import type {
  IndexedKnowledgeDoc,
  KnowledgeCategory,
  KnowledgeDocument,
  KnowledgeMetadata,
  RagStatusSnapshot,
} from './rag.types';

const logger = createLogger('route-service:rag-store');

export function computeDocContentHash(doc: Pick<KnowledgeDocument, 'city' | 'title' | 'content' | 'tags'>): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ city: doc.city, title: doc.title, content: doc.content, tags: doc.tags }))
    .digest('hex');
}

export function buildDocumentEmbeddingText(doc: KnowledgeDocument): string {
  const tagLine = doc.tags.length > 0 ? `Từ khóa: ${doc.tags.join(', ')}.` : '';
  const hoursLine = doc.metadata?.hours ? `Giờ mở cửa: ${doc.metadata.hours}.` : '';
  const costLine =
    typeof doc.metadata?.estimatedCostVnd === 'number'
      ? `Chi phí tham khảo: ${doc.metadata.estimatedCostVnd} VND.`
      : '';
  return `[${doc.city} | ${doc.category}] ${doc.title}. ${doc.content} ${hoursLine} ${costLine} ${tagLine}`.trim();
}

function buildSearchTokens(doc: KnowledgeDocument): string[] {
  return tokenizeVietnamese(
    `${doc.city} ${doc.title} ${doc.category} ${doc.tags.join(' ')} ${doc.content}`
  );
}

function parseVectorJson(raw: unknown): Float32Array | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  return l2Normalize(nums);
}

function parseTagsJson(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string');
}

function parseMetadataJson(raw: unknown): KnowledgeMetadata | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  return raw as KnowledgeMetadata;
}

export class TravelKnowledgeStore {
  private readonly embeddingClient: RagEmbeddingClient;
  private readonly seedCorpus: KnowledgeDocument[];
  private readonly skipMysql: boolean;

  private docs: IndexedKnowledgeDoc[] = [];
  private initialized = false;
  private storageSource: 'mysql' | 'memory-fallback' = 'memory-fallback';
  private indexingPromise: Promise<void> | null = null;

  constructor(options?: {
    embeddingClient?: RagEmbeddingClient;
    corpus?: KnowledgeDocument[];
    skipMysql?: boolean;
  }) {
    this.embeddingClient = options?.embeddingClient ?? new GeminiEmbeddingClient();
    this.seedCorpus = options?.corpus ?? TRAVEL_KNOWLEDGE_CORPUS;
    this.skipMysql = options?.skipMysql ?? process.env.NODE_ENV === 'test';
  }

  private toMemoryIndexedDocs(): IndexedKnowledgeDoc[] {
    return this.seedCorpus.map((doc) => ({
      ...doc,
      id: `mem:${doc.slug}`,
      contentHash: computeDocContentHash(doc),
      embeddingModel: null,
      vector: null,
      searchTokens: buildSearchTokens(doc),
    }));
  }

  async ensureLoaded(): Promise<IndexedKnowledgeDoc[]> {
    if (this.initialized) return this.docs;

    if (!this.skipMysql) {
      try {
        const rows = await prisma.travelKnowledgeDoc.findMany({
          where: { isActive: true },
          orderBy: { city: 'asc' },
        });

        if (rows.length > 0) {
          this.docs = rows.map((row) => {
            const base: KnowledgeDocument = {
              slug: row.slug,
              city: row.city,
              category: row.category as KnowledgeCategory,
              title: row.title,
              content: row.content,
              tags: parseTagsJson(row.tags),
              metadata: parseMetadataJson(row.metadata),
            };
            return {
              ...base,
              id: row.id,
              contentHash: row.contentHash,
              embeddingModel: row.embeddingModel,
              vector: parseVectorJson(row.embedding),
              searchTokens: buildSearchTokens(base),
            };
          });
          this.storageSource = 'mysql';
          this.initialized = true;
          return this.docs;
        }
      } catch (err) {
        logger.warn(
          `MySQL travel_knowledge_docs unavailable, using built-in corpus fallback: ${
            (err as Error).message
          }`
        );
      }
    }

    this.docs = this.toMemoryIndexedDocs();
    this.storageSource = 'memory-fallback';
    this.initialized = true;
    return this.docs;
  }

  /**
   * Lazily embeds any un-embedded documents in memory when Gemini API is configured.
   * Deduplicates concurrent calls via `indexingPromise`.
   */
  async ensureVectorsReady(): Promise<void> {
    await this.ensureLoaded();
    if (!this.embeddingClient.isConfigured()) return;

    const missing = this.docs.filter(
      (doc) => !doc.vector || doc.embeddingModel !== this.embeddingClient.modelName
    );
    if (missing.length === 0) return;

    if (this.indexingPromise) {
      await this.indexingPromise;
      return;
    }

    this.indexingPromise = (async (): Promise<void> => {
      try {
        const texts = missing.map((doc) => buildDocumentEmbeddingText(doc));
        const vectors = await this.embeddingClient.embedDocuments(texts);
        missing.forEach((doc, idx) => {
          doc.vector = vectors[idx] ?? null;
          doc.embeddingModel = this.embeddingClient.modelName;
        });

        if (this.storageSource === 'mysql' && !this.skipMysql) {
          await Promise.allSettled(
            missing.map((doc) =>
              prisma.travelKnowledgeDoc.update({
                where: { id: doc.id },
                data: {
                  embeddingModel: doc.embeddingModel,
                  embedding: doc.vector ? Array.from(doc.vector) : Prisma.JsonNull,
                },
              })
            )
          );
        }
      } catch (err) {
        logger.warn(`Lazy RAG vector indexing skipped (BM25 remains active): ${(err as Error).message}`);
      } finally {
        this.indexingPromise = null;
      }
    })();

    await this.indexingPromise;
  }

  /**
   * Admin / CLI full corpus sync & re-indexing: upserts curated documents into
   * MySQL (when reachable) and refreshes vector embeddings for changed content.
   */
  async reindexCorpus(): Promise<RagStatusSnapshot> {
    const freshDocs: IndexedKnowledgeDoc[] = this.toMemoryIndexedDocs();

    if (this.embeddingClient.isConfigured()) {
      const texts = freshDocs.map((doc) => buildDocumentEmbeddingText(doc));
      const vectors = await this.embeddingClient.embedDocuments(texts);
      freshDocs.forEach((doc, idx) => {
        doc.vector = vectors[idx] ?? null;
        doc.embeddingModel = this.embeddingClient.modelName;
      });
    }

    if (!this.skipMysql) {
      try {
        for (const doc of freshDocs) {
          const saved = await prisma.travelKnowledgeDoc.upsert({
            where: { slug: doc.slug },
            create: {
              slug: doc.slug,
              city: doc.city,
              category: doc.category,
              title: doc.title,
              content: doc.content,
              tags: doc.tags,
              metadata: (doc.metadata ?? {}) as Prisma.InputJsonValue,
              contentHash: doc.contentHash,
              embeddingModel: doc.embeddingModel,
              embedding: doc.vector ? Array.from(doc.vector) : Prisma.JsonNull,
              isActive: true,
            },
            update: {
              city: doc.city,
              category: doc.category,
              title: doc.title,
              content: doc.content,
              tags: doc.tags,
              metadata: (doc.metadata ?? {}) as Prisma.InputJsonValue,
              contentHash: doc.contentHash,
              embeddingModel: doc.embeddingModel,
              embedding: doc.vector ? Array.from(doc.vector) : Prisma.JsonNull,
              isActive: true,
            },
          });
          doc.id = saved.id;
        }
        this.storageSource = 'mysql';
      } catch (err) {
        logger.warn(`MySQL upsert skipped during reindex (kept in memory): ${(err as Error).message}`);
        this.storageSource = 'memory-fallback';
      }
    }

    this.docs = freshDocs;
    this.initialized = true;
    return this.getStatus();
  }

  async getStatus(): Promise<RagStatusSnapshot> {
    const docs = await this.ensureLoaded();
    const indexedVectors = docs.filter((d) => d.vector !== null).length;
    const coverage = docs.length > 0 ? Math.round((indexedVectors / docs.length) * 100) : 0;

    return {
      corpusSize: docs.length,
      indexedVectors,
      vectorCoveragePercent: coverage,
      embeddingModel: this.embeddingClient.modelName,
      embeddingDimension: this.embeddingClient.dimension,
      storageSource: this.storageSource,
      hybridReady: this.embeddingClient.isConfigured() && indexedVectors > 0,
    };
  }
}
