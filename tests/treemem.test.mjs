import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMemoryCapsule,
  computeMerkleHash,
  computeTopologicalKernel,
  packMultiResolutionMemory,
} from "../server/treemem-store.ts";

test("CoW-Merkle hash chain detects ancestor edits in O(1) while sibling branches share byte-identical KV-Cache prefixes", () => {
  const rootCapsule = buildMemoryCapsule({
    id: "root",
    course: "db",
    title: "B+ Tree Indexing",
    learningConclusion: "B+ trees keep all record pointers in linked leaf nodes for sequential range scans.",
    messages: [{ role: "user", text: "Explain B+ tree leaves." }, { role: "assistant", text: "All data pointers reside in leaves." }],
  }, 0);
  const parentCapsule = buildMemoryCapsule({
    id: "p1",
    course: "db",
    parent: "root",
    title: "Buffer Pool & Page Pinning",
    learningConclusion: "Pinned buffer frames cannot be evicted by LRU-K while a transaction holds a latch.",
    messages: [{ role: "user", text: "How does pinning interact with LRU-K?" }],
  }, 1);

  const rootMerkle = computeMerkleHash(null, rootCapsule.deltaDigest);
  const parentMerkle = computeMerkleHash(rootMerkle, parentCapsule.deltaDigest);

  // Editing root changes both rootMerkle and parentMerkle immediately
  const editedRoot = buildMemoryCapsule({
    id: "root",
    course: "db",
    title: "B+ Tree Indexing (Revised)",
    learningConclusion: "B+ trees keep all record pointers in doubly-linked leaf nodes.",
    messages: [{ role: "user", text: "Explain B+ tree leaves." }],
  }, 0);
  const editedRootMerkle = computeMerkleHash(null, editedRoot.deltaDigest);
  const editedParentMerkle = computeMerkleHash(editedRootMerkle, parentCapsule.deltaDigest);
  assert.notEqual(rootMerkle.toString("hex"), editedRootMerkle.toString("hex"));
  assert.notEqual(parentMerkle.toString("hex"), editedParentMerkle.toString("hex"));

  // Build candidate pool for two DIFFERENT sibling children of p1 asking two DIFFERENT questions
  const makeCandidates = (sibScore, rootScore) => [
    {
      id: "root", title: rootCapsule.l2Anchor, depth: 0, isAncestor: true, treeDistance: 2, lcaDepth: 0,
      docAffinity: 1, semanticScore: rootScore, topoKernel: computeTopologicalKernel(true, 2),
      utilityScore: computeTopologicalKernel(true, 2) * (0.35 + 0.65 * rootScore),
      l0Content: rootCapsule.l0Content, l1Summary: rootCapsule.l1Summary, l2Anchor: rootCapsule.l2Anchor,
      l0Tokens: rootCapsule.l0Tokens, l1Tokens: rootCapsule.l1Tokens, l2Tokens: rootCapsule.l2Tokens,
      merkleHex: rootMerkle.toString("hex"),
    },
    {
      id: "p1", title: parentCapsule.l2Anchor, depth: 1, isAncestor: true, treeDistance: 1, lcaDepth: 1,
      docAffinity: 1, semanticScore: 0.4, topoKernel: computeTopologicalKernel(true, 1),
      utilityScore: computeTopologicalKernel(true, 1) * (0.35 + 0.65 * 0.4),
      l0Content: parentCapsule.l0Content, l1Summary: parentCapsule.l1Summary, l2Anchor: parentCapsule.l2Anchor,
      l0Tokens: parentCapsule.l0Tokens, l1Tokens: parentCapsule.l1Tokens, l2Tokens: parentCapsule.l2Tokens,
      merkleHex: parentMerkle.toString("hex"),
    },
    {
      id: "sib-a", title: "[L2] Leaf Split Fill Factor", depth: 2, isAncestor: false, treeDistance: 2, lcaDepth: 1,
      docAffinity: 1, semanticScore: sibScore, topoKernel: computeTopologicalKernel(false, 2),
      utilityScore: computeTopologicalKernel(false, 2) * (0.35 + 0.65 * sibScore),
      l0Content: "[L2] Leaf Split Fill Factor\nConclusion: Half-full splits keep 50% minimum occupancy.",
      l1Summary: "[L2] Leaf Split Fill Factor | Key: Half-full splits keep 50% minimum occupancy.",
      l2Anchor: "[L2] Leaf Split Fill Factor: Half-full splits keep 50% minimum occupancy.",
      l0Tokens: 32, l1Tokens: 20, l2Tokens: 16, merkleHex: "aa".repeat(32),
    },
    {
      id: "distant-noise", title: "[L4] Unrelated SQL Normalization", depth: 4, isAncestor: false, treeDistance: 6, lcaDepth: 0,
      docAffinity: 0.45, semanticScore: 0.05, topoKernel: computeTopologicalKernel(false, 6),
      utilityScore: computeTopologicalKernel(false, 6) * (0.35 + 0.65 * 0.05),
      l0Content: "BCNF decomposition eliminates transitive functional dependencies.",
      l1Summary: "BCNF decomposition eliminates transitive functional dependencies.",
      l2Anchor: "BCNF decomposition",
      l0Tokens: 20, l1Tokens: 14, l2Tokens: 8, merkleHex: "bb".repeat(32),
    },
  ];

  const parentHex = parentMerkle.toString("hex");
  const packedChild1 = packMultiResolutionMemory(makeCandidates(0.82, 0.9), parentHex, 400);
  const packedChild2 = packMultiResolutionMemory(makeCandidates(0.05, 0.1), parentHex, 400);

  // CRITICAL INVARIANT: Zone 1 KV-Cacheable Prefix MUST be byte-for-byte identical across siblings!
  assert.equal(packedChild1.kvPrefixBlock, packedChild2.kvPrefixBlock);
  assert.equal(packedChild1.kvPrefixHash, packedChild2.kvPrefixHash);
  assert.ok(packedChild1.kvPrefixBlock.includes(parentHex.slice(0, 12)));

  // High-relevance sibling admitted in child1, unrelated distant noise suppressed in both
  assert.equal(packedChild1.stats.siblingsAdmitted, 1);
  assert.ok(packedChild1.adaptiveSuffixBlock.includes("Leaf Split Fill Factor"));
  assert.ok(!packedChild1.adaptiveSuffixBlock.includes("BCNF"));
  assert.equal(packedChild2.stats.siblingsAdmitted, 0);
  assert.ok(packedChild1.totalTokens <= 400);
});

test("matching titles and final replies never reuse another account's question or a previous edit", () => {
  const make = (owner, question, id = "same") => buildMemoryCapsule({
    id, course:"db", title:"Common title",
    messages:[{role:"user", text:question}, {role:"assistant", text:"OK"}],
  }, 0, undefined, owner);
  const original = make("alice", "Alice private text");
  const other = make("bob", "Bob private text");
  assert.match(other.l0Content, /Bob private text/);
  assert.doesNotMatch(other.l0Content, /Alice private text/);
  assert.notEqual(original, make("bob", "Alice private text"));
  assert.notEqual(original, make("alice", "Alice private text", "other"));
  const edited = make("alice", "Revised question");
  assert.match(edited.l0Content, /Revised question/);
  assert.notDeepEqual(original.deltaDigest, edited.deltaDigest);
});
