import { createHash } from "node:crypto";
import type { DatabasePool, SqlExecutor } from "./database-types.ts";
import { keywordScores } from "./retrieval.ts";
import { sha256Hex, tokenizeTerms } from "./retrieval-cache.ts";

export type WorkspaceChatLike = {
  id: string;
  course: string;
  doc?: string | null;
  parent?: string | null;
  title?: string;
  originHighlightId?: string | null;
  learningConclusion?: string;
  branchSummary?: { count?: number; text?: string } | null;
  archived?: boolean;
  trash?: boolean;
  messages?: { role: string; text: string }[];
};

export type WorkspaceHighlightLike = {
  id: string;
  page?: number;
  text?: string;
};

export type TreeMemNodeRecord = {
  conversation_id: string;
  owner_id: string;
  course_id: string;
  root_id: string;
  parent_id: string | null;
  depth: number;
  path_ids: string[];
  path_key: string;
  primary_doc_id: string | null;
  anchor_page: number | null;
  message_count: number;
  delta_sha256: Buffer;
  parent_merkle_hash: Buffer | null;
  merkle_hash: Buffer;
  l0_content: string;
  l1_summary: string;
  l2_anchor: string;
  l0_tokens: number;
  l1_tokens: number;
  l2_tokens: number;
  keywords: string[];
  is_active: boolean;
};

export type TreeMemCandidate = {
  id: string;
  title: string;
  depth: number;
  isAncestor: boolean;
  treeDistance: number;
  lcaDepth: number;
  docAffinity: number;
  semanticScore: number;
  topoKernel: number;
  utilityScore: number;
  l0Content: string;
  l1Summary: string;
  l2Anchor: string;
  l0Tokens: number;
  l1Tokens: number;
  l2Tokens: number;
  merkleHex: string;
};

export type PackedTreeMemory = {
  kvPrefixBlock: string;
  kvPrefixHash: string;
  kvPrefixTokens: number;
  adaptiveSuffixBlock: string;
  adaptiveSuffixTokens: number;
  totalTokens: number;
  tokenBudget: number;
  selectedNodes: {
    id: string;
    role: "ancestor" | "sibling";
    resolution: "L0" | "L1" | "L2";
    treeDistance: number;
    utilityScore: number;
    tokens: number;
  }[];
  stats: {
    ancestorsConsidered: number;
    siblingsConsidered: number;
    siblingsAdmitted: number;
    ancestorsUpgraded: number;
  };
};

const ZERO_HASH = Buffer.alloc(32, 0);
const ALPHA_ANC = 1.0;
const GAMMA_ANC = 0.82;
const ALPHA_SIB = 0.65;
const GAMMA_SIB = 0.55;
const SIBLING_SEMANTIC_THRESHOLD = 0.18;
const MAX_CAPSULE_CACHE = 4096;

type MemoryCapsule = {
  l0Content: string;
  l1Summary: string;
  l2Anchor: string;
  l0Tokens: number;
  l1Tokens: number;
  l2Tokens: number;
  keywords: string[];
  deltaDigest: Buffer;
};
const capsuleMemoCache = new Map<string, MemoryCapsule>();

/** Fast approximate token estimator for mixed Chinese/English text. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x4e00 && code <= 0x9fff) cjk += 1;
  }
  const nonCjk = text.length - cjk;
  return Math.max(1, Math.ceil(cjk * 0.9 + nonCjk / 3.8));
}

function cleanLine(text: string | undefined | null, maxLen: number): string {
  return String(text || "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

/**
 * Builds deterministic 3-resolution Copy-on-Write Delta Memory Capsules (L0 / L1 / L2)
 * for a single conversation node without storing any redundant ancestor history.
 */
