import path from "node:path";
import type { DatabasePool } from "./database-types.ts";
import { dataDirectory } from "./connection.ts";
import { getCasRuntimeTelemetry, inspectCasStorage, scrubCasStore } from "./cas-store.ts";
import { getRetrievalTelemetry } from "./retrieval-cache.ts";

export function canScrubStorage(user: string) {
  return Boolean(user) && user === process.env.AILEARNER_STORAGE_ADMIN_ID?.trim();
}

export async function getStorageMetrics(pool: DatabasePool, user: string) {
  const filesRoot = path.join(dataDirectory, "files");
  const cas = await inspectCasStorage(filesRoot, user);
  const casRuntime = getCasRuntimeTelemetry();
  const retrieval = getRetrievalTelemetry();

  const [[chunkStats]] = await pool.query<{
    doc_count: number;
    chunk_count: number;
    chunk_text_bytes: number;
  }>(`
    SELECT
      COUNT(DISTINCT d.document_id)::bigint AS doc_count,
      COUNT(ch.chunk_id)::bigint AS chunk_count,
      COALESCE(SUM(octet_length(ch.content)), 0)::bigint AS chunk_text_bytes
    FROM documents d
    LEFT JOIN document_chunks ch ON ch.document_id = d.document_id
    WHERE d.uploader_id = $1 AND d.deleted_at IS NULL
  `, [user]);

  const [[vecStats]] = await pool.query<{
    indexed_chunks: number;
    fp32_baseline_bytes: number;
    fp16_bytes: number;
    bq_bytes: number;
  }>(`
    SELECT
      COUNT(*)::bigint AS indexed_chunks,
      COALESCE(SUM(vector_dims(embedding_fp16) * 4 + 8), 0)::bigint AS fp32_baseline_bytes,
      COALESCE(SUM(pg_column_size(embedding_fp16)), 0)::bigint AS fp16_bytes,
      COALESCE(SUM(pg_column_size(embedding_bq)), 0)::bigint AS bq_bytes
    FROM rag_chunk_embeddings
    WHERE chunk_id LIKE $1
  `, [user + ":%"]);

  const [[poolStats]] = await pool.query<{
    cached_vectors: number;
    distinct_models: number;
    total_dedup_hits: number;
    pool_fp16_bytes: number;
  }>(`
    SELECT
      COUNT(*)::bigint AS cached_vectors,
      COUNT(DISTINCT model_fingerprint)::bigint AS distinct_models,
      COALESCE(SUM(hit_count), 0)::bigint AS total_dedup_hits,
      COALESCE(SUM(pg_column_size(embedding_fp16)), 0)::bigint AS pool_fp16_bytes
    FROM rag_vector_cache
    WHERE owner_id = $1
  `, [user]);

  const [[treeStats]] = await pool.query<{
    total_nodes: number;
    active_nodes: number;
    max_depth: number;
    root_trees: number;
    cow_bytes: number;
    naive_snapshot_bytes: number;
  }>(`
    SELECT
      COUNT(*)::bigint AS total_nodes,
      COUNT(*) FILTER (WHERE is_active)::bigint AS active_nodes,
      COALESCE(MAX(depth), 0)::int AS max_depth,
      COUNT(DISTINCT root_id)::bigint AS root_trees,
      COALESCE(SUM(octet_length(l0_content) + octet_length(l1_summary) + octet_length(l2_anchor)), 0)::bigint AS cow_bytes,
      COALESCE(SUM((depth + 1) * octet_length(l0_content)), 0)::bigint AS naive_snapshot_bytes
    FROM conversation_memory_nodes
    WHERE owner_id = $1
  `, [user]);

  const [[kvShareStats]] = await pool.query<{
    sharing_groups: number;
    shared_branches: number;
  }>(`
    SELECT
      COUNT(*)::bigint AS sharing_groups,
      COALESCE(SUM(cnt), 0)::bigint AS shared_branches
    FROM (
      SELECT parent_merkle_hash, COUNT(*)::bigint AS cnt
      FROM conversation_memory_nodes
      WHERE owner_id = $1 AND parent_merkle_hash IS NOT NULL AND is_active = TRUE
      GROUP BY parent_merkle_hash
      HAVING COUNT(*) >= 2
    ) groups
  `, [user]);

  const [[securityStats]] = await pool.query<{
    workspace_version: number;
    encrypted_keys: number;
  }>(`
    SELECT
      u.workspace_version::bigint AS workspace_version,
      COALESCE((SELECT COUNT(*)::bigint FROM jsonb_object_keys(s.credentials)), 0) AS encrypted_keys
    FROM users u
    LEFT JOIN workspace_ai_settings s ON s.user_id = u.user_id
    WHERE u.user_id = $1
  `, [user]);

  const [relationSizes] = await pool.query<{ relation: string; total_bytes: number }>(`
    SELECT
      relname AS relation,
      pg_total_relation_size(oid)::bigint AS total_bytes
    FROM pg_class
    WHERE relname IN ('document_chunks', 'rag_chunk_embeddings', 'rag_vector_cache', 'conversation_memory_nodes', 'messages', 'workspace_ai_settings')
      AND relkind = 'r'
    ORDER BY total_bytes DESC
  `);

  const fp32Bytes = Number(vecStats?.fp32_baseline_bytes || 0);
  const fp16Bytes = Number(vecStats?.fp16_bytes || 0);
  const bqBytes = Number(vecStats?.bq_bytes || 0);
  const fp16SavedPercent = fp32Bytes > 0 ? Number((((fp32Bytes - fp16Bytes) / fp32Bytes) * 100).toFixed(2)) : 0;
  const bqCompressionRatio = bqBytes > 0 ? Number((fp32Bytes / bqBytes).toFixed(2)) : 0;

  const cowBytes = Number(treeStats?.cow_bytes || 0);
  const naiveBytes = Number(treeStats?.naive_snapshot_bytes || 0);
  const cowSavedPercent = naiveBytes > cowBytes && naiveBytes > 0
    ? Number((((naiveBytes - cowBytes) / naiveBytes) * 100).toFixed(2))
    : 0;

  const bm25Lookups = retrieval.bm25ChunkCacheHits + retrieval.bm25ChunkCacheMisses;
  const bm25HitRate = bm25Lookups > 0 ? Number(((retrieval.bm25ChunkCacheHits / bm25Lookups) * 100).toFixed(2)) : 0;

  return {
    canScrub: canScrubStorage(user),
    generatedAt: new Date().toISOString(),
    objectStorage: {
      ...cas,
      lastScrub: canScrubStorage(user) ? casRuntime.lastScrub : null,
    },
    vectorStorage: {
      indexedChunks: Number(vecStats?.indexed_chunks || 0),
      fp32PayloadBytes: fp32Bytes,
      fp16PayloadBytes: fp16Bytes,
      bqPayloadBytes: bqBytes,
      fp16CompressionSavingPercent: fp16SavedPercent,
      bqCompressionRatio,
      vectorPoolEntries: Number(poolStats?.cached_vectors || 0),
      vectorPoolDistinctModels: Number(poolStats?.distinct_models || 0),
      vectorPoolDedupHits: Number(poolStats?.total_dedup_hits || 0),
      vectorPoolFp16Bytes: Number(poolStats?.pool_fp16_bytes || 0),
    },
    treeMemory: {
      totalNodes: Number(treeStats?.total_nodes || 0),
      activeNodes: Number(treeStats?.active_nodes || 0),
      maxDepth: Number(treeStats?.max_depth || 0),
      rootTrees: Number(treeStats?.root_trees || 0),
      cowStoredBytes: cowBytes,
      naiveSnapshotBytes: naiveBytes,
      cowStorageSavingPercent: cowSavedPercent,
      kvPrefixSharingGroups: Number(kvShareStats?.sharing_groups || 0),
      siblingBranchesSharingPrefix: Number(kvShareStats?.shared_branches || 0),
    },
    retrievalCache: {
      ...retrieval,
      bm25HitRatePercent: bm25HitRate,
    },
    relationalStorage: {
      activeDocuments: Number(chunkStats?.doc_count || 0),
      activeChunks: Number(chunkStats?.chunk_count || 0),
      extractedTextBytes: Number(chunkStats?.chunk_text_bytes || 0),
      workspaceVersion: Number(securityStats?.workspace_version || 0),
      encryptedCredentials: Number(securityStats?.encrypted_keys || 0),
      relationSizes: relationSizes.map(row => ({ relation: row.relation, totalBytes: Number(row.total_bytes) })),
    },
  };
}

export async function runStorageScrub() {
  const filesRoot = path.join(dataDirectory, "files");
  return scrubCasStore(filesRoot, { gcGraceMs: 60_000 });
}
