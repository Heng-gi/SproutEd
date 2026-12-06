import { createHash } from "node:crypto";

export type TermFrequencyDoc = {
  length: number;
  tf: Map<string, number>;
};

export type RetrievalTelemetry = {
  bm25ChunkCacheHits: number;
  bm25ChunkCacheMisses: number;
  bm25CacheEntries: number;
  bm25CacheMaxEntries: number;
  queryVectorCacheHits: number;
  queryVectorCacheMisses: number;
  queryVectorCacheEntries: number;
  vectorPoolDedupHits: number;
  totalQueries: number;
  avgKeywordLatencyMs: number;
  avgHybridLatencyMs: number;
};

const MAX_BM25_ENTRIES = 8192;
const MAX_QUERY_VECTOR_ENTRIES = 512;
const segmenter = new Intl.Segmenter("zh", { granularity: "word" });

const bm25Cache = new Map<string, TermFrequencyDoc>();
const queryVectorCache = new Map<string, { vector: number[]; dimensions: number }>();

const metrics = {
  bm25ChunkCacheHits: 0,
  bm25ChunkCacheMisses: 0,
  queryVectorCacheHits: 0,
  queryVectorCacheMisses: 0,
  vectorPoolDedupHits: 0,
  keywordQueries: 0,
  keywordTotalMs: 0,
  hybridQueries: 0,
  hybridTotalMs: 0,
};

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function tokenizeTerms(text: string): string[] {
  return Array.from(segmenter.segment(text.normalize("NFKC").toLowerCase()))
    .filter(part => part.isWordLike)
    .map(part => part.segment);
}

/**
 * Content-addressed LRU cache for tokenized chunk term-frequency maps.
 * Eliminates repeated O(N*L) ICU/Intl.Segmenter Chinese word segmentation across queries.
 */
export function getChunkTermFreq(content: string, digest?: string): TermFrequencyDoc {
  const key = digest ?? sha256Hex(content);
  const existing = bm25Cache.get(key);
  if (existing) {
    // Refresh LRU recency
    bm25Cache.delete(key);
    bm25Cache.set(key, existing);
    metrics.bm25ChunkCacheHits += 1;
    return existing;
  }
  metrics.bm25ChunkCacheMisses += 1;
  const words = tokenizeTerms(content);
  const tf = new Map<string, number>();
  for (const word of words) {
    tf.set(word, (tf.get(word) || 0) + 1);
  }
  const doc: TermFrequencyDoc = { length: words.length, tf };
  if (bm25Cache.size >= MAX_BM25_ENTRIES) {
    const oldest = bm25Cache.keys().next().value;
    if (oldest !== undefined) bm25Cache.delete(oldest);
  }
  bm25Cache.set(key, doc);
  return doc;
}

export function getCachedQueryVector(key: string): { vector: number[]; dimensions: number } | undefined {
  const hit = queryVectorCache.get(key);
  if (hit) {
    queryVectorCache.delete(key);
    queryVectorCache.set(key, hit);
    metrics.queryVectorCacheHits += 1;
    return hit;
  }
  metrics.queryVectorCacheMisses += 1;
  return undefined;
}

export function setCachedQueryVector(key: string, vector: number[], dimensions: number): void {
  if (queryVectorCache.size >= MAX_QUERY_VECTOR_ENTRIES) {
    const oldest = queryVectorCache.keys().next().value;
    if (oldest !== undefined) queryVectorCache.delete(oldest);
  }
  queryVectorCache.set(key, { vector, dimensions });
}

export function recordVectorPoolDedupHits(count: number): void {
  if (count > 0) metrics.vectorPoolDedupHits += count;
}

export function recordRetrievalLatency(mode: "keyword" | "hybrid", durationMs: number): void {
  if (mode === "hybrid") {
    metrics.hybridQueries += 1;
    metrics.hybridTotalMs += durationMs;
  } else {
    metrics.keywordQueries += 1;
    metrics.keywordTotalMs += durationMs;
  }
}

export function getRetrievalTelemetry(): RetrievalTelemetry {
  return {
    bm25ChunkCacheHits: metrics.bm25ChunkCacheHits,
    bm25ChunkCacheMisses: metrics.bm25ChunkCacheMisses,
    bm25CacheEntries: bm25Cache.size,
    bm25CacheMaxEntries: MAX_BM25_ENTRIES,
    queryVectorCacheHits: metrics.queryVectorCacheHits,
    queryVectorCacheMisses: metrics.queryVectorCacheMisses,
    queryVectorCacheEntries: queryVectorCache.size,
    vectorPoolDedupHits: metrics.vectorPoolDedupHits,
    totalQueries: metrics.keywordQueries + metrics.hybridQueries,
    avgKeywordLatencyMs: metrics.keywordQueries ? Number((metrics.keywordTotalMs / metrics.keywordQueries).toFixed(2)) : 0,
    avgHybridLatencyMs: metrics.hybridQueries ? Number((metrics.hybridTotalMs / metrics.hybridQueries).toFixed(2)) : 0,
  };
}

export function clearRetrievalCaches(): void {
  bm25Cache.clear();
  queryVectorCache.clear();
  metrics.bm25ChunkCacheHits = 0;
  metrics.bm25ChunkCacheMisses = 0;
  metrics.queryVectorCacheHits = 0;
  metrics.queryVectorCacheMisses = 0;
  metrics.vectorPoolDedupHits = 0;
  metrics.keywordQueries = 0;
  metrics.keywordTotalMs = 0;
  metrics.hybridQueries = 0;
  metrics.hybridTotalMs = 0;
}
