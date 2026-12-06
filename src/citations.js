/**
 * Parses inline document/page citations inside assistant Markdown and rewrites them
 * into compact clickable superscript links (`[1](#ail-cite-0)`) plus a deduplicated
 * sources list (GPT / Grok / Zotero-LLM style).
 *
 * Supported formats:
 *   1. Structured: `[cite:Document Title|p.11]`, `[cite:Document Title]`
 *   2. Parenthetical Chinese/English: `（来源：《第1章 绪论.pptx》第40页）`, `(Source: 《xxx》p.11)`, `（《xxx》第11页）`
 *   3. Inline title + page: `《第1章 绪论.pptx》第40页`, `《第1章 绪论.pptx》p.11`, `《第1章 绪论.pptx》第3、6、40页`
 */

const normalizeTitle = (value) =>
  String(value || "")
    .normalize("NFKC")
    .trim()
    .replace(/^[《「【"'`]+|[》」】"'`]+$/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");

const stripExt = (name) => name.replace(/\.[a-z0-9]{1,8}$/i, "");

export function resolveCitedDocument(rawTitle, docs = [], defaultDocId = null) {
  if (!Array.isArray(docs) || !docs.length) return null;
  const query = normalizeTitle(rawTitle);
  if (!query) {
    return defaultDocId ? docs.find((d) => d.id === defaultDocId) || null : null;
  }
  const queryBase = stripExt(query);
  // 1. Exact match (with or without extension)
  for (const doc of docs) {
    const name = normalizeTitle(doc.name);
    if (name === query || stripExt(name) === queryBase) return doc;
  }
  // 2. Substring match (prefer longer/closer match)
  let best = null;
  let bestScore = 0;
  for (const doc of docs) {
    const name = normalizeTitle(doc.name);
    const base = stripExt(name);
    if (name.includes(query) || query.includes(base) || base.includes(queryBase)) {
      const score = Math.min(base.length, queryBase.length) / Math.max(base.length, queryBase.length, 1);
      if (score > bestScore) {
        bestScore = score;
        best = doc;
      }
    }
  }
  if (best && bestScore >= 0.35) return best;
  if (defaultDocId && docs.length === 1) return docs.find((d) => d.id === defaultDocId) || null;
  return null;
}

function parsePageList(raw) {
  if (!raw) return [1];
  const nums = [];
  for (const m of String(raw).matchAll(/\d{1,4}/g)) {
    const n = Number(m[0]);
    if (Number.isInteger(n) && n >= 1 && n <= 5000 && !nums.includes(n)) nums.push(n);
  }
  return nums.length ? nums.slice(0, 8) : [1];
}

export function extractInlineCitations(source, docs = [], defaultDocId = null) {
  const text = String(source || "");
  if (!text || !Array.isArray(docs) || !docs.length) {
    return { text, citations: [] };
  }

  const citations = [];
  const keyToIdx = new Map();

  function register(doc, page) {
    const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
    const key = `${doc.id}:${safePage}`;
    if (keyToIdx.has(key)) return keyToIdx.get(key);
    const idx = citations.length;
    citations.push({
      index: idx + 1,
      docId: doc.id,
      docName: doc.name,
      page: safePage,
    });
    keyToIdx.set(key, idx);
    return idx;
  }

  function makeBadges(doc, pages) {
    return pages
      .map((p) => {
        const idx = register(doc, p);
        return `[${idx + 1}](#ail-cite-${idx})`;
      })
      .join("");
  }

  // Single left-to-right combined matcher so citation badge numbers [1], [2], ... always follow reading order
  const combinedCiteRe = new RegExp(
    [
      // 1. Structured `[cite:Title|p.11]` or `[cite:Title]`
      String.raw`\[cite:([^|\]]+?)(?:\|p\.?\s*(\d{1,4}))?\]`,
      // 2. Parenthetical `（来源：《Doc》第40页）` / `(Source: 《Doc》p.11)` / `（《Doc》第3、6页）`
      String.raw`[（(]\s*(?:(?:来源|出处|参考|见|Source|Ref)\s*[:：]?\s*)?《([^》\n]{1,120})》\s*[,，·\s]*(?:(?:第\s*([\d、,，\s-]{1,32})\s*[页頁张張片])|(?:(?:p\.?|page|slide)\s*#?\s*([\d,\s-]{1,24})))?\s*[）)]`,
      // 3. Inline prose `《Doc》第40页` or `《Doc》p.40`
      String.raw`《([^》\n]{1,120})》\s*(?:(?:第\s*([\d、,，\s-]{1,24})\s*[页頁张張片])|(?:(?:p\.?|page|slide)\s*#?\s*([\d,\s-]{1,20})))`,
    ].join("|"),
    "gi",
  );

  // Transform only non-code segments (preserve fenced code blocks and inline code untouched)
  function transformLine(segment) {
    return segment.replace(
      combinedCiteRe,
      (full, sTitle, sPage, pTitle, pCnPages, pEnPages, iTitle, iCnPages, iEnPages) => {
        if (sTitle !== undefined) {
          const doc = resolveCitedDocument(sTitle, docs, defaultDocId);
          if (!doc) return full;
          return makeBadges(doc, sPage ? [Number(sPage)] : [1]);
        }
        if (pTitle !== undefined) {
          const doc = resolveCitedDocument(pTitle, docs, defaultDocId);
          if (!doc) return full;
          return makeBadges(doc, parsePageList(pCnPages || pEnPages));
        }
        if (iTitle !== undefined) {
          const doc = resolveCitedDocument(iTitle, docs, defaultDocId);
          if (!doc) return full;
          return `《${iTitle}》${makeBadges(doc, parsePageList(iCnPages || iEnPages))}`;
        }
        return full;
      },
    );
  }

  // Walk lines skipping fenced code blocks and inline backtick spans
  const fenceRe = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/;
  let openFence = "";
  const rewritten = text
    .split("\n")
    .map((line) => {
      const m = line.match(fenceRe);
      if (openFence) {
        if (m && m[1][0] === openFence[0] && m[1].length >= openFence.length && !m[2].trim()) openFence = "";
        return line;
      }
      if (m) {
        openFence = m[1];
        return line;
      }
      // Split by inline code spans so backtick code is untouched
      const parts = line.split(/(`+[^`]*`+)/g);
      return parts.map((part, idx) => (idx % 2 === 1 ? part : transformLine(part))).join("");
    })
    .join("\n");

  return { text: rewritten, citations };
}
