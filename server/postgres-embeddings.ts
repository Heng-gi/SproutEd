import type { DatabasePool } from "./database-types.ts";

type Chunk = { chunk_id: string; content: string; digest: string };

export function postgresEmbeddingIndex<SourceChunk extends Chunk>(pool: DatabasePool, chunks: SourceChunk[], query: number[], modelFingerprint: string) {
  const ids = chunks.map(chunk => chunk.chunk_id);
  const digests = chunks.map(chunk => Buffer.from(chunk.digest, "hex"));
  const fingerprint = Buffer.from(modelFingerprint, "hex");
  const matchingEmbeddings = `
    FROM rag_chunk_embeddings AS e
    JOIN unnest($2::text[], $3::bytea[]) AS requested(chunk_id, digest)
      ON e.chunk_id = requested.chunk_id AND e.content_sha256 = requested.digest
    WHERE e.model_fingerprint = $1`;
  const params = [fingerprint, ids, digests];

  return {
    async missing() {
      const [rows] = await pool.query<{chunk_id: string}>("SELECT e.chunk_id " + matchingEmbeddings, params);
      const cached = new Set(rows.map(row => row.chunk_id));
      return chunks.filter(chunk => !cached.has(chunk.chunk_id));
    },
    async write(chunk: Chunk, embedding: number[]) {
      // Keep the chunk stable until its verified embedding has been written.
      await pool.execute(`
        INSERT INTO rag_chunk_embeddings (chunk_id, model_fingerprint, content_sha256, dimensions, embedding)
        SELECT chunk_id, $1, $2, $3, $4::vector
        FROM document_chunks
        WHERE chunk_id = $5 AND sha256(convert_to(content, 'UTF8')) = $2
        FOR SHARE
        ON CONFLICT (chunk_id) DO UPDATE SET
          model_fingerprint = EXCLUDED.model_fingerprint,
          content_sha256 = EXCLUDED.content_sha256,
          dimensions = EXCLUDED.dimensions,
          embedding = EXCLUDED.embedding,
          indexed_at = CURRENT_TIMESTAMP(3)
      `, [fingerprint, Buffer.from(chunk.digest, "hex"), embedding.length, JSON.stringify(embedding), chunk.chunk_id]);
    },
    async scores() {
      const [rows] = await pool.query<{chunk_id: string; score: number}>(
        "SELECT e.chunk_id, LEAST(1, GREATEST(0, -(e.embedding <#> $4::vector))) AS score " + matchingEmbeddings,
        [...params, JSON.stringify(query)],
      );
      const scores = new Map(rows.map(row => [row.chunk_id, row.score]));
      return ids.map(id => scores.get(id) ?? 0);
    },
  };
}
