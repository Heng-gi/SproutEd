import type { DatabasePool } from "./database-types.ts";
import { recordVectorPoolDedupHits } from "./retrieval-cache.ts";

type Chunk = { chunk_id: string; content: string; digest: string };
type VectorEntry = { chunk: Chunk; embedding: number[] };

// Activate Two-Stage 1-bit Binary POPCNT Screening -> FP16 Exact Rescoring above this chunk count
const BINARY_SCREENING_THRESHOLD = 256;

export function postgresEmbeddingIndex<SourceChunk extends Chunk>(
  pool: DatabasePool,
  chunks: SourceChunk[],
  query: number[],
  modelFingerprint: string,
  ownerId?: string,
) {
  const ids = chunks.map(chunk => chunk.chunk_id);
  const digests = chunks.map(chunk => Buffer.from(chunk.digest, "hex"));
  const fingerprint = Buffer.from(modelFingerprint, "hex");
  const resolvedOwner = ownerId ?? (ids[0]?.includes(":") ? ids[0].slice(0, ids[0].indexOf(":")) : null);
  const matchingEmbeddings = `
    FROM rag_chunk_embeddings AS e
    JOIN unnest($2::text[], $3::bytea[]) AS requested(chunk_id, digest)
      ON e.chunk_id = requested.chunk_id AND e.content_sha256 = requested.digest
    WHERE e.model_fingerprint = $1`;
  const params = [fingerprint, ids, digests];

  async function writeBatch(entries: VectorEntry[]) {
    if (!entries.length) return;
    const chunkIds = entries.map(e => e.chunk.chunk_id);
    const chunkDigests = entries.map(e => Buffer.from(e.chunk.digest, "hex"));
    const vecTexts = entries.map(e => JSON.stringify(e.embedding));

    // 1. Upsert into tenant-isolated content-addressed FP16 + 1-bit vector dedup cache (BCNF: no redundant dimensions column)
    if (resolvedOwner) {
      const seenDigests = new Set<string>();
      const uniqDigests: Buffer[] = [];
      const uniqVecs: string[] = [];
      for (let i = 0; i < entries.length; i++) {
        const hex = entries[i].chunk.digest;
        if (seenDigests.has(hex)) continue;
        seenDigests.add(hex);
        uniqDigests.push(chunkDigests[i]);
        uniqVecs.push(vecTexts[i]);
      }
      await pool.execute(`
        INSERT INTO rag_vector_cache
          (owner_id, model_fingerprint, content_sha256, embedding_fp16, embedding_bq)
        SELECT
          $1::char(36), $2::bytea, u.digest,
          u.vec::halfvec, binary_quantize(u.vec::halfvec)::varbit
        FROM unnest($3::bytea[], $4::text[]) AS u(digest, vec)
        ON CONFLICT (owner_id, model_fingerprint, content_sha256) DO UPDATE SET
          embedding_fp16 = EXCLUDED.embedding_fp16,
          embedding_bq = EXCLUDED.embedding_bq,
          last_used_at = CURRENT_TIMESTAMP(3)
      `, [resolvedOwner, fingerprint, uniqDigests, uniqVecs]);
    }

    // 2. Persist verified FP16 + 1-bit embeddings for each live chunk in one round-trip
    await pool.execute(`
      WITH incoming(chunk_id, digest, vec) AS (
        SELECT * FROM unnest($2::text[], $3::bytea[], $4::text[])
      ),
      locked AS (
        SELECT dc.chunk_id, i.digest, i.vec
        FROM incoming i
        JOIN document_chunks dc
          ON dc.chunk_id = i.chunk_id AND sha256(convert_to(dc.content, 'UTF8')) = i.digest
        FOR SHARE OF dc
      )
      INSERT INTO rag_chunk_embeddings
        (chunk_id, model_fingerprint, content_sha256, embedding_fp16, embedding_bq)
      SELECT
        chunk_id, $1::bytea, digest,
        vec::halfvec, binary_quantize(vec::halfvec)::varbit
      FROM locked
      ON CONFLICT (chunk_id) DO UPDATE SET
        model_fingerprint = EXCLUDED.model_fingerprint,
        content_sha256 = EXCLUDED.content_sha256,
        embedding_fp16 = EXCLUDED.embedding_fp16,
        embedding_bq = EXCLUDED.embedding_bq,
        indexed_at = CURRENT_TIMESTAMP(3)
    `, [fingerprint, chunkIds, chunkDigests, vecTexts]);
  }

  return {
    async missing() {
      const [rows] = await pool.query<{chunk_id: string}>("SELECT e.chunk_id " + matchingEmbeddings, params);
      const cached = new Set(rows.map(row => row.chunk_id));
      const remaining = chunks.filter(chunk => !cached.has(chunk.chunk_id));
      if (!remaining.length || !resolvedOwner) return remaining;

      // Hydrate missing chunks from the tenant's content-addressed FP16 + 1-bit vector cache
      // without invoking the remote Embedding API.
      const remIds = remaining.map(chunk => chunk.chunk_id);
      const remDigests = remaining.map(chunk => Buffer.from(chunk.digest, "hex"));
      const [hydrated] = await pool.query<{chunk_id: string}>(`
        WITH candidates(chunk_id, digest) AS (
          SELECT * FROM unnest($3::text[], $4::bytea[])
        ),
        inserted AS (
          INSERT INTO rag_chunk_embeddings
            (chunk_id, model_fingerprint, content_sha256, embedding_fp16, embedding_bq)
          SELECT dc.chunk_id, vc.model_fingerprint, vc.content_sha256,
                 vc.embedding_fp16, vc.embedding_bq
          FROM candidates c
          JOIN document_chunks dc
            ON dc.chunk_id = c.chunk_id AND sha256(convert_to(dc.content, 'UTF8')) = c.digest
          JOIN rag_vector_cache vc
            ON vc.owner_id = $1 AND vc.model_fingerprint = $2 AND vc.content_sha256 = c.digest
          ON CONFLICT (chunk_id) DO UPDATE SET
            model_fingerprint = EXCLUDED.model_fingerprint,
            content_sha256 = EXCLUDED.content_sha256,
            embedding_fp16 = EXCLUDED.embedding_fp16,
            embedding_bq = EXCLUDED.embedding_bq,
            indexed_at = CURRENT_TIMESTAMP(3)
          RETURNING chunk_id, content_sha256
        ),
        bumped AS (
          UPDATE rag_vector_cache vc
          SET hit_count = vc.hit_count + counts.hits,
              last_used_at = CURRENT_TIMESTAMP(3)
          FROM (SELECT content_sha256, COUNT(*)::bigint AS hits FROM inserted GROUP BY content_sha256) counts
          WHERE vc.owner_id = $1 AND vc.model_fingerprint = $2 AND vc.content_sha256 = counts.content_sha256
        )
        SELECT chunk_id FROM inserted
      `, [resolvedOwner, fingerprint, remIds, remDigests]);

      if (hydrated.length) {
        recordVectorPoolDedupHits(hydrated.length);
        for (const row of hydrated) cached.add(row.chunk_id);
      }
      return chunks.filter(chunk => !cached.has(chunk.chunk_id));
    },
    writeBatch,
    async write(chunk: Chunk, embedding: number[]) {
      await writeBatch([{ chunk, embedding }]);
    },
    async scores(shortlistLimit = 128) {
      const queryText = JSON.stringify(query);
      if (chunks.length >= BINARY_SCREENING_THRESHOLD && query.length >= 64) {
        // Two-Stage Adaptive Precision Retrieval:
        // Stage 1: 1-bit Binary POPCNT Hamming screening (32x compressed working set)
        // Stage 2: Exact FP16 halfvec inner-product rescoring on Top-M candidates
        const [rows] = await pool.query<{chunk_id: string; score: number}>(`
          WITH coarse AS (
            SELECT e.chunk_id, e.embedding_fp16
            ${matchingEmbeddings}
            ORDER BY bit_count(e.embedding_bq # binary_quantize($4::halfvec)::varbit) ASC
            LIMIT $5
          )
          SELECT chunk_id, LEAST(1, GREATEST(0, -(embedding_fp16 <#> $4::halfvec))) AS score
          FROM coarse
        `, [...params, queryText, shortlistLimit]);
        const scores = new Map(rows.map(row => [row.chunk_id, row.score]));
        return ids.map(id => scores.get(id) ?? 0);
      }

      // Personal / small course corpora: direct exact FP16 halfvec inner product (<#>)
      const [rows] = await pool.query<{chunk_id: string; score: number}>(
        "SELECT e.chunk_id, LEAST(1, GREATEST(0, -(e.embedding_fp16 <#> $4::halfvec))) AS score " + matchingEmbeddings,
        [...params, queryText],
      );
      const scores = new Map(rows.map(row => [row.chunk_id, row.score]));
      return ids.map(id => scores.get(id) ?? 0);
    },
  };
}