export function buildMemoryCapsule(
  chat: WorkspaceChatLike,
  depth: number,
  originHighlight?: WorkspaceHighlightLike,
  ownerId = "",
): MemoryCapsule {
  const messages = Array.isArray(chat.messages) ? chat.messages : [];
  const title = cleanLine(chat.title, 100) || "Untitled branch";
  const quote = cleanLine(originHighlight?.text, 160);
  const conclusion = cleanLine(chat.learningConclusion, 360);
  const branchSummary = chat.branchSummary?.count === messages.length
    ? cleanLine(chat.branchSummary?.text, 360)
    : "";

  const latestUser = [...messages].reverse().find(m => m.role === "user");
  const latestAssistant = [...messages].reverse().find(m => m.role === "assistant");

  const coreTakeaway = conclusion || branchSummary ||
    cleanLine(latestAssistant?.text, 180) ||
    cleanLine(latestUser?.text, 140) ||
    quote;

  // L2: Ultra-compact topological anchor (~15-30 tokens)
  const l2Anchor = `[L${depth}] ${title}: ${cleanLine(coreTakeaway || title, 90)}`;

  // L1: Compressed Delta Capsule (~50-100 tokens)
  const l1Parts = [`[L${depth}] ${title}`];
  if (quote) l1Parts.push(`Quote: "${quote}"`);
  if (coreTakeaway) l1Parts.push(`Key: ${cleanLine(coreTakeaway, 260)}`);
  const l1Summary = l1Parts.join(" | ");

  // L0: High-resolution Verbatim Delta Capsule (~160-320 tokens)
  const l0Parts = [`[L${depth}] ${title}`];
  if (quote) l0Parts.push(`Anchor: "${quote}"`);
  if (conclusion) l0Parts.push(`Conclusion: ${conclusion}`);
  if (branchSummary && branchSummary !== conclusion) l0Parts.push(`Summary: ${branchSummary}`);
  const recent = messages.slice(-4).map(m => `${m.role === "user" ? "Q" : "A"}: ${cleanLine(m.text, 220)}`);
  if (recent.length) l0Parts.push(recent.join(" ; "));
  const l0Content = l0Parts.join("\n");

  // Include the complete inputs used below, even if the last reply did not change.
  const memoKey = sha256Hex(JSON.stringify([
    ownerId, chat.course, chat.id, messages.length, title, quote, coreTakeaway, l0Content, l1Summary, l2Anchor,
  ]));
  const cached = capsuleMemoCache.get(memoKey);
  if (cached) {
    capsuleMemoCache.delete(memoKey);
    capsuleMemoCache.set(memoKey, cached);
    return cached;
  }

  const kwFreq = new Map<string, number>();
  for (const term of tokenizeTerms(`${title} ${quote} ${coreTakeaway}`)) {
    if (term.length < 2) continue;
    kwFreq.set(term, (kwFreq.get(term) || 0) + 1);
  }
  const keywords = [...kwFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([term]) => term);

  const deltaDigest = createHash("sha256")
    .update(JSON.stringify([title, quote, l0Content, l1Summary, l2Anchor, keywords, messages.length]))
    .digest();

  const capsule: MemoryCapsule = {
    l0Content,
    l1Summary,
    l2Anchor,
    l0Tokens: estimateTokens(l0Content),
    l1Tokens: estimateTokens(l1Summary),
    l2Tokens: estimateTokens(l2Anchor),
    keywords,
    deltaDigest,
  };
  if (capsuleMemoCache.size >= MAX_CAPSULE_CACHE) {
    const oldest = capsuleMemoCache.keys().next().value;
    if (oldest !== undefined) capsuleMemoCache.delete(oldest);
  }
  capsuleMemoCache.set(memoKey, capsule);
  return capsule;
}

export function computeMerkleHash(parentMerkle: Buffer | null, deltaDigest: Buffer): Buffer {
  return createHash("sha256")
    .update(parentMerkle ?? ZERO_HASH)
    .update(deltaDigest)
    .digest();
}

export function computeTopologicalKernel(isAncestor: boolean, treeDistance: number): number {
  if (isAncestor) {
    const hops = Math.max(1, treeDistance);
    return ALPHA_ANC * Math.pow(GAMMA_ANC, hops - 1);
  }
  const dist = Math.max(2, treeDistance);
  return ALPHA_SIB * Math.pow(GAMMA_SIB, dist - 2);
}

/**
 * Incrementally synchronizes `conversation_memory_nodes` for a tenant inside the active transaction.
 * Computes topological paths (`path_ids`, `path_key`, `depth`) and CoW-Merkle hashes in root-to-leaf order;
 * only writes rows whose Merkle hash, path, or active flag actually changed (zero-write CoW fast path).
 */
