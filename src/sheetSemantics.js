// Shared semantic color palette & zero-offset tokenizer for both Web Cheat Sheet and PDF export
// so on-screen rendering and Print/PDF preview have identical colors and typography.

export const SHEET_COLORS = {
  ink: "#111827",
  muted: "#64748b",
  headingBg: "#f1f3f6",
  warn: "#dc2626",
  key: "#2563eb",
  code: "#be123c",
  codeBg: "#f1f5f9",
  mark: "#fef08a",
  exampleBg: "#f8fafc",
  exampleInk: "#334155",
};

const SEMANTIC_RULES = [
  {
    kind: "warn",
    re: /(?:^|(?<=[\n•·\s]))(?:易错|注意|关键限制|核心坑点|易混|区分|禁忌|陷阱|重要|Caution|Warning|Trap|Note)[：:]/g,
  },
  {
    kind: "code",
    re: /\b(?:SELECT|FROM|WHERE|HAVING|GROUP BY|ORDER BY|LEFT JOIN|RIGHT JOIN|INNER JOIN|OUTER JOIN|JOIN|ON|NOT IN|NOT EXISTS|EXISTS|UNION ALL|UNION|DISTINCT|IS NULL|IS NOT NULL|CREATE TABLE|INSERT INTO|UPDATE|DELETE FROM|CHECK|GRANT|WITH GRANT OPTION|COUNT\([^)]*\)|SUM\([^)]*\)|AVG\([^)]*\)|OVER|PARTITION BY|ACID|WAL|UNDO|REDO|BCNF|1NF|2NF|3NF|NULL|UNKNOWN|FALSE|TRUE|CR[0-4](?:\.[A-Z]+)?|PDE|PTE|PGD|PDPT|GDT|LDT|TSS|IDT|PAE|PSE|IRQ|E820|BIOS|COW|SLUB|SLAB|DMA|VMALLOC|PKMAP|FIXADDR|RCU|SMP|PCI|USB|QEMU|GDB|LKM|POSIX|HTTP|TCP|UDP|DNS|TLS|BFS|DFS|LRU|FIFO|LFU)\b|0x[0-9a-fA-F]+|\[\d+:\d+\]|__[A-Z][A-Z0-9_]+|[a-zA-Z_][a-zA-Z0-9_]*\(\)|[a-z][a-z0-9]*_[a-z0-9_]+|B\+|\b(?:4KB|4MB|2MB|64KB|16KB|Ring\s*[0-3](?:[–-][0-3])?)\b/g,
  },
  {
    kind: "key",
    re: /(?<=^[•·\-]\s*|(?:\n)[•·\-]\s*)[^：:\n]{2,16}(?=[：:])/gm,
  },
];

export function semanticSpans(text, field = "text") {
  if (field !== "text" || typeof text !== "string" || !text) return [];
  const raw = [];
  for (const {kind, re} of SEMANTIC_RULES) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m[0].length > 0) raw.push({start: m.index, end: m.index + m[0].length, kind});
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  }
  raw.sort((a, b) => a.start - b.start || (a.kind === "warn" ? -1 : b.kind === "warn" ? 1 : 0));
  const merged = [];
  let cursor = 0;
  for (const span of raw) {
    if (span.start < cursor) continue;
    merged.push(span);
    cursor = span.end;
  }
  return merged;
}
