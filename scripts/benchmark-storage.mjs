/**
 * Reproducible Storage4AI, TreeMem-Store & Secure CAS Benchmark Suite
 * Runs live against PostgreSQL 17 + pgvector 0.8.2 and local disk filesystem.
 * Covers:
 *   1. TreeMem-Store: 1,000-node deep (12-level) hierarchical conversation tree
 *      - Dual Path Index vs WITH RECURSIVE (ancestor & subtree queries)
 *      - CoW-Merkle storage compression vs naive per-branch full snapshots
 *      - Sibling KV-Cache byte-identical prefix sharing ratio
 *      - TreeMem-Rank hierarchical memory recall (deep ancestor + sibling vs pollution)
 *   2. Three-Tier Adaptive Precision Vector Engine (10,000 x 1,536-dim vectors):
 *      - FP32 (vector) vs FP16 (halfvec) vs 1-bit Binary POPCNT (varbit) + FP16 rescore
 *      - Plus rag_vector_cache zero-API-call hydration
 *   3. CAS Content-Addressed Deduplication, Office Preview Cache & Bit-Rot Scrubbing
 *   4. BM25 Content-Addressed TF-LRU Cache (200..2000 chunks)
 *   5. Batched Multi-Row INSERT vs Single-Row INSERT (100..1000 chunks)
 *   6. AES-256-GCM + HKDF + AAD Credential Vault & End-to-End API Verification
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import http from "node:http";
import { connectDatabase, dataDirectory, removeWorkspace, transaction } from "../server/database.ts";
import { createApi } from "../server/api.ts";
import { commitFileToCas, gcCasStore, inspectCasStorage, resetCasRuntimeTelemetry, scrubCasStore, storeCasPreview, tryPublishCasPreview } from "../server/cas-store.ts";
import { keywordScores } from "../server/retrieval.ts";
import { clearRetrievalCaches, getRetrievalTelemetry, sha256Hex } from "../server/retrieval-cache.ts";
import { createAISettings } from "../server/ai-settings.ts";
import { signingKey } from "../server/accounts.ts";
import { buildMemoryCapsule, computeMerkleHash, packMultiResolutionMemory, queryTreeMemory, syncConversationTreeMemory } from "../server/treemem-store.ts";
import { workspaceChanges } from "../src/workspaceChanges.js";
import { branchAncestors, branchContext } from "../src/learningMemory.js";

function deterministicVector(seed, dims) {
  const vec = new Array(dims);
  let x = seed >>> 0;
  let normSq = 0;
  for (let i = 0; i < dims; i++) {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    const v = (x / 0xffffffff) * 2 - 1;
    vec[i] = v;
    normSq += v * v;
  }
  const inv = 1 / Math.sqrt(normSq);
  for (let i = 0; i < dims; i++) vec[i] *= inv;
  return vec;
}

function deterministicBitString(vec) {
  let out = "";
  for (let i = 0; i < vec.length; i++) out += vec[i] >= 0 ? "1" : "0";
  return out;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(3));
}

async function benchTreeMemHierarchical(pool) {
  const userId = randomUUID();
  const courseId = userId + ":treemem-course";
  const folderId = userId + ":treemem-folder";
  const docId = userId + ":treemem-doc";
  const totalNodes = 1000;
  const maxDepth = 12;

  const domainTopics = [
    ["B+树索引结构", "叶子节点通过双向链表串联支持高效范围扫描与顺序预读，非叶节点仅存路由键。"],
    ["缓冲池置换策略", "LRU-K算法记录页面最近K次访问时间戳，有效抵抗全表扫描导致的缓存污染。"],
    ["MVCC多版本并发控制", "PostgreSQL利用xmin与xmax事务快照实现读写互不阻塞的快照隔离。"],
    ["WAL预写日志与检查点", "所有脏页刷盘前必须先将重做日志顺序落盘，崩溃恢复时从最近Checkpoint重放。"],
    ["SSD闪存转换层FTL", "闪存页写入前须先块擦除，FTL通过异地更新、磨损均衡与垃圾回收延长寿命。"],
    ["内容寻址去重存储", "基于SHA-256内容摘要消除重复块，结合硬链接与位翻转巡检保障数据完整性。"],
    ["半精度与二值向量量化", "1-bit二值量化配合硬件POPCNT粗筛与FP16精排可实现32倍内存压缩与极低延迟。"],
    ["LSM-Tree写放大优化", "顺序追加MemTable并分层Compaction归并SSTable，将随机写转化为顺序写。"],
    ["纠删码与RAID容错", "Reed-Solomon纠删码在较低冗余比下提供多盘同时失效的数据重建能力。"],
    ["分布式一致性协议Raft", "通过领导者选举与日志复制状态机保障多副本存储集群的强一致性。"],
  ];

  // Build a realistic 1,000-node deep branching study conversation tree:
  // A 12-level spine + 4-way sibling fanout (typical learner asking 3-5 follow-ups per parent)
  const nodes = [];
  const depthBuckets = Array.from({ length: maxDepth }, () => []);
  const parentCandidates = [];
  for (let i = 0; i < totalNodes; i++) {
    const id = `tm-${i}`;
    let parent = null;
    let depth = 0;
    if (i > 0) {
      if (i < maxDepth) {
        parent = `tm-${i - 1}`;
        depth = i;
      } else {
        // Assign ~4 children per internal parent node so sibling fanout matches real study trees
        const parentSlot = Math.floor((i - maxDepth) / 4) % parentCandidates.length;
        const chosen = parentCandidates[parentSlot];
        parent = chosen.id;
        depth = chosen.depth + 1;
      }
    }
    depthBuckets[depth].push(id);
    if (depth < maxDepth - 1 && parentCandidates.length < 220) {
      parentCandidates.push({ id, depth });
    }
    const [topic, fact] = domainTopics[i % domainTopics.length];
    const uniqueTag = `NODE_${i}_D${depth}`;
    nodes.push({
      id,
      course: "treemem-course",
      doc: "treemem-doc",
      parent,
      depth,
      title: `${topic} · 分支#${i}`,
      learningConclusion: `[${uniqueTag}] ${fact} 在第 ${depth} 层追问中推导出核心结论参数 K=${(i % 7) + 2}。`,
      messages: [
        { role: "user", text: `请深入分析 ${topic} 在第 ${depth} 层分支 ${uniqueTag} 的底层存储权衡？` },
        { role: "assistant", text: `针对 ${uniqueTag}：${fact} 同时需要平衡写放大、空间放大与读放大三者开销。` },
      ],
    });
  }

  try {
    await transaction(pool, async conn => {
      await conn.execute(
        "INSERT INTO users (user_id, username, password_hash, display_name, workspace_version) VALUES (?,?,?,?,1)",
        [userId, "tm_" + userId.slice(0, 8), "00:00", "TreeMem Bench"],
      );
      await conn.execute("INSERT INTO courses (course_id, owner_id, name) VALUES (?,?,?)", [courseId, userId, "Advanced Storage Systems"]);
      await conn.execute("INSERT INTO folders (folder_id, course_id, name) VALUES (?,?,?)", [folderId, courseId, "Uncategorized"]);
      await conn.execute(
        "INSERT INTO documents (document_id, folder_id, uploader_id, title, file_uri, file_type, file_size, status) VALUES (?,?,?,?,?,?,?,?)",
        [docId, folderId, userId, "StorageSystems.pdf", "cas://tm", "PDF", 2048000, "ready"],
      );

      // Batch insert 1,000 conversations and hierarchy edges
      const batchSize = 100;
      for (let s = 0; s < nodes.length; s += batchSize) {
        const slice = nodes.slice(s, s + batchSize);
        await conn.execute(
          "INSERT INTO conversations (conversation_id, course_id, title, created_by) VALUES " +
            slice.map(() => "(?,?,?,?)").join(","),
          slice.flatMap(n => [userId + ":" + n.id, courseId, n.title, userId]),
        );
        const edges = slice.filter(n => n.parent);
        if (edges.length) {
          await conn.execute(
            "INSERT INTO conversation_hierarchy (conversation_id, parent_id) VALUES " +
              edges.map(() => "(?,?)").join(","),
            edges.flatMap(n => [userId + ":" + n.id, userId + ":" + n.parent]),
          );
        }
      }
    });

    // 1. Measure initial TreeMem sync vs incremental 1-node edit CoW fast path
    const tSyncFull = performance.now();
    let fullSync;
    await transaction(pool, async conn => {
      fullSync = await syncConversationTreeMemory(conn, userId, { chats: nodes, courses: [{ id: "treemem-course" }] });
    });
    const fullSyncMs = performance.now() - tSyncFull;

    // Modify ONLY 1 leaf node out of 1,000 -> CoW-Merkle MUST skip 999 unchanged nodes!
    const leafIdx = nodes.length - 1;
    nodes[leafIdx].learningConclusion += " 补充实验结论：顺序刷盘可降延 60%。";
    const tSyncIncr = performance.now();
    let incrSync;
    await transaction(pool, async conn => {
      incrSync = await syncConversationTreeMemory(conn, userId, { chats: nodes, courses: [{ id: "treemem-course" }] });
    });
    const incrSyncMs = performance.now() - tSyncIncr;

    // Refresh PostgreSQL planner statistics so B-Tree indexes are evaluated under true production conditions
    await pool.query("ANALYZE conversations; ANALYZE conversation_hierarchy; ANALYZE conversation_memory_nodes;");

    // 2. Benchmark Ancestor Lookup (depth 11 leaves) & Subtree Lookup (depth 1 internal nodes):
    //    Traditional WITH RECURSIVE Adjacency List vs TreeMem Dual Topological Index
    const deepLeaves = depthBuckets[maxDepth - 1].slice(0, 20);
    const recAncLat = [];
    const tmAncLat = [];
    for (const leaf of deepLeaves) {
      const scoped = userId + ":" + leaf;
      const t0 = performance.now();
      await pool.query(`
        WITH RECURSIVE anc(id, depth) AS (
          SELECT parent_id, 1 FROM conversation_hierarchy WHERE conversation_id = $1
          UNION ALL
          SELECT h.parent_id, a.depth + 1 FROM conversation_hierarchy h JOIN anc a ON h.conversation_id = a.id
        )
        SELECT c.conversation_id, c.title, a.depth FROM anc a JOIN conversations c ON c.conversation_id = a.id
      `, [scoped]);
      recAncLat.push(performance.now() - t0);

      const t1 = performance.now();
      await pool.query(`
        SELECT m.conversation_id, m.depth, m.l1_summary
        FROM conversation_memory_nodes t
        JOIN conversation_memory_nodes m ON m.conversation_id = ANY(t.path_ids)
        WHERE t.conversation_id = $1 AND t.owner_id = $2 AND m.conversation_id <> t.conversation_id
      `, [scoped, userId]);
      tmAncLat.push(performance.now() - t1);
    }

    const subtreeRoots = depthBuckets[1].slice(0, 10);
    const recSubLat = [];
    const tmSubLat = [];
    let avgSubtreeSize = 0;
    for (const subRoot of subtreeRoots) {
      const scoped = userId + ":" + subRoot;
      const t0 = performance.now();
      const [rRows] = await pool.query(`
        WITH RECURSIVE sub(id) AS (
          SELECT conversation_id FROM conversation_hierarchy WHERE parent_id = $1
          UNION ALL
          SELECT h.conversation_id FROM conversation_hierarchy h JOIN sub s ON h.parent_id = s.id
        )
        SELECT c.conversation_id, c.title FROM sub s JOIN conversations c ON c.conversation_id = s.id
      `, [scoped]);
      recSubLat.push(performance.now() - t0);
      avgSubtreeSize += rRows.length;

      const t1 = performance.now();
      const [mRows] = await pool.query(`
        WITH root AS (
          SELECT path_key FROM conversation_memory_nodes WHERE conversation_id = $1 AND owner_id = $2
        )
        SELECT m.conversation_id, m.depth, m.l2_anchor
        FROM conversation_memory_nodes m
        WHERE m.owner_id = $2
          AND m.path_key >= (SELECT path_key || '/' FROM root)
          AND m.path_key < (SELECT path_key || '0' FROM root)
      `, [scoped, userId]);
      tmSubLat.push(performance.now() - t1);
      if (mRows.length !== rRows.length) throw new Error(`Subtree mismatch: ${mRows.length} vs ${rRows.length}`);
    }
    avgSubtreeSize = Number((avgSubtreeSize / subtreeRoots.length).toFixed(1));

    // 3. Measure CoW-Merkle storage footprint vs Naive Per-Branch Full Ancestor Context Snapshot
    const [[cowRow]] = await pool.query(`
      SELECT
        COUNT(*)::bigint AS total_nodes,
        SUM(octet_length(l0_content) + octet_length(l1_summary) + octet_length(l2_anchor))::bigint AS cow_bytes,
        SUM(octet_length(l0_content))::bigint AS cow_l0_only_bytes,
        SUM((depth + 1) * octet_length(l0_content))::bigint AS naive_snapshot_bytes,
        AVG(depth)::numeric(6,2) AS avg_depth
      FROM conversation_memory_nodes
      WHERE owner_id = $1
    `, [userId]);

    // 4. Measure Sibling KV-Cache Byte-Identical Prefix Sharing across the entire 1,000-node tree
    const [[kvStats]] = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE parent_merkle_hash IS NOT NULL)::bigint AS non_root_nodes,
        COUNT(DISTINCT parent_merkle_hash) FILTER (WHERE parent_merkle_hash IS NOT NULL)::bigint AS unique_parent_prefixes
      FROM conversation_memory_nodes
      WHERE owner_id = $1
    `, [userId]);

    // Verify LIVE queryTreeMemory byte-identical prefix across siblings of the same parent
    const parentTarget = depthBuckets[5][0];
    const siblingChildren = nodes.filter(n => n.parent === parentTarget);
    const liveMemLatencies = [];
    const prefixHashes = new Set();
    for (const child of siblingChildren.slice(0, 6)) {
      const res = await queryTreeMemory(pool, userId, child.id, `请结合 B+树索引 与 MVCC 说明 ${child.title}`, { tokenBudget: 800 });
      liveMemLatencies.push(res.latencyMs);
      prefixHashes.add(res.kvPrefixHash);
    }
    const siblingPrefixByteIdentical = prefixHashes.size === 1 && siblingChildren.length >= 2;

    // 5. Hierarchical Memory Quality Evaluation (TreeMem-Rank vs Naive Linear Branch Truncation)
    //    Build a controlled 10-level deep study tree with:
    //    - Root (depth 0): planted critical fact "ROOT_FACT_BPLUS_FILL_70"
    //    - Level 5 Ancestor: planted fact "MID_FACT_WAL_LSN"
    //    - Direct Sibling of target leaf (depth 9): planted insight "SIBLING_INSIGHT_LRU_K_PIN"
    //    - 12 unrelated distant cousin branches (noise)
    const evalChats = [];
    for (let d = 0; d <= 9; d++) {
      const id = `eval-d${d}`;
      let extra = "";
      if (d === 0) extra = "核心定义 ROOT_FACT_BPLUS_FILL_70：B+树节点分裂后默认维持 70% 填充因子以优化顺序范围扫描。";
      if (d === 5) extra = "关键推导 MID_FACT_WAL_LSN：脏页落盘必须保证 PageLSN 小于等于已刷盘的 FlushedLSN。";
      evalChats.push({
        id,
        course: "eval",
        doc: "doc1",
        parent: d === 0 ? null : `eval-d${d - 1}`,
        title: `第${d}层存储原理分支`,
        learningConclusion: extra || `第 ${d} 层常规背景讨论：关于存储层级与缓冲区管理的基本概念说明（${"填充上下文文本".repeat(16)}）。`,
        messages: [
          { role: "user", text: `第 ${d} 层提问：${extra || "讨论一般存储参数设置。"}` },
          { role: "assistant", text: `第 ${d} 层详细解答：${extra || "一般性背景推导过程".repeat(25)}` },
        ],
      });
    }
    // Add relevant direct sibling of eval-d9 (shares parent eval-d8!)
    evalChats.push({
      id: "eval-sib-rel",
      course: "eval",
      doc: "doc1",
      parent: "eval-d8",
      title: "兄弟分支：缓冲池固定页与填充因子协同",
      learningConclusion: "兄弟结论 SIBLING_INSIGHT_LRU_K_PIN：高填充因子结合 LRU-K 固定热点叶页可降低 40% 缺页率。",
      messages: [
        { role: "user", text: "填充因子与 LRU-K 固定页有什么协同作用？" },
        { role: "assistant", text: "SIBLING_INSIGHT_LRU_K_PIN：高填充因子结合 LRU-K 固定热点叶页可降低 40% 缺页率。" },
      ],
    });
    // Add 12 unrelated cousin noise branches under depth 1..3
    for (let k = 0; k < 12; k++) {
      evalChats.push({
        id: `eval-noise-${k}`,
        course: "eval",
        doc: "doc2",
        parent: `eval-d${(k % 3) + 1}`,
        title: `无关分支：SQL 范式分解 #${k}`,
        learningConclusion: `NOISE_BCNF_${k}：第三范式与 BCNF 函数依赖分解案例。`,
        messages: [{ role: "user", text: `解释 BCNF 分解 #${k}` }, { role: "assistant", text: `NOISE_BCNF_${k} 范式理论说明。` }],
      });
    }

    const targetEval = evalChats.find(c => c.id === "eval-d9");
    const evalQuery = "请问 B+树节点 70% 填充因子、PageLSN 刷盘约束以及 LRU-K 热点叶页固定如何协同优化？";

    // Baseline: Existing linear branchContext(branchAncestors) (character-budget truncated, no sibling awareness)
    const naiveContext = JSON.stringify(branchContext(branchAncestors(evalChats, targetEval)));
    const naiveRecallRoot = naiveContext.includes("ROOT_FACT_BPLUS_FILL_70");
    const naiveRecallMid = naiveContext.includes("MID_FACT_WAL_LSN");
    const naiveRecallSibling = naiveContext.includes("SIBLING_INSIGHT_LRU_K_PIN");
    const naiveHits = Number(naiveRecallRoot) + Number(naiveRecallMid) + Number(naiveRecallSibling);

    // TreeMem-Rank: Multi-resolution CoW-Merkle + Topological Kernel under tight 650-token budget
    const evalNodes = evalChats.map(c => {
      let depth = 0;
      let cur = c;
      const pathIds = [c.id];
      while (cur.parent) {
        depth += 1;
        cur = evalChats.find(x => x.id === cur.parent);
        pathIds.unshift(cur.id);
      }
      return { chat: c, depth, pathIds, capsule: buildMemoryCapsule(c, depth) };
    });
    const targetNode = evalNodes.find(n => n.chat.id === "eval-d9");
    const otherNodes = evalNodes.filter(n => n.chat.id !== "eval-d9");
    const semScores = keywordScores(evalQuery, otherNodes.map(n => ({ content: n.capsule.l0Content })));
    const evalCandidates = otherNodes.map((n, idx) => {
      const isAncestor = targetNode.pathIds.includes(n.chat.id);
      let common = 0;
      while (common < n.pathIds.length && common < targetNode.pathIds.length && n.pathIds[common] === targetNode.pathIds[common]) common += 1;
      const lcaDepth = Math.max(0, common - 1);
      const treeDist = isAncestor ? targetNode.depth - n.depth : (targetNode.depth - lcaDepth) + (n.depth - lcaDepth);
      const topo = isAncestor ? Math.pow(0.82, treeDist - 1) : 0.65 * Math.pow(0.55, Math.max(0, treeDist - 2));
      const docAff = n.chat.doc === targetNode.chat.doc ? 1.0 : 0.45;
      const sem = semScores[idx];
      return {
        id: n.chat.id, title: n.capsule.l2Anchor, depth: n.depth, isAncestor, treeDistance: treeDist, lcaDepth,
        docAffinity: docAff, semanticScore: sem, topoKernel: topo,
        utilityScore: topo * (0.35 + 0.65 * sem) * (0.75 + 0.25 * docAff),
        l0Content: n.capsule.l0Content, l1Summary: n.capsule.l1Summary, l2Anchor: n.capsule.l2Anchor,
        l0Tokens: n.capsule.l0Tokens, l1Tokens: n.capsule.l1Tokens, l2Tokens: n.capsule.l2Tokens,
        merkleHex: n.capsule.deltaDigest.toString("hex"),
      };
    });
    const packedEval = packMultiResolutionMemory(evalCandidates, "ab".repeat(32), 650);
    const treeMemFullText = packedEval.kvPrefixBlock + "\n" + packedEval.adaptiveSuffixBlock;
    const tmRecallRoot = treeMemFullText.includes("ROOT_FACT_BPLUS_FILL_70");
    const tmRecallMid = treeMemFullText.includes("MID_FACT_WAL_LSN");
    const tmRecallSibling = treeMemFullText.includes("SIBLING_INSIGHT_LRU_K_PIN");
    const tmNoiseLeaked = /NOISE_BCNF_/.test(treeMemFullText);
    const tmHits = Number(tmRecallRoot) + Number(tmRecallMid) + Number(tmRecallSibling);

    const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
    const recAncAvg = avg(recAncLat);
    const tmAncAvg = avg(tmAncLat);
    const recSubAvg = avg(recSubLat);
    const tmSubAvg = avg(tmSubLat);
    const cowBytes = Number(cowRow.cow_bytes);
    const cowL0Bytes = Number(cowRow.cow_l0_only_bytes);
    const naiveBytes = Number(cowRow.naive_snapshot_bytes);
    const nonRoots = Number(kvStats.non_root_nodes);
    const uniquePrefixes = Number(kvStats.unique_parent_prefixes);

    return {
      totalNodes,
      maxDepth: maxDepth - 1,
      avgDepth: Number(cowRow.avg_depth),
      fullSyncMs: Number(fullSyncMs.toFixed(2)),
      incremental1NodeEditMs: Number(incrSyncMs.toFixed(2)),
      incrementalNodesWritten: incrSync.written,
      incrementalNodesSkipped: incrSync.skippedUnchanged,
      ancestorQuery: {
        recursiveCteAvgMs: Number(recAncAvg.toFixed(3)),
        treeMemPathAvgMs: Number(tmAncAvg.toFixed(3)),
        speedupRatio: Number((recAncAvg / Math.max(tmAncAvg, 0.001)).toFixed(2)),
      },
      subtreeQuery: {
        avgSubtreeSize,
        recursiveCteAvgMs: Number(recSubAvg.toFixed(3)),
        treeMemPathAvgMs: Number(tmSubAvg.toFixed(3)),
        speedupRatio: Number((recSubAvg / Math.max(tmSubAvg, 0.001)).toFixed(2)),
      },
      cowStorage: {
        naiveFullSnapshotBytes: naiveBytes,
        cowDeltaL0Bytes: cowL0Bytes,
        cowMultiResBytes: cowBytes,
        cowL0SavingPercent: Number((((naiveBytes - cowL0Bytes) / naiveBytes) * 100).toFixed(2)),
        cowMultiResSavingPercent: Number((((naiveBytes - cowBytes) / naiveBytes) * 100).toFixed(2)),
      },
      kvCachePrefixSharing: {
        nonRootBranches: nonRoots,
        uniqueParentPrefixes: uniquePrefixes,
        prefixReuseRatePercent: Number((((nonRoots - uniquePrefixes) / Math.max(nonRoots, 1)) * 100).toFixed(2)),
        siblingPrefixByteIdentical,
        liveQueryTreeMemAvgMs: Number(avg(liveMemLatencies).toFixed(2)),
      },
      memoryQualityEval: {
        tokenBudget: 650,
        treeMemTokensUsed: packedEval.totalTokens,
        naiveLinearRecallPercent: Number(((naiveHits / 3) * 100).toFixed(1)),
        naiveDetails: { root: naiveRecallRoot, midAncestor: naiveRecallMid, sibling: naiveRecallSibling },
        treeMemRecallPercent: Number(((tmHits / 3) * 100).toFixed(1)),
        treeMemDetails: { root: tmRecallRoot, midAncestor: tmRecallMid, sibling: tmRecallSibling, noisePolluted: tmNoiseLeaked },
      },
    };
  } finally {
    await transaction(pool, async conn => {
      await removeWorkspace(conn, userId);
      await conn.execute("DELETE FROM users WHERE user_id = ?", [userId]);
    });
  }
}

async function benchThreeTierVector10K(pool) {
  const userId = randomUUID();
  const courseId = userId + ":v10k-course";
  const folderId = userId + ":v10k-folder";
  const docId = userId + ":v10k-doc";
  const docDupId = userId + ":v10k-doc-dup";
  const vectorCount = 10000;
  const dims = 1536;
  const fingerprint = Buffer.from(sha256Hex("bench-3tier-10k-1536"), "hex");

  try {
    await transaction(pool, async conn => {
      await conn.execute(
        "INSERT INTO users (user_id, username, password_hash, display_name, workspace_version) VALUES (?,?,?,?,1)",
        [userId, "v10k_" + userId.slice(0, 8), "00:00", "Vector10K Bench"],
      );
      await conn.execute("INSERT INTO courses (course_id, owner_id, name) VALUES (?,?,?)", [courseId, userId, "10K Vector Course"]);
      await conn.execute("INSERT INTO folders (folder_id, course_id, name) VALUES (?,?,?)", [folderId, courseId, "Uncategorized"]);
      await conn.execute(
        "INSERT INTO documents (document_id, folder_id, uploader_id, title, file_uri, file_type, file_size, status) VALUES (?,?,?,?,?,?,?,?)",
        [docId, folderId, userId, "BigCorpus.pdf", "cas://v10k", "PDF", 50 * 1024 * 1024, "ready"],
      );
      await conn.execute(
        "INSERT INTO documents (document_id, folder_id, uploader_id, title, file_uri, file_type, file_size, status) VALUES (?,?,?,?,?,?,?,?)",
        [docDupId, folderId, userId, "BigCorpus_Dup.pdf", "cas://v10k", "PDF", 50 * 1024 * 1024, "ready"],
      );
    });

    // Generate 10,000 clustered + semantic vectors (100 clusters of 100 chunks, realistic course topic distribution!)
    const numClusters = 100;
    const centroids = Array.from({ length: numClusters }, (_, c) => deterministicVector(5000 + c, dims));

    // Bulk load 10,000 chunks + 3-tier vectors (FP32, FP16, 1-bit BQ) in fast PostgreSQL batches
    const batchSize = 200;
    await pool.query(`
      CREATE UNLOGGED TABLE IF NOT EXISTS _bench_fp32_vectors (
        chunk_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
        embedding vector NOT NULL
      )
    `);
    await pool.query("DELETE FROM _bench_fp32_vectors WHERE chunk_id LIKE $1", [userId + ":%"]);

    const sample1000Contents = [];
    for (let start = 0; start < vectorCount; start += batchSize) {
      const ids = [];
      const indices = [];
      const pages = [];
      const contents = [];
      const shas = [];
      const vecTexts = [];
      const bitStrings = [];
      for (let i = start; i < Math.min(vectorCount, start + batchSize); i++) {
        const centroid = centroids[i % numClusters];
        const noise = deterministicVector(100000 + i, dims);
        const vec = new Array(dims);
        let normSq = 0;
        for (let d = 0; d < dims; d++) {
          const val = 0.72 * centroid[d] + 0.28 * noise[d];
          vec[d] = val;
          normSq += val * val;
        }
        const inv = 1 / Math.sqrt(normSq);
        for (let d = 0; d < dims; d++) vec[d] *= inv;

        const cid = `${userId}:v-${i}`;
        const text = `大规模存储课程知识块 #${i}（主题簇 ${i % numClusters}）：三层自适应精度向量检索测试样本。`;
        ids.push(cid);
        indices.push(i);
        pages.push((i % 200) + 1);
        contents.push(text);
        shas.push(Buffer.from(sha256Hex(text), "hex"));
        vecTexts.push("[" + vec.map(v => v.toFixed(5)).join(",") + "]");
        bitStrings.push(deterministicBitString(vec));
        if (i < 1000) sample1000Contents.push({ i, text });
      }
      await pool.query(`
        INSERT INTO document_chunks (chunk_id, document_id, chunk_index, page_number, content)
        SELECT id, $1, idx, pg, txt
        FROM unnest($2::text[], $3::bigint[], $4::bigint[], $5::text[]) AS t(id, idx, pg, txt)
      `, [docId, ids, indices, pages, contents]);

      await pool.query(`
        INSERT INTO rag_chunk_embeddings (chunk_id, model_fingerprint, content_sha256, embedding_fp16, embedding_bq)
        SELECT id, $1, sha, vec::halfvec, bq::varbit
        FROM unnest($2::text[], $3::bytea[], $4::text[], $5::text[]) AS t(id, sha, vec, bq)
      `, [fingerprint, ids, shas, vecTexts, bitStrings]);

      await pool.query(`
        INSERT INTO _bench_fp32_vectors (chunk_id, embedding)
        SELECT id, vec::vector
        FROM unnest($1::text[], $2::text[]) AS t(id, vec)
      `, [ids, vecTexts]);

      if (start < 1000) {
        await pool.query(`
          INSERT INTO rag_vector_cache (owner_id, model_fingerprint, content_sha256, embedding_fp16, embedding_bq)
          SELECT $1, $2, sha, vec::halfvec, bq::varbit
          FROM unnest($3::bytea[], $4::text[], $5::text[]) AS t(sha, vec, bq)
          ON CONFLICT DO NOTHING
        `, [userId, fingerprint, shas, vecTexts, bitStrings]);
      }
    }

    const [[sizeRow]] = await pool.query(`
      SELECT
        COUNT(*)::bigint AS count,
        (SELECT SUM(pg_column_size(embedding))::bigint FROM _bench_fp32_vectors WHERE chunk_id LIKE $1) AS fp32_bytes,
        SUM(pg_column_size(embedding_fp16))::bigint AS fp16_bytes,
        SUM(pg_column_size(embedding_bq))::bigint AS bq_bytes
      FROM rag_chunk_embeddings
      WHERE chunk_id LIKE $1
    `, [userId + ":%"]);

    // Run 20 realistic queries (each aligned with a topic cluster + small query perturbation)
    const fp32Lat = [];
    const fp16Lat = [];
    const twoStage128Lat = [];
    const twoStage256Lat = [];
    let recallFp16 = 0;
    let recallBq128 = 0;
    let recallBq256 = 0;
    let maxCosErrFp16 = 0;

    for (let q = 0; q < 20; q++) {
      const centroid = centroids[(q * 5) % numClusters];
      const noise = deterministicVector(900000 + q, dims);
      const qVec = new Array(dims);
      let normSq = 0;
      for (let d = 0; d < dims; d++) {
        const val = 0.78 * centroid[d] + 0.22 * noise[d];
        qVec[d] = val;
        normSq += val * val;
      }
      const inv = 1 / Math.sqrt(normSq);
      for (let d = 0; d < dims; d++) qVec[d] *= inv;
      const qVecText = "[" + qVec.map(v => v.toFixed(5)).join(",") + "]";
      const qBitStr = deterministicBitString(qVec);

      // Baseline 1: Full FP32 exact scan
      const t32 = performance.now();
      const [rows32] = await pool.query(`
        SELECT chunk_id, -(embedding <#> $2::vector) AS score
        FROM _bench_fp32_vectors
        WHERE chunk_id LIKE $1
        ORDER BY embedding <#> $2::vector
        LIMIT 10
      `, [userId + ":%", qVecText]);
      fp32Lat.push(performance.now() - t32);

      // Baseline 2: Full FP16 scan
      const t16 = performance.now();
      const [rows16] = await pool.query(`
        SELECT chunk_id, -(embedding_fp16 <#> $2::halfvec) AS score
        FROM rag_chunk_embeddings
        WHERE chunk_id LIKE $1
        ORDER BY embedding_fp16 <#> $2::halfvec
        LIMIT 10
      `, [userId + ":%", qVecText]);
      fp16Lat.push(performance.now() - t16);

      // Three-Tier Two-Stage (1-bit POPCNT Top-128 -> FP16 exact Top-10)
      const tB128 = performance.now();
      const [rowsB128] = await pool.query(`
        WITH coarse AS (
          SELECT chunk_id, embedding_fp16
          FROM rag_chunk_embeddings
          WHERE chunk_id LIKE $1
          ORDER BY bit_count(embedding_bq # $2::varbit) ASC
          LIMIT 128
        )
        SELECT chunk_id, -(embedding_fp16 <#> $3::halfvec) AS score
        FROM coarse
        ORDER BY embedding_fp16 <#> $3::halfvec
        LIMIT 10
      `, [userId + ":%", qBitStr, qVecText]);
      twoStage128Lat.push(performance.now() - tB128);

      // Three-Tier Two-Stage (1-bit POPCNT Top-256 -> FP16 exact Top-10)
      const tB256 = performance.now();
      const [rowsB256] = await pool.query(`
        WITH coarse AS (
          SELECT chunk_id, embedding_fp16
          FROM rag_chunk_embeddings
          WHERE chunk_id LIKE $1
          ORDER BY bit_count(embedding_bq # $2::varbit) ASC
          LIMIT 256
        )
        SELECT chunk_id, -(embedding_fp16 <#> $3::halfvec) AS score
        FROM coarse
        ORDER BY embedding_fp16 <#> $3::halfvec
        LIMIT 10
      `, [userId + ":%", qBitStr, qVecText]);
      twoStage256Lat.push(performance.now() - tB256);

      const truth = new Set(rows32.map(r => r.chunk_id));
      recallFp16 += rows16.filter(r => truth.has(r.chunk_id)).length / 10;
      recallBq128 += rowsB128.filter(r => truth.has(r.chunk_id)).length / 10;
      recallBq256 += rowsB256.filter(r => truth.has(r.chunk_id)).length / 10;

      const score32 = new Map(rows32.map(r => [r.chunk_id, Number(r.score)]));
      for (const r of rows16) {
        if (score32.has(r.chunk_id)) {
          const err = Math.abs(Number(r.score) - score32.get(r.chunk_id));
          if (err > maxCosErrFp16) maxCosErrFp16 = err;
        }
      }
    }

    // Measure 1,000-chunk duplicate document hydration from rag_vector_cache (0 remote API calls)
    const dupIds = sample1000Contents.map(x => `${userId}:dup-${x.i}`);
    const dupDigests = sample1000Contents.map(x => Buffer.from(sha256Hex(x.text), "hex"));
    await pool.query(`
      INSERT INTO document_chunks (chunk_id, document_id, chunk_index, page_number, content)
      SELECT id, $1, idx, 1, txt
      FROM unnest($2::text[], $3::bigint[], $4::text[]) AS t(id, idx, txt)
    `, [docDupId, dupIds, sample1000Contents.map(x => x.i), sample1000Contents.map(x => x.text)]);

    const tHydrate = performance.now();
    const [[hydrated]] = await pool.query(`
      WITH candidates(chunk_id, digest) AS (
        SELECT * FROM unnest($3::text[], $4::bytea[])
      ),
      inserted AS (
        INSERT INTO rag_chunk_embeddings (chunk_id, model_fingerprint, content_sha256, embedding_fp16, embedding_bq)
        SELECT dc.chunk_id, vc.model_fingerprint, vc.content_sha256,
               vc.embedding_fp16, vc.embedding_bq
        FROM candidates c
        JOIN document_chunks dc ON dc.chunk_id = c.chunk_id AND sha256(convert_to(dc.content, 'UTF8')) = c.digest
        JOIN rag_vector_cache vc ON vc.owner_id = $1 AND vc.model_fingerprint = $2 AND vc.content_sha256 = c.digest
        ON CONFLICT (chunk_id) DO NOTHING
        RETURNING chunk_id
      )
      SELECT COUNT(*)::bigint AS count FROM inserted
    `, [userId, fingerprint, dupIds, dupDigests]);
    await pool.query("DROP TABLE IF EXISTS _bench_fp32_vectors");
    const hydrateMs = performance.now() - tHydrate;

    // Batched vs Single-Row INSERT (100 / 500 / 1000 chunks)
    const writeBench = [];
    for (const chunkCount of [100, 500, 1000]) {
      await pool.execute("DELETE FROM document_chunks WHERE document_id = ?", [docDupId]);
      const tSingle0 = performance.now();
      await transaction(pool, async conn => {
        for (let i = 0; i < chunkCount; i++) {
          await conn.execute(
            "INSERT INTO document_chunks (chunk_id, document_id, chunk_index, page_number, content) VALUES (?,?,?,?,?)",
            [`${userId}:ws-${i}`, docDupId, i, (i % 50) + 1, `第 ${i + 1} 段：PostgreSQL 批量写入基准测试分段。`],
          );
        }
      });
      const singleMs = performance.now() - tSingle0;

      await pool.execute("DELETE FROM document_chunks WHERE document_id = ?", [docDupId]);
      const tBatch0 = performance.now();
      await transaction(pool, async conn => {
        for (let start = 0; start < chunkCount; start += 100) {
          const end = Math.min(chunkCount, start + 100);
          const ph = [];
          const vals = [];
          for (let i = start; i < end; i++) {
            ph.push("(?,?,?,?,?)");
            vals.push(`${userId}:wb-${i}`, docDupId, i, (i % 50) + 1, `第 ${i + 1} 段：PostgreSQL 批量写入基准测试分段。`);
          }
          await conn.execute(
            "INSERT INTO document_chunks (chunk_id, document_id, chunk_index, page_number, content) VALUES " + ph.join(","),
            vals,
          );
        }
      });
      const batchMs = performance.now() - tBatch0;
      writeBench.push({
        chunkCount,
        singleRowMs: Number(singleMs.toFixed(2)),
        batchedMs: Number(batchMs.toFixed(2)),
        speedupRatio: Number((singleMs / Math.max(batchMs, 0.01)).toFixed(2)),
      });
    }

    const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
    fp32Lat.sort((a, b) => a - b);
    fp16Lat.sort((a, b) => a - b);
    twoStage128Lat.sort((a, b) => a - b);
    twoStage256Lat.sort((a, b) => a - b);

    const fp32Bytes = Number(sizeRow.fp32_bytes);
    const fp16Bytes = Number(sizeRow.fp16_bytes);
    const bqBytes = Number(sizeRow.bq_bytes);

    return {
      batchedWrites: writeBench,
      threeTierVectors: {
        vectorCount,
        dimensions: dims,
        fp32Bytes,
        fp16Bytes,
        bqBytes,
        fp16SavingPercent: Number((((fp32Bytes - fp16Bytes) / fp32Bytes) * 100).toFixed(2)),
        bqSavingPercent: Number((((fp32Bytes - bqBytes) / fp32Bytes) * 100).toFixed(2)),
        bqCompressionRatio: Number((fp32Bytes / bqBytes).toFixed(2)),
        fp32AvgMs: Number(avg(fp32Lat).toFixed(2)),
        fp32P95Ms: percentile(fp32Lat, 95),
        fp16AvgMs: Number(avg(fp16Lat).toFixed(2)),
        fp16P95Ms: percentile(fp16Lat, 95),
        twoStage128AvgMs: Number(avg(twoStage128Lat).toFixed(2)),
        twoStage128P95Ms: percentile(twoStage128Lat, 95),
        twoStage256AvgMs: Number(avg(twoStage256Lat).toFixed(2)),
        twoStage256P95Ms: percentile(twoStage256Lat, 95),
        twoStage128SpeedupVsFp32: Number((avg(fp32Lat) / Math.max(avg(twoStage128Lat), 0.01)).toFixed(2)),
        twoStage256SpeedupVsFp32: Number((avg(fp32Lat) / Math.max(avg(twoStage256Lat), 0.01)).toFixed(2)),
        fp16Top10RecallPercent: Number(((recallFp16 / 20) * 100).toFixed(1)),
        twoStage128Top10RecallPercent: Number(((recallBq128 / 20) * 100).toFixed(1)),
        twoStage256Top10RecallPercent: Number(((recallBq256 / 20) * 100).toFixed(1)),
        fp16MaxCosineError: Number(maxCosErrFp16.toFixed(6)),
      },
      vectorDedupPool: {
        duplicateChunksHydrated: Number(hydrated.count),
        hydrationTimeMs: Number(hydrateMs.toFixed(2)),
        remoteEmbeddingApiCallsSaved: Math.ceil(1000 / 16),
      },
    };
  } finally {
    await transaction(pool, async conn => {
      await removeWorkspace(conn, userId);
      await conn.execute("DELETE FROM users WHERE user_id = ?", [userId]);
    });
  }
}

async function benchCasDeduplication() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ail-bench-cas-"));
  resetCasRuntimeTelemetry();
  try {
    const sizesKb = [256, 512, 512, 768, 1024, 1024, 1536, 1536, 2048, 2048];
    const uniqueBlobs = sizesKb.map(kb => {
      const buf = randomBytes(kb * 1024);
      const sha = createHash("sha256").update(buf).digest("hex");
      return { buf, sha, size: buf.length };
    });
    const tenants = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    for (const u of tenants) await mkdir(path.join(root, u), { recursive: true });

    const uniqueLatencies = [];
    const dedupLatencies = [];
    const totalLogicalBytes = uniqueBlobs.reduce((s, b) => s + b.size, 0) * tenants.length;

    const uploadStart = performance.now();
    for (let tIdx = 0; tIdx < tenants.length; tIdx++) {
      const u = tenants[tIdx];
      for (let fIdx = 0; fIdx < uniqueBlobs.length; fIdx++) {
        const blob = uniqueBlobs[fIdx];
        const tmp = path.join(root, u, "." + randomUUID());
        await writeFile(tmp, blob.buf);
        const t0 = performance.now();
        const res = await commitFileToCas(root, tmp, path.join(root, u, `doc-${fIdx}`), blob.sha, blob.size);
        const dt = performance.now() - t0;
        await unlink(tmp);
        if (res.deduplicated) dedupLatencies.push(dt);
        else uniqueLatencies.push(dt);
      }
    }
    const totalUploadMs = performance.now() - uploadStart;
    const stats = await inspectCasStorage(root);

    const mockPdf = path.join(root, "mock-slide-preview.pdf");
    await writeFile(mockPdf, "%PDF-1.7\n" + "A".repeat(512 * 1024));
    await storeCasPreview(root, uniqueBlobs[0].sha, mockPdf);
    const previewHitLatencies = [];
    for (let i = 1; i < tenants.length; i++) {
      const t0 = performance.now();
      const hit = await tryPublishCasPreview(
        root, path.join(root, tenants[i], "doc-0"), path.join(root, tenants[i], ".doc-0.preview.pdf"),
        async work => { await work(); },
      );
      previewHitLatencies.push(performance.now() - t0);
      if (!hit.hit) throw new Error("Expected CAS preview hit");
    }

    const scrub = await scrubCasStore(root, { gcGraceMs: 0 });
    const scrubThroughputMBs = scrub.durationMs > 0
      ? Number(((scrub.totalPhysicalBytes / (1024 * 1024)) / (scrub.durationMs / 1000)).toFixed(1))
      : 0;

    for (let i = 1; i < tenants.length; i++) await rm(path.join(root, tenants[i]), { recursive: true, force: true });
    const gcPartial = await gcCasStore(root, 0);
    await rm(path.join(root, tenants[0]), { recursive: true, force: true });
    const gcFull = await gcCasStore(root, 0);

    uniqueLatencies.sort((a, b) => a - b);
    dedupLatencies.sort((a, b) => a - b);
    return {
      uniqueFiles: uniqueBlobs.length,
      tenants: tenants.length,
      logicalFiles: stats.logicalFiles,
      physicalUniqueFiles: stats.physicalUniqueFiles,
      logicalBytes: totalLogicalBytes,
      physicalBytes: stats.physicalBytes,
      savedBytes: stats.savedBytes,
      savedPercent: stats.savedPercent,
      deduplicationRatio: stats.deduplicationRatio,
      totalWorkloadMs: Number(totalUploadMs.toFixed(2)),
      uniqueCommitP50Ms: percentile(uniqueLatencies, 50),
      dedupCommitP50Ms: percentile(dedupLatencies, 50),
      previewCasHitAvgMs: Number((previewHitLatencies.reduce((a, b) => a + b, 0) / previewHitLatencies.length).toFixed(3)),
      scrubScannedBlobs: scrub.scannedBlobs,
      scrubVerifiedBlobs: scrub.verifiedBlobs,
      scrubDurationMs: scrub.durationMs,
      scrubThroughputMBs,
      gcPartialReclaimedBlobs: gcPartial.reclaimedBlobs,
      gcFullReclaimedBlobs: gcFull.reclaimedBlobs,
      gcFullReclaimedBytes: gcFull.reclaimedBytes,
    };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function benchBm25Cache() {
  const topics = [
    "PostgreSQL 数据库存储引擎采用 MVCC 多版本并发控制与 WAL 预写日志确保事务原子性与持久性。",
    "信息存储系统通过 SHA-256 内容寻址去重与纠删码技术在保证高可靠性的同时显著降低物理容量开销。",
    "pgvector 向量数据库扩展支持 1-bit 二值量化粗筛与 halfvec 半精度浮点向量精排。",
    "TreeMem 树形层级记忆引擎通过写时复制 Merkle 哈希链实现兄弟分支 KV-Cache 前缀共享。",
    "全闪存固态硬盘 SSD 内部通过 FTL 闪存转换层执行磨损均衡、垃圾回收与坏块管理。",
    "混合检索系统融合 BM25 词法相关性与稠密语义向量相似度，并利用重排序模型提升上下文精准度。",
  ];
  const results = [];
  for (const count of [200, 500, 1000, 2000]) {
    const chunks = Array.from({ length: count }, (_, i) => {
      const text = `${topics[i % topics.length]} 第 ${i + 1} 节详细讨论存储架构优化与性能指标分析，编号 ${i * 17 + 3}。`;
      return { content: text, digest: sha256Hex(text) };
    });
    const queries = [
      "PostgreSQL MVCC WAL 事务持久性",
      "TreeMem Merkle 哈希链 KV-Cache 前缀共享",
      "1-bit 二值量化与 halfvec 半精度向量检索",
      "SHA-256 内容寻址去重与存储可靠性",
      "SSD FTL 磨损均衡与垃圾回收",
    ];
    const coldLatencies = [];
    for (const q of queries) {
      clearRetrievalCaches();
      const t0 = performance.now();
      keywordScores(q, chunks);
      coldLatencies.push(performance.now() - t0);
    }
    clearRetrievalCaches();
    keywordScores(queries[0], chunks);
    const warmLatencies = [];
    for (let r = 0; r < 10; r++) {
      const q = queries[r % queries.length];
      const t0 = performance.now();
      keywordScores(q, chunks);
      warmLatencies.push(performance.now() - t0);
    }
    const telemetry = getRetrievalTelemetry();
    const coldAvg = coldLatencies.reduce((a, b) => a + b, 0) / coldLatencies.length;
    const warmAvg = warmLatencies.reduce((a, b) => a + b, 0) / warmLatencies.length;
    results.push({
      chunkCount: count,
      coldAvgMs: Number(coldAvg.toFixed(2)),
      warmAvgMs: Number(warmAvg.toFixed(2)),
      speedupRatio: Number((coldAvg / Math.max(warmAvg, 0.001)).toFixed(2)),
      warmQps: Number((1000 / Math.max(warmAvg, 0.001)).toFixed(1)),
      cacheHitRatePercent: Number(((telemetry.bm25ChunkCacheHits / (telemetry.bm25ChunkCacheHits + telemetry.bm25ChunkCacheMisses)) * 100).toFixed(2)),
    });
  }
  return results;
}

async function benchCryptoVault(pool) {
  const secret = await signingKey();
  const aiSettings = createAISettings(pool, secret);
  const userId = randomUUID();
  const connection = { id: "bench-conn", provider: "custom", name: "Benchmark Provider", protocol: "openai", auth: "bearer", baseUrl: "https://api.example.test/v1" };
  const config = {
    connections: [connection],
    models: [{ id: "m1", connectionId: "bench-conn", modelName: "gpt-4o-mini", label: "Chat", purpose: "chat" }],
    chatModelId: "m1",
    retrieval: { enabled: false, mode: "keyword", topK: 8, topN: 4, minScore: 0.15, vectorWeight: 0.65 },
  };
  try {
    await pool.execute("INSERT INTO users (user_id, username, password_hash, display_name, workspace_version) VALUES (?,?,?,?,1)",
      [userId, "crypto_" + userId.slice(0, 8), "00:00", "Crypto Bench"]);
    const identity = { id: userId, username: "crypto", session_version: 0 };
    const saveLatencies = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      await aiSettings.save(identity, { config, revision: i, credential: { connectionId: "bench-conn", key: "sk-benchmark-secret-" + i } });
      saveLatencies.push(performance.now() - t0);
    }
    const readLatencies = [];
    for (let i = 0; i < 50; i++) {
      const t0 = performance.now();
      const revealed = await aiSettings.key(userId, "bench-conn", connection);
      readLatencies.push(performance.now() - t0);
      if (revealed !== "sk-benchmark-secret-19") throw new Error("Decryption mismatch");
    }
    const tampered = await aiSettings.key(userId, "bench-conn", { ...connection, baseUrl: "https://evil.example.test/v1" });
    return {
      iterationsEncryptSave: saveLatencies.length,
      avgEncryptSaveMs: Number((saveLatencies.reduce((a, b) => a + b, 0) / saveLatencies.length).toFixed(2)),
      iterationsDecryptRead: readLatencies.length,
      avgDecryptReadMs: Number((readLatencies.reduce((a, b) => a + b, 0) / readLatencies.length).toFixed(2)),
      aadTamperRejected: tampered === undefined,
    };
  } finally {
    await pool.execute("DELETE FROM users WHERE user_id = ?", [userId]);
  }
}

async function benchEndToEndApi(pool) {
  let embedCalls = 0;
  const handler = await createApi(pool, {
    aiOptions: {
      fetcher: async (url, options) => {
        const route = new URL(url).pathname;
        const body = options.body ? JSON.parse(options.body) : null;
        if (route.endsWith("/embeddings")) {
          embedCalls += 1;
          const inputs = Array.isArray(body.input) ? body.input : [body.input];
          return Response.json({
            data: inputs.map((text, index) => ({
              index,
              embedding: deterministicVector(createHash("sha256").update(text).digest().readUInt32BE(0), 64),
            })),
          });
        }
        return Response.json({ choices: [{ message: { content: "OK" } }] });
      },
    },
  });
  const server = http.createServer(handler);
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}/api/`;
  let userId = null;
  try {
    const regRes = await fetch(base + "register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "e2e_" + randomUUID().slice(0, 8), password: randomUUID() }),
    });
    const reg = await regRes.json();
    userId = reg.id;
    const cookie = regRes.headers.get("Set-Cookie").split(";")[0];

    const binary = randomBytes(64 * 1024);
    await fetch(base + "files/dup-a", { method: "PUT", headers: { Cookie: cookie }, body: binary });
    await fetch(base + "files/dup-b", { method: "PUT", headers: { Cookie: cookie }, body: binary });

    const ws = await (await fetch(base + "workspace", { headers: { Cookie: cookie } })).json();
    const next = structuredClone(ws.state);
    const sharedText = "存储系统中的内容寻址与三层精度向量去重池大幅减少了重复嵌入计算。";
    next.documents.push(
      { id: "dup-a", course: "database", type: "TXT", name: "讲义A", text: sharedText },
      { id: "dup-b", course: "database", type: "TXT", name: "讲义B", text: sharedText },
    );
    next.chats.push(
      { id: "root-c", course: "database", doc: "dup-a", title: "数据库索引总览", learningConclusion: "B+树叶子链表加速范围查询。", messages: [{ role: "user", text: "解释B+树" }] },
      { id: "sib-1", course: "database", doc: "dup-a", parent: "root-c", title: "分裂填充因子", learningConclusion: "70%填充因子减少分裂抖动。", messages: [{ role: "user", text: "填充因子如何影响分裂？" }] },
      { id: "sib-2", course: "database", doc: "dup-a", parent: "root-c", title: "范围扫描与预读", learningConclusion: "顺序预读提升吞吐。", messages: [{ role: "user", text: "范围扫描和填充因子关系？" }] },
    );
    await fetch(base + "workspace", {
      method: "PATCH", headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ version: ws.version, mutation: randomUUID(), changes: workspaceChanges(ws.state, next) }),
    });

    // Verify /api/treemem/:id live HTTP endpoint: sibling branches share exact KV-Cache prefix hash!
    const tm1 = await (await fetch(base + "treemem/sib-1?q=B%2B%E6%A0%91", { headers: { Cookie: cookie } })).json();
    const tm2 = await (await fetch(base + "treemem/sib-2?q=%E5%A1%AB%E5%85%85%E5%9B%A0%E5%AD%90", { headers: { Cookie: cookie } })).json();

    const conn = { id: "c1", provider: "custom", name: "Bench", baseUrl: "https://bench.example.test/v1", protocol: "openai", auth: "bearer" };
    const target = purpose => ({ connection: conn, key: "bench-key", model: { purpose, modelName: "bench-" + purpose } });

    embedCalls = 0;
    await fetch(base + "ai/chat", {
      method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        ...target("chat"), messages: [{ role: "user", content: "什么是三层精度向量去重池？" }],
        treeMemory: { conversationId: "sib-2", query: "填充因子", tokenBudget: 600 },
        retrieval: { courseId: "database", query: "什么是三层精度向量去重池？", documents: ["dup-a"], policy: { mode: "hybrid", minScore: 0.01 }, embedding: target("embedding") },
      }),
    });
    const firstDocEmbedCalls = embedCalls;

    embedCalls = 0;
    await fetch(base + "ai/chat", {
      method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        ...target("chat"), messages: [{ role: "user", content: "什么是三层精度向量去重池？" }],
        retrieval: { courseId: "database", query: "什么是三层精度向量去重池？", documents: ["dup-b"], policy: { mode: "hybrid", minScore: 0.01 }, embedding: target("embedding") },
      }),
    });
    const secondDocEmbedCalls = embedCalls;

    const metrics = await (await fetch(base + "storage/metrics", { headers: { Cookie: cookie } })).json();
    const scrub = await (await fetch(base + "storage/scrub", { method: "POST", headers: { Cookie: cookie } })).json();

    return {
      firstDocEmbedCalls,
      secondDocEmbedCalls,
      zeroApiCallOnDuplicateDoc: secondDocEmbedCalls === 0,
      liveTreeMemSiblingPrefixIdentical: tm1.kvPrefixHash === tm2.kvPrefixHash,
      liveTreeMemSiblingAdmittedInSib2: tm2.stats.siblingsAdmitted >= 1,
      metricsEndpointDedupRatio: metrics.objectStorage.deduplicationRatio,
      metricsTreeMemNodes: metrics.treeMemory.activeNodes,
      metricsTreeMemSharedBranches: metrics.treeMemory.siblingBranchesSharingPrefix,
      scrubCorruptedCount: scrub.corruptedBlobs.length,
    };
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (userId) {
      await transaction(pool, async conn => {
        await removeWorkspace(conn, userId);
        await conn.execute("DELETE FROM users WHERE user_id = ?", [userId]);
      });
      await rm(path.join(dataDirectory, "files", userId), { recursive: true, force: true });
    }
  }
}

async function main() {
  const pool = await connectDatabase();
  try {
    const [[pgVer]] = await pool.query("SELECT version() AS version");
    const [[vecVer]] = await pool.query("SELECT extversion AS version FROM pg_extension WHERE extname = 'vector'");

    console.log("1/6 Running TreeMem-Store 1,000-node deep hierarchical conversation benchmark...");
    const treeMem = await benchTreeMemHierarchical(pool);

    console.log("2/6 Running Three-Tier Adaptive Precision Vector benchmark (10,000 x 1,536-dim)...");
    const pgStorage = await benchThreeTierVector10K(pool);

    console.log("3/6 Running CAS deduplication, preview cache & scrub benchmark...");
    const cas = await benchCasDeduplication();

    console.log("4/6 Running BM25 content-addressed TF-LRU cache benchmark...");
    const bm25 = await benchBm25Cache();

    console.log("5/6 Running AES-256-GCM + HKDF + AAD credential vault benchmark...");
    const cryptoVault = await benchCryptoVault(pool);

    console.log("6/6 Running End-to-End HTTP API TreeMem + Storage4AI verification...");
    const e2e = await benchEndToEndApi(pool);

    const output = {
      timestamp: new Date().toISOString(),
      environment: {
        platform: `${os.type()} ${os.release()} (${os.arch()})`,
        cpu: os.cpus()[0]?.model || "Unknown CPU",
        logicalCores: os.cpus().length,
        totalMemoryGB: Number((os.totalmem() / (1024 ** 3)).toFixed(1)),
        nodeVersion: process.version,
        postgresVersion: pgVer.version,
        pgvectorVersion: vecVer.version,
      },
      treeMem,
      postgresStorage4AI: pgStorage,
      cas,
      bm25,
      cryptoVault,
      e2eVerification: e2e,
    };

    const outDir = path.join(process.cwd(), "docs", "competition");
    await mkdir(outDir, { recursive: true });
    const outFile = path.join(outDir, "benchmark-results.json");
    await writeFile(outFile, JSON.stringify(output, null, 2), "utf8");
    console.log("Saved benchmark results to:", outFile);
    console.log(JSON.stringify(output, null, 2));
  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