export async function syncConversationTreeMemory(
  conn: SqlExecutor,
  user: string,
  state: { chats?: WorkspaceChatLike[]; highlights?: WorkspaceHighlightLike[]; courses?: { id: string; memoryEnabled?: boolean; archived?: boolean; trash?: boolean }[] },
): Promise<{ written: number; skippedUnchanged: number; total: number }> {
  const disabled = new Set((state.courses || []).filter(c => c.memoryEnabled === false).map(c => c.id));
  if (disabled.size) {
    await conn.execute(
      "UPDATE conversation_memory_nodes SET is_active = FALSE WHERE owner_id = $1 AND course_id = ANY($2::text[]) AND is_active",
      [user, [...disabled].map(id => user + ":" + id)],
    );
  }
  const chats = (Array.isArray(state.chats) ? state.chats : []).filter(chat => !disabled.has(chat.course));
  if (!chats.length) return { written: 0, skippedUnchanged: 0, total: 0 };

  const byId = new Map(chats.map(c => [c.id, c]));
  const hlById = new Map((state.highlights || []).map(h => [h.id, h]));
  const courseActive = new Map((state.courses || []).map(c => [c.id, !c.trash && !c.archived]));

  // Compute topological order (roots first, children after parents)
  type ResolvedTreeNode = {
    rootId: string;
    parentId: string | null;
    depth: number;
    pathIds: string[];
    pathKey: string;
    merkleHash: Buffer;
    parentMerkleHash: Buffer | null;
    deltaDigest: Buffer;
    capsule: ReturnType<typeof buildMemoryCapsule>;
    isActive: boolean;
    anchorPage: number | null;
  };
  const resolved = new Map<string, ResolvedTreeNode>();

  const visiting = new Set<string>();
  function resolveNode(chat: WorkspaceChatLike): ResolvedTreeNode {
    if (resolved.has(chat.id)) return resolved.get(chat.id)!;
    if (visiting.has(chat.id)) {
      // Defensive cycle break
      const origin = chat.originHighlightId ? hlById.get(chat.originHighlightId) : undefined;
      const capsule = buildMemoryCapsule(chat, 0, origin, user);
      const scopedId = user + ":" + chat.id;
      const merkleHash = computeMerkleHash(null, capsule.deltaDigest);
      const entry = {
        rootId: scopedId,
        parentId: null,
        depth: 0,
        pathIds: [scopedId],
        pathKey: scopedId,
        merkleHash,
        parentMerkleHash: null,
        deltaDigest: capsule.deltaDigest,
        capsule,
        isActive: !chat.trash && !chat.archived && (courseActive.get(chat.course) ?? true),
        anchorPage: typeof origin?.page === "number" ? origin.page : null,
      };
      resolved.set(chat.id, entry);
      return entry;
    }
    visiting.add(chat.id);
    const parentChat = chat.parent && byId.has(chat.parent) && byId.get(chat.parent)!.course === chat.course
      ? byId.get(chat.parent)!
      : null;
    const parentEntry = parentChat ? resolveNode(parentChat) : null;
    visiting.delete(chat.id);

    const scopedId = user + ":" + chat.id;
    const depth = parentEntry ? Math.min(64, parentEntry.depth + 1) : 0;
    const pathIds = parentEntry ? [...parentEntry.pathIds, scopedId] : [scopedId];
    const pathKey = pathIds.join("/");
    const rootId = parentEntry ? parentEntry.rootId : scopedId;
    const origin = chat.originHighlightId ? hlById.get(chat.originHighlightId) : undefined;
    const capsule = buildMemoryCapsule(chat, depth, origin, user);
    const parentMerkleHash = parentEntry ? parentEntry.merkleHash : null;
    const merkleHash = computeMerkleHash(parentMerkleHash, capsule.deltaDigest);
    const isActive = !chat.trash && !chat.archived && (courseActive.get(chat.course) ?? true);

    const entry = {
      rootId,
      parentId: parentChat ? user + ":" + parentChat.id : null,
      depth,
      pathIds,
      pathKey,
      merkleHash,
      parentMerkleHash,
      deltaDigest: capsule.deltaDigest,
      capsule,
      isActive,
      anchorPage: typeof origin?.page === "number" ? origin.page : null,
    };
    resolved.set(chat.id, entry);
    return entry;
  }

  for (const chat of chats) resolveNode(chat);

  const [existingRows] = await conn.query<{
    conversation_id: string;
    merkle_hash: Buffer;
    path_key: string;
    is_active: boolean;
  }>("SELECT conversation_id, merkle_hash, path_key, is_active FROM conversation_memory_nodes WHERE owner_id = $1", [user]);

  const existing = new Map(existingRows.map(r => [r.conversation_id, r]));
  const changedChats: WorkspaceChatLike[] = [];
  let skippedUnchanged = 0;

  for (const chat of chats) {
    const entry = resolved.get(chat.id)!;
    const scopedId = user + ":" + chat.id;
    const prior = existing.get(scopedId);
    if (
      prior &&
      prior.merkle_hash.equals(entry.merkleHash) &&
      prior.path_key === entry.pathKey &&
      prior.is_active === entry.isActive
    ) {
      skippedUnchanged += 1;
      continue;
    }
    changedChats.push(chat);
  }

  const SYNC_BATCH_SIZE = 100;
  for (let start = 0; start < changedChats.length; start += SYNC_BATCH_SIZE) {
    const batch = changedChats.slice(start, start + SYNC_BATCH_SIZE);
    const values: unknown[] = [];
    const tuples: string[] = [];
    let p = 1;
    for (const chat of batch) {
      const entry = resolved.get(chat.id)!;
      const scopedId = user + ":" + chat.id;
      tuples.push(
        `($${p++}::varchar, $${p++}::char(36), $${p++}::varchar, $${p++}::varchar, $${p++}::varchar, $${p++}::smallint, ` +
        `$${p++}::text[], $${p++}::text, $${p++}::varchar, $${p++}::int, $${p++}::int, ` +
        `$${p++}::bytea, $${p++}::bytea, $${p++}::bytea, ` +
        `$${p++}::text, $${p++}::text, $${p++}::text, $${p++}::int, $${p++}::int, $${p++}::int, ` +
        `$${p++}::text[], $${p++}::boolean)`,
      );
      values.push(
        scopedId,
        user,
        user + ":" + chat.course,
        entry.rootId,
        entry.parentId,
        entry.depth,
        entry.pathIds,
        entry.pathKey,
        chat.doc ? user + ":" + chat.doc : null,
        entry.anchorPage,
        (chat.messages || []).length,
        entry.deltaDigest,
        entry.parentMerkleHash,
        entry.merkleHash,
        entry.capsule.l0Content,
        entry.capsule.l1Summary,
        entry.capsule.l2Anchor,
        entry.capsule.l0Tokens,
        entry.capsule.l1Tokens,
        entry.capsule.l2Tokens,
        entry.capsule.keywords,
        entry.isActive,
      );
    }

    await conn.execute(`
      WITH incoming(
        conversation_id, owner_id, course_id, root_id, parent_id, depth,
        path_ids, path_key, primary_doc_id, anchor_page, message_count,
        delta_sha256, parent_merkle_hash, merkle_hash,
        l0_content, l1_summary, l2_anchor, l0_tokens, l1_tokens, l2_tokens,
        keywords, is_active
      ) AS (
        VALUES ${tuples.join(",\n")}
      )
      INSERT INTO conversation_memory_nodes (
        conversation_id, owner_id, course_id, root_id, parent_id, depth,
        path_ids, path_key, primary_doc_id, anchor_page, message_count,
        delta_sha256, parent_merkle_hash, merkle_hash,
        l0_content, l1_summary, l2_anchor, l0_tokens, l1_tokens, l2_tokens,
        keywords, is_active, updated_at
      )
      SELECT
        i.conversation_id, i.owner_id, i.course_id, i.root_id, i.parent_id, i.depth,
        i.path_ids, i.path_key, i.primary_doc_id, i.anchor_page, i.message_count,
        i.delta_sha256, i.parent_merkle_hash, i.merkle_hash,
        i.l0_content, i.l1_summary, i.l2_anchor, i.l0_tokens, i.l1_tokens, i.l2_tokens,
        i.keywords, i.is_active, CURRENT_TIMESTAMP(3)
      FROM incoming i
      JOIN conversations c ON c.conversation_id = i.conversation_id
      ON CONFLICT (conversation_id) DO UPDATE SET
        course_id = EXCLUDED.course_id,
        root_id = EXCLUDED.root_id,
        parent_id = EXCLUDED.parent_id,
        depth = EXCLUDED.depth,
        path_ids = EXCLUDED.path_ids,
        path_key = EXCLUDED.path_key,
        primary_doc_id = EXCLUDED.primary_doc_id,
        anchor_page = EXCLUDED.anchor_page,
        message_count = EXCLUDED.message_count,
        delta_sha256 = EXCLUDED.delta_sha256,
        parent_merkle_hash = EXCLUDED.parent_merkle_hash,
        merkle_hash = EXCLUDED.merkle_hash,
        l0_content = EXCLUDED.l0_content,
        l1_summary = EXCLUDED.l1_summary,
        l2_anchor = EXCLUDED.l2_anchor,
        l0_tokens = EXCLUDED.l0_tokens,
        l1_tokens = EXCLUDED.l1_tokens,
        l2_tokens = EXCLUDED.l2_tokens,
        keywords = EXCLUDED.keywords,
        is_active = EXCLUDED.is_active,
        updated_at = CURRENT_TIMESTAMP(3)
    `, values);
  }

  return { written: changedChats.length, skippedUnchanged, total: chats.length };
}

