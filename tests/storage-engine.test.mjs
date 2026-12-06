import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  casBlobPath,
  commitFileToCas,
  gcCasStore,
  inspectCasStorage,
  resetCasRuntimeTelemetry,
  scrubCasStore,
  storeCasPreview,
  tryPublishCasPreview,
} from "../server/cas-store.ts";
import { keywordScores } from "../server/retrieval.ts";
import { clearRetrievalCaches, getRetrievalTelemetry, sha256Hex } from "../server/retrieval-cache.ts";

test("CAS deduplicates identical uploads via hard links, detects bit-rot on scrub, and reclaims unreferenced blobs", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "ail-cas-test-"));
  resetCasRuntimeTelemetry();
  try {
    const userA = randomUUID();
    const userB = randomUUID();
    await mkdir(path.join(root, userA), { recursive: true });
    await mkdir(path.join(root, userB), { recursive: true });

    const payload = randomBytes(128 * 1024);
    const sha = createHash("sha256").update(payload).digest("hex");

    // Upload 1: userA/doc1 (unique write)
    const tmp1 = path.join(root, userA, "." + randomUUID());
    await writeFile(tmp1, payload);
    const r1 = await commitFileToCas(root, tmp1, path.join(root, userA, "doc1"), sha, payload.length);
    await unlink(tmp1);
    assert.equal(r1.deduplicated, false);

    // Upload 2: userA/doc2 (duplicate in same account)
    const tmp2 = path.join(root, userA, "." + randomUUID());
    await writeFile(tmp2, payload);
    const r2 = await commitFileToCas(root, tmp2, path.join(root, userA, "doc2"), sha, payload.length);
    await unlink(tmp2);
    assert.equal(r2.deduplicated, true);

    // Upload 3: userB/doc1 (duplicate across tenants)
    const tmp3 = path.join(root, userB, "." + randomUUID());
    await writeFile(tmp3, payload);
    const r3 = await commitFileToCas(root, tmp3, path.join(root, userB, "doc1"), sha, payload.length);
    await unlink(tmp3);
    assert.equal(r3.deduplicated, true);

    // Verify all 3 logical paths share the exact same physical inode when hard links are supported
    if (r1.usedHardLink && r2.usedHardLink && r3.usedHardLink) {
      const s1 = await stat(path.join(root, userA, "doc1"), { bigint: true });
      const s2 = await stat(path.join(root, userA, "doc2"), { bigint: true });
      const s3 = await stat(path.join(root, userB, "doc1"), { bigint: true });
      assert.equal(s1.ino, s2.ino);
      assert.equal(s1.ino, s3.ino);
      assert.equal(Number(s1.nlink), 4); // 1 CAS blob + 3 tenant links
    }

    // Inspect system-wide dedup ratio: 3 logical copies vs 1 physical copy = 3.0x
    const stats = await inspectCasStorage(root);
    assert.equal(stats.logicalFiles, 3);
    assert.equal(stats.physicalUniqueFiles, 1);
    assert.equal(stats.logicalBytes, payload.length * 3);
    assert.equal(stats.physicalBytes, payload.length);
    assert.equal(stats.deduplicationRatio, 3);
    assert.ok(stats.savedPercent > 66);

    // CAS preview cache round-trip
    const fakePdf = path.join(root, "rendered.pdf");
    await writeFile(fakePdf, "%PDF-1.7\nMock preview content\n");
    await storeCasPreview(root, sha, fakePdf);
    const targetPreview = path.join(root, userB, ".doc1.preview.pdf");
    const previewHit = await tryPublishCasPreview(
      root,
      path.join(root, userB, "doc1"),
      targetPreview,
      async work => { await work(); },
    );
    assert.equal(previewHit.hit, true);
    assert.equal(await readFile(targetPreview, "utf8"), "%PDF-1.7\nMock preview content\n");

    // Clean integrity scrub
    const cleanScrub = await scrubCasStore(root, { gcGraceMs: 0 });
    assert.equal(cleanScrub.scannedBlobs, 1);
    assert.equal(cleanScrub.verifiedBlobs, 1);
    assert.deepEqual(cleanScrub.corruptedBlobs, []);
    assert.equal(cleanScrub.gcReclaimedBlobs, 0);

    // Simulate silent disk bit-rot on CAS blob and verify scrub catches it
    const blob = casBlobPath(root, sha);
    const corrupted = Buffer.from(payload);
    corrupted[0] ^= 0xff;
    await writeFile(blob, corrupted);
    const badScrub = await scrubCasStore(root, { gcGraceMs: 0 });
    assert.deepEqual(badScrub.corruptedBlobs, [sha]);

    // Remove all tenant references and verify refcount GC reclaims the orphaned CAS blob
    await unlink(path.join(root, userA, "doc1"));
    await unlink(path.join(root, userA, "doc2"));
    await unlink(path.join(root, userB, "doc1"));
    await unlink(targetPreview);
    const gc = await gcCasStore(root, 0);
    assert.equal(gc.reclaimedBlobs, 1);
    assert.equal(gc.reclaimedPreviews, 1);
    await assert.rejects(stat(blob), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("BM25 content-addressed LRU term-frequency cache preserves exact scores and hits cache on repeated queries", () => {
  clearRetrievalCaches();
  const chunks = [
    { content: "PostgreSQL 使用 MVCC 多版本并发控制与 WAL 预写日志保障事务 ACID 特性。" },
    { content: "B+ 树索引通过有序叶子链表支持高效的范围查询与磁盘页预读。" },
    { content: "pgvector 支持 halfvec 半精度浮点向量，可在保持高召回率的同时将存储空间减半。" },
    { content: "内容寻址存储 CAS 基于 SHA-256 摘要实现跨文档零拷贝去重与静默位翻转校验。" },
  ].map(c => ({ ...c, digest: sha256Hex(c.content) }));

  const coldScores = keywordScores("halfvec 半精度向量存储", chunks);
  const afterCold = getRetrievalTelemetry();
  assert.equal(afterCold.bm25ChunkCacheMisses, 4);
  assert.equal(afterCold.bm25ChunkCacheHits, 0);
  assert.equal(coldScores[2], 1); // Highest normalized score on chunk #2

  const warmScores = keywordScores("halfvec 半精度向量存储", chunks);
  const afterWarm = getRetrievalTelemetry();
  assert.equal(afterWarm.bm25ChunkCacheHits, 4);
  assert.equal(afterWarm.bm25ChunkCacheMisses, 4);
  assert.deepEqual(warmScores, coldScores);
});
