import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cosineSimilarity,
  fuseWithRrf,
  l2Normalize,
  normalizeVietnamese,
  scoreDocumentsBm25,
  tokenizeVietnamese,
} from './text-search';
import { TravelKnowledgeStore } from './knowledge.store';
import { TravelRagRetriever } from './rag.retriever';
import type { RagEmbeddingClient } from './embedding.client';
import type { LiveRouteRetrieverPort } from './live-route.retriever';

describe('Vietnamese text-search & RRF math primitives', () => {
  it('normalizes Vietnamese diacritics and generates compound bigrams', () => {
    assert.equal(normalizeVietnamese('Đà Nẵng — Hải sản Mỹ Khê!'), 'da nang hai san my khe');
    const tokens = tokenizeVietnamese('Hải sản Mỹ Khê');
    assert.ok(tokens.includes('hai'));
    assert.ok(tokens.includes('san'));
    assert.ok(tokens.includes('hai_san'));
    assert.ok(tokens.includes('my_khe'));
  });

  it('computes L2-normalized cosine similarity and RRF fusion accurately', () => {
    const a = l2Normalize([3, 4, 0]);
    const b = l2Normalize([3, 4, 0]);
    const c = l2Normalize([0, 0, 5]);
    assert.ok(Math.abs(cosineSimilarity(a, b) - 1) < 1e-6);
    assert.ok(Math.abs(cosineSimilarity(a, c)) < 1e-6);

    const fused = fuseWithRrf([
      { entries: [{ id: 'docA', score: 10 }, { id: 'docB', score: 5 }], weight: 1 },
      { entries: [{ id: 'docB', score: 0.9 }, { id: 'docC', score: 0.8 }], weight: 1.5 },
    ]);
    assert.equal(fused[0]?.id, 'docB', 'Document ranked high in both lists must win RRF');
  });

  it('ranks Đà Nẵng seafood & Chợ Cồn doc #1 via BM25 for seafood query', () => {
    const docs = [
      { id: 'food', tokens: tokenizeVietnamese('Ẩm thực Đà Nẵng Chợ Cồn Mì Quảng Hải sản bình dân Mỹ Khê') },
      { id: 'bana', tokens: tokenizeVietnamese('Bà Nà Hills Cầu Vàng cáp treo trên núi') },
    ];
    const scores = scoreDocumentsBm25(tokenizeVietnamese('ăn hải sản bình dân chợ cồn'), docs);
    assert.ok((scores.get('food') ?? 0) > (scores.get('bana') ?? 0));
  });
});

describe('TravelRagRetriever (Hybrid Vector + BM25 + Live MySQL Routes)', () => {
  it('operates cleanly in lexical-only mode when embeddings are unconfigured', async () => {
    const disabledEmbedder: RagEmbeddingClient = {
      modelName: 'gemini-embedding-001',
      dimension: 4,
      isConfigured: () => false,
      embedDocuments: async () => [],
      embedQuery: async () => new Float32Array([0, 0, 0, 0]),
    };

    const mockLiveRoutes: LiveRouteRetrieverPort = {
      findRoutesForTrip: async () => [
        {
          refId: 'BUS-1',
          routeId: 'route-hue-dn-1',
          operatorId: 'op-1',
          operatorName: 'Nhà xe Hoàng Long',
          origin: 'Huế',
          destination: 'Đà Nẵng',
          busType: 'LIMOUSINE',
          departureTime: '2026-12-15T08:00:00.000Z',
          durationMinutes: 150,
          priceVnd: 180000,
          averageRating: 4.8,
          reviewCount: 24,
          recentReviewSnippet: '5★: "Xe chạy đúng giờ, tài xế lịch sự"',
        },
      ],
    };

    const store = new TravelKnowledgeStore({ embeddingClient: disabledEmbedder, skipMysql: true });
    const retriever = new TravelRagRetriever({
      store,
      embeddingClient: disabledEmbedder,
      liveRouteRetriever: mockLiveRoutes,
      defaultTopK: 4,
    });

    const pack = await retriever.retrieve({
      origin: 'Huế',
      destination: 'Đà Nẵng',
      queryText: 'thích ăn hải sản bình dân gần Mỹ Khê và xem Cầu Rồng phun lửa',
      placeIds: ['dragon-bridge'],
    });

    assert.equal(pack.meta.retrievalMode, 'lexical-only');
    assert.equal(pack.chunks.length, 4);
    assert.equal(pack.liveRoutes.length, 1);
    assert.ok(pack.citations.some((c) => c.sourceType === 'bus_route' && c.routeId === 'route-hue-dn-1'));
    assert.ok(
      pack.chunks.some((c) => c.doc.slug === 'da-nang-food-seafood-con-market'),
      'Seafood knowledge doc should be retrieved in top-K'
    );
  });

  it('activates hybrid Dense+BM25 RRF retrieval when embeddings are configured', async () => {
    // Deterministic fake 4-dim embeddings aligned to topic buckets
    const embedText = (text: string): Float32Array => {
      const norm = normalizeVietnamese(text);
      return l2Normalize([
        norm.includes('hai san') || norm.includes('am thuc') || norm.includes('cho con') ? 1 : 0.1,
        norm.includes('phun lua') || norm.includes('cau rong') ? 1 : 0.1,
        norm.includes('ba na') || norm.includes('cap treo') ? 1 : 0.1,
        norm.includes('thang may') || norm.includes('ngu hanh') ? 1 : 0.1,
      ]);
    };

    const fakeEmbedder: RagEmbeddingClient = {
      modelName: 'gemini-embedding-001',
      dimension: 4,
      isConfigured: () => true,
      embedDocuments: async (texts) => texts.map(embedText),
      embedQuery: async (text) => embedText(text),
    };

    const store = new TravelKnowledgeStore({ embeddingClient: fakeEmbedder, skipMysql: true });
    const retriever = new TravelRagRetriever({
      store,
      embeddingClient: fakeEmbedder,
      liveRouteRetriever: { findRoutesForTrip: async () => [] },
      defaultTopK: 3,
    });

    const pack = await retriever.retrieve({
      destination: 'Đà Nẵng',
      queryText: 'muốn đi ăn ẩm thực hải sản đặc sản ở đâu ngon bổ rẻ',
    });

    assert.equal(pack.meta.retrievalMode, 'hybrid');
    assert.equal(pack.meta.embeddingModel, 'gemini-embedding-001');
    assert.equal(pack.meta.vectorCoveragePercent, 100);
    assert.equal(pack.chunks[0]?.doc.slug, 'da-nang-food-seafood-con-market');
    assert.ok(pack.chunks[0]?.vectorScore !== null && (pack.chunks[0]?.vectorScore ?? 0) > 0.9);
  });
});