/**
 * Pure deterministic Two-Zone Multi-Resolution Knapsack Packer.
 *
 * Zone 1 (KV-Cacheable Prefix): canonical root-to-parent ancestor sequence depending ONLY on
 *   `parentMerkleHex` and `tokenBudget` — byte-identical across all sibling branches sharing
 *   the same parent!
 * Zone 2 (Query-Adaptive Suffix): greedy value-density upgrades (L2 -> L1 -> L0) for highly
 *   relevant deep ancestors + admission of high-relevance sibling/cousin branches.
 */
export function packMultiResolutionMemory(
  candidates: TreeMemCandidate[],
  parentMerkleHex: string | null,
  tokenBudget = 1200,
): PackedTreeMemory {
  const ancestors = candidates
    .filter(c => c.isAncestor)
    .sort((a, b) => a.depth - b.depth); // Canonical root -> parent order for KV-Cache prefix determinism!

  const siblings = candidates
    .filter(c => !c.isAncestor && c.semanticScore >= SIBLING_SEMANTIC_THRESHOLD)
    .sort((a, b) => b.utilityScore - a.utilityScore);

  const prefixBudget = Math.floor(tokenBudget * 0.5);
  const prefixLines: string[] = [];
  let kvPrefixTokens = 0;
  const assignedRes = new Map<string, "L0" | "L1" | "L2">();
  const assignedTokens = new Map<string, number>();

  // Zone 1: Deterministic KV-Cacheable Prefix (direct parent at L1, older ancestors at L2)
  for (let i = 0; i < ancestors.length; i++) {
    const node = ancestors[i];
    const isDirectParent = i === ancestors.length - 1;
    const text = isDirectParent ? node.l1Summary : node.l2Anchor;
    const tokens = isDirectParent ? node.l1Tokens : node.l2Tokens;
    const res: "L1" | "L2" = isDirectParent ? "L1" : "L2";
    if (kvPrefixTokens + tokens <= prefixBudget || isDirectParent) {
      prefixLines.push(text);
      kvPrefixTokens += tokens;
      assignedRes.set(node.id, res);
      assignedTokens.set(node.id, tokens);
    }
  }

  const kvPrefixBlock = prefixLines.length
    ? `[TreeMem-Prefix:${(parentMerkleHex || "root").slice(0, 12)}]\n` + prefixLines.join("\n")
    : "";
  const kvPrefixHash = sha256Hex(kvPrefixBlock);

  // Zone 2: Query-Adaptive Multi-Resolution Suffix (Greedy Value-Density Knapsack)
  let remaining = Math.max(0, tokenBudget - kvPrefixTokens);
  type Action = {
    node: TreeMemCandidate;
    kind: "upgrade-ancestor" | "admit-sibling";
    targetRes: "L0" | "L1";
    deltaTokens: number;
    deltaUtility: number;
    density: number;
  };
  const actions: Action[] = [];

  for (const anc of ancestors) {
    const cur = assignedRes.get(anc.id);
    if (cur === "L2") {
      const dt1 = Math.max(1, anc.l1Tokens);
      const du1 = anc.utilityScore * 0.55;
      actions.push({ node: anc, kind: "upgrade-ancestor", targetRes: "L1", deltaTokens: dt1, deltaUtility: du1, density: du1 / dt1 });
    }
    if (anc.semanticScore >= 0.2 || anc.treeDistance === 1) {
      const dt0 = Math.max(1, anc.l0Tokens);
      const du0 = anc.utilityScore * 0.95;
      actions.push({ node: anc, kind: "upgrade-ancestor", targetRes: "L0", deltaTokens: dt0, deltaUtility: du0, density: du0 / dt0 });
    }
  }

  for (const sib of siblings) {
    const dt1 = Math.max(1, sib.l1Tokens);
    const du1 = sib.utilityScore * 0.85;
    actions.push({ node: sib, kind: "admit-sibling", targetRes: "L1", deltaTokens: dt1, deltaUtility: du1, density: du1 / dt1 });
    if (sib.semanticScore >= 0.45) {
      const dt0 = Math.max(1, sib.l0Tokens);
      const du0 = sib.utilityScore * 1.15;
      actions.push({ node: sib, kind: "admit-sibling", targetRes: "L0", deltaTokens: dt0, deltaUtility: du0, density: du0 / dt0 });
    }
  }

  actions.sort((a, b) => b.density - a.density);

  const suffixLines: string[] = [];
  let adaptiveSuffixTokens = 0;
  const promotedIds = new Set<string>();
  let siblingsAdmitted = 0;
  let ancestorsUpgraded = 0;

  for (const act of actions) {
    if (promotedIds.has(act.node.id)) continue;
    if (act.deltaTokens > remaining) continue;
    remaining -= act.deltaTokens;
    adaptiveSuffixTokens += act.deltaTokens;
    promotedIds.add(act.node.id);
    assignedRes.set(act.node.id, act.targetRes);
    assignedTokens.set(act.node.id, act.deltaTokens);
    if (act.kind === "admit-sibling") {
      siblingsAdmitted += 1;
      const body = act.targetRes === "L0" ? act.node.l0Content : act.node.l1Summary;
      suffixLines.push(`[Sibling d=${act.node.treeDistance} score=${act.node.utilityScore.toFixed(2)}] ${body}`);
    } else {
      ancestorsUpgraded += 1;
      const body = act.targetRes === "L0" ? act.node.l0Content : act.node.l1Summary;
      suffixLines.push(`[Ancestor-Detail h=${act.node.treeDistance} score=${act.node.utilityScore.toFixed(2)}] ${body}`);
    }
  }

  const adaptiveSuffixBlock = suffixLines.length
    ? "[TreeMem-Adaptive-Recall]\n" + suffixLines.join("\n")
    : "";

  const selectedNodes = [...ancestors, ...siblings]
    .filter(n => assignedRes.has(n.id))
    .map(n => ({
      id: n.id,
      role: (n.isAncestor ? "ancestor" : "sibling") as "ancestor" | "sibling",
      resolution: assignedRes.get(n.id)!,
      treeDistance: n.treeDistance,
      utilityScore: Number(n.utilityScore.toFixed(4)),
      tokens: assignedTokens.get(n.id) || 0,
    }));

  return {
    kvPrefixBlock,
    kvPrefixHash,
    kvPrefixTokens,
    adaptiveSuffixBlock,
    adaptiveSuffixTokens,
    totalTokens: kvPrefixTokens + adaptiveSuffixTokens,
    tokenBudget,
    selectedNodes,
    stats: {
      ancestorsConsidered: ancestors.length,
      siblingsConsidered: candidates.length - ancestors.length,
      siblingsAdmitted,
      ancestorsUpgraded,
    },
  };
}

