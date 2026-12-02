/**
 * Vietnamese diacritic-aware lexical search (BM25), L2-normalized vector cosine
 * similarity, and Reciprocal Rank Fusion (RRF) for Hybrid RAG retrieval.
 */

const VIETNAMESE_STOP_WORDS = new Set([
  'va',
  'la',
  'cua',
  'cho',
  'tai',
  'o',
  'di',
  'den',
  'tu',
  'co',
  'khong',
  'duoc',
  'cac',
  'nhung',
  'mot',
  'trong',
  'voi',
  'thi',
  'ma',
  'nen',
  'gi',
  'nao',
  'bao',
  'nhieu',
  'nguoi',
  'ngay',
  'rat',
  'hon',
  'hay',
]);

export function normalizeVietnamese(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeVietnamese(text: string): string[] {
  const normalized = normalizeVietnamese(text);
  if (!normalized) return [];

  const words = normalized.split(' ').filter((token) => token.length >= 2 && !VIETNAMESE_STOP_WORDS.has(token));
  if (words.length <= 1) return words;

  // Include adjacent bigrams so Vietnamese compound nouns ("my khe", "hai san", "cau rong") score strongly
  const tokens: string[] = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

export function l2Normalize(values: number[]): Float32Array {
  const arr = new Float32Array(values.length);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Number.isFinite(values[i]) ? values[i] : 0;
    arr[i] = v;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm > 0) {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = arr[i] / norm;
    }
  }
  return arr;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

export interface ScoredDocEntry {
  id: string;
  score: number;
}

/**
 * Standard Okapi BM25 over pre-tokenized documents.
 */
export function scoreDocumentsBm25(
  queryTokens: string[],
  documents: Array<{ id: string; tokens: string[] }>,
  options: { k1?: number; b?: number } = {}
): Map<string, number> {
  const k1 = options.k1 ?? 1.5;
  const b = options.b ?? 0.75;
  const scores = new Map<string, number>();

  if (queryTokens.length === 0 || documents.length === 0) {
    return scores;
  }

  const N = documents.length;
  const uniqueQueryTerms = Array.from(new Set(queryTokens));
  const avgDocLen =
    documents.reduce((acc, doc) => acc + doc.tokens.length, 0) / Math.max(1, N);

  const docFreq = new Map<string, number>();
  const termFreqByDoc = new Map<string, Map<string, number>>();

  for (const doc of documents) {
    const tf = new Map<string, number>();
    for (const token of doc.tokens) {
      tf.set(token, (tf.get(token) ?? 0) + 1);
    }
    termFreqByDoc.set(doc.id, tf);

    for (const term of uniqueQueryTerms) {
      if (tf.has(term)) {
        docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
      }
    }
  }

  for (const doc of documents) {
    const tf = termFreqByDoc.get(doc.id)!;
    const docLen = doc.tokens.length || 1;
    let total = 0;

    for (const term of uniqueQueryTerms) {
      const freq = tf.get(term) ?? 0;
      if (freq === 0) continue;
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const numerator = freq * (k1 + 1);
      const denominator = freq + k1 * (1 - b + (b * docLen) / Math.max(1, avgDocLen));
      total += idf * (numerator / denominator);
    }

    if (total > 0) {
      scores.set(doc.id, total);
    }
  }

  return scores;
}

/**
 * Reciprocal Rank Fusion (RRF) merges lexical BM25 rankings with dense vector
 * similarity rankings into a single robust score insensitive to raw score scales.
 */
export function fuseWithRrf(
  rankings: Array<{ entries: ScoredDocEntry[]; weight?: number }>,
  k: number = 60
): ScoredDocEntry[] {
  const fused = new Map<string, number>();

  for (const { entries, weight = 1 } of rankings) {
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    sorted.forEach((entry, index) => {
      const rank = index + 1;
      const prev = fused.get(entry.id) ?? 0;
      fused.set(entry.id, prev + weight / (k + rank));
    });
  }

  return Array.from(fused.entries())
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score);
}