/**
 * Executes O(1)-topology hierarchical memory retrieval for a target conversation node
 * directly against `conversation_memory_nodes` (ZERO recursive SQL CTEs).
 * Set `asParent: true` for a brand-new temporary follow-up branch that has not yet been
 * persisted: the referenced node acts as the direct parent (depth + 1) and is included
 * among the returned ancestors alongside any relevant sibling branches.
 */
export async function queryTreeMemory(
  pool: DatabasePool,
  user: string,
  conversationId: string,
  query: string,
  { tokenBudget = 1200, includeSiblings = true, maxCandidates = 64, asParent = false } = {},
) {
  const started = performance.now();
  const scopedId = user + ":" + conversationId;

  const [[anchor]] = await pool.query<{
    conversation_id: string;
    course_id: string;
    root_id: string;
    depth: number;
    path_ids: string[];
    primary_doc_id: string | null;
    anchor_page: number | null;
    parent_merkle_hash: Buffer | null;
    merkle_hash: Buffer;
  }>(`
    SELECT conversation_id, course_id, root_id, depth, path_ids, primary_doc_id, anchor_page, parent_merkle_hash, merkle_hash
    FROM conversation_memory_nodes n
    WHERE conversation_id = $1 AND owner_id = $2 AND is_active
      AND EXISTS (
        SELECT 1 FROM courses c WHERE c.course_id = n.course_id AND c.owner_id = n.owner_id
          AND (c.ui_meta->>'memoryEnabled') IS DISTINCT FROM 'false'
      )
  `, [scopedId, user]);

  if (!anchor) return null;

  const targetDepth = asParent ? Math.min(64, anchor.depth + 1) : anchor.depth;
  const targetPathIds = asParent ? [...anchor.path_ids, `${user}:__draft__`] : anchor.path_ids;

  const [rows] = await pool.query<{
    conversation_id: string;
    depth: number;
    primary_doc_id: string | null;
    anchor_page: number | null;
    merkle_hash: Buffer;
    l0_content: string;
    l1_summary: string;
    l2_anchor: string;
    l0_tokens: number;
    l1_tokens: number;
    l2_tokens: number;
    is_ancestor: boolean;
    common_prefix_len: number;
  }>(`
    SELECT
      n.conversation_id, n.depth, n.primary_doc_id, n.anchor_page, n.merkle_hash,
      n.l0_content, n.l1_summary, n.l2_anchor, n.l0_tokens, n.l1_tokens, n.l2_tokens,
      (n.conversation_id = ANY($4::text[])) AS is_ancestor,
      (
        SELECT COUNT(*)::int
        FROM unnest(n.path_ids) WITH ORDINALITY AS a(id, ord)
        JOIN unnest($4::text[]) WITH ORDINALITY AS b(id, ord)
          ON a.ord = b.ord AND a.id = b.id
      ) AS common_prefix_len
    FROM conversation_memory_nodes n
    WHERE n.owner_id = $2
      AND n.course_id = $3
      AND n.is_active = TRUE
      AND ($7::boolean OR n.conversation_id <> $1::varchar)
      AND (n.conversation_id = ANY($4::text[]) OR ($8::boolean AND n.root_id = $5))
    ORDER BY (n.conversation_id = ANY($4::text[])) DESC, n.updated_at DESC
    LIMIT $6
  `, [scopedId, user, anchor.course_id, targetPathIds, anchor.root_id, maxCandidates, asParent, includeSiblings]);

  const semanticScores = rows.length && query.trim()
    ? keywordScores(query, rows.map(r => ({ content: r.l0_content, digest: r.merkle_hash.toString("hex") })))
    : rows.map(() => 0);

  const candidates: TreeMemCandidate[] = rows.map((row, idx) => {
    const lcaDepth = Math.max(0, Number(row.common_prefix_len) - 1);
    const treeDistance = row.is_ancestor
      ? Math.max(1, targetDepth - row.depth)
      : Math.max(2, (targetDepth - lcaDepth) + (row.depth - lcaDepth));
    const topoKernel = computeTopologicalKernel(row.is_ancestor, treeDistance);
    const sameDoc = Boolean(anchor.primary_doc_id && row.primary_doc_id === anchor.primary_doc_id);
    const nearPage = sameDoc && anchor.anchor_page != null && row.anchor_page != null &&
      Math.abs(anchor.anchor_page - row.anchor_page) <= 2;
    const docAffinity = nearPage ? 1.0 : sameDoc ? 0.75 : 0.45;
    const semanticScore = semanticScores[idx] ?? 0;
    const utilityScore = topoKernel * (0.35 + 0.65 * semanticScore) * (0.75 + 0.25 * docAffinity);

    return {
      id: row.conversation_id.slice(user.length + 1),
      title: row.l2_anchor,
      depth: row.depth,
      isAncestor: row.is_ancestor,
      treeDistance,
      lcaDepth,
      docAffinity,
      semanticScore,
      topoKernel,
      utilityScore,
      l0Content: row.l0_content,
      l1Summary: row.l1_summary,
      l2Anchor: row.l2_anchor,
      l0Tokens: row.l0_tokens,
      l1Tokens: row.l1_tokens,
      l2Tokens: row.l2_tokens,
      merkleHex: row.merkle_hash.toString("hex"),
    };
  });

  const parentMerkleHex = asParent
    ? anchor.merkle_hash.toString("hex")
    : (anchor.parent_merkle_hash ? anchor.parent_merkle_hash.toString("hex") : null);
  const packed = packMultiResolutionMemory(candidates, parentMerkleHex, tokenBudget);

  return {
    conversationId,
    depth: targetDepth,
    rootId: anchor.root_id.slice(user.length + 1),
    merkleHash: anchor.merkle_hash.toString("hex"),
    parentMerkleHash: parentMerkleHex,
    latencyMs: Number((performance.now() - started).toFixed(2)),
    ...packed,
  };
}
