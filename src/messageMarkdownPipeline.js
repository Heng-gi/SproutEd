import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import {highlightSegments, resolveHighlights} from "./highlights.js";

export const messageRemark = [remarkGfm, remarkMath];

export function normalizeMathDelimiters(source) {
  const fence = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/;
  let open = "";
  let inline = "";
  return source.split("\n").map(line => {
    const match = line.match(fence);
    if (open) {
      if (match && match[1][0] === open[0] && match[1].length >= open.length && !match[2].trim()) open = "";
      return line;
    }
    if (match && !inline) {
      open = match[1];
      return line;
    }
    if (/^(?: {4}|\t)/.test(line)) return line;
    return line.replace(/`+|\\\\|\\[()[\]]/g, token => {
      if (token[0] === "`") {
        if (inline === token) inline = "";
        else if (!inline) inline = token;
      }
      if (inline || token === "\\\\") return token;
      return ({"\\(":"$ ", "\\)":" $", "\\[":"$$", "\\]":"$$"})[token] || token;
    });
  }).join("\n");
}

export function markMessage({highlights = [], choicesById, source = ""} = {}) {
  return tree => {
    function prepare(node) {
      if (!node.children) return;
      node.children = node.children.filter(child => child.tagName !== "annotation");
      node.children = node.children.map(child => child.tagName === "img"
        ? {type:"text", value:child.properties.alt || ""} : child);
      for (const child of node.children) prepare(child);
    }
    prepare(tree);
    if (!highlights.length) return;
    const pieces = [];
    let rendered = "";
    function collect(node, inherited) {
      const position = node.position || inherited;
      if (node.type === "text") {
        const start = position && source.indexOf(node.value, position.start.offset);
        if (start >= 0 && start + node.value.length <= position.end.offset) {
          pieces.push({sourceStart:start, sourceEnd:start + node.value.length, offset:rendered.length});
        }
        rendered += node.value;
      }
      for (const child of node.children || []) collect(child, position);
    }
    collect(tree);
    const legacy = source.split("\n\n").join("");
    function rawOffset(offset, ending = false) {
      let rest = offset;
      let cursor = 0;
      for (const paragraph of source.split("\n\n")) {
        if (rest < paragraph.length || ending && rest === paragraph.length) return cursor + rest;
        rest -= paragraph.length;
        cursor += paragraph.length + 2;
      }
      return source.length;
    }
    const ranges = highlights.flatMap(highlight => {
      if (highlight.renderedAnchor || highlight.wholeMessage || !source) return resolveHighlights(rendered, [highlight]);
      const [match] = resolveHighlights(legacy, [highlight]);
      if (match) {
        const from = rawOffset(match.start);
        const to = rawOffset(match.end, true);
        const hits = pieces.filter(piece => piece.sourceStart < to && piece.sourceEnd > from);
        if (hits.length) {
          const first = hits[0], last = hits.at(-1);
          return [{...highlight, start:first.offset + Math.max(0, from - first.sourceStart),
            end:last.offset + Math.min(to, last.sourceEnd) - last.sourceStart}];
        }
      }
      return resolveHighlights(rendered, [highlight]);
    });
    let offset = 0;
    function paint(node, inMath = false) {
      if (!node.children) return;
      inMath ||= node.tagName === "math";
      node.children = node.children.flatMap(child => {
        if (child.type !== "text") {
          paint(child, inMath);
          return [child];
        }
        const start = offset;
        offset += child.value.length;
        if (inMath) return [child];
        return highlightSegments(child.value, start, ranges, choicesById).map(part => {
          const value = {type:"text", value:part.text};
          return part.ids.length ? {type:"element", tagName:"mark", children:[value],
            properties:{"data-highlight-ids":JSON.stringify(part.ids), "data-annotation":part.annotation,
              "data-highlight-count":part.count}} : value;
        });
      });
    }
    paint(tree);
  };
}

const STUDY_INLINE_RE = /(==[^=\n]{2,120}==|(?:易错|注意|关键限制|核心坑点|易混|区分|禁忌|陷阱|重要|Caution|Warning|Trap|Note)[：:]|\b(?:SELECT|FROM|WHERE|HAVING|GROUP BY|ORDER BY|LEFT JOIN|RIGHT JOIN|INNER JOIN|OUTER JOIN|NOT IN|NOT EXISTS|UNION ALL|IS NULL|IS NOT NULL|CREATE TABLE|INSERT INTO|UPDATE|DELETE FROM|CHECK|GRANT|ACID|WAL|UNDO|REDO|BCNF|1NF|2NF|3NF|CR[0-4](?:\.[A-Z]+)?|PDE|PTE|PGD|PDPT|GDT|LDT|TSS|IDT|PAE|PSE|IRQ|E820|BIOS|COW|SLUB|SLAB|DMA|VMALLOC|PKMAP|FIXADDR|RCU)\b|0x[0-9a-fA-F]+|\[\d+:\d+\]|__[A-Z][A-Z0-9_]+|[a-zA-Z_][a-zA-Z0-9_]*\(\)|[a-z][a-z0-9]*_[a-z0-9_]+)/g;

export function decorateStudyNote() {
  return tree => {
    function walk(node, skip = false) {
      if (!node?.children) return;
      const locked = skip || ["code", "pre", "math", "a", "mark", "h1", "h2", "h3", "h4"].includes(node.tagName);
      node.children = node.children.flatMap(child => {
        if (child.type !== "text") {
          walk(child, locked);
          return [child];
        }
        if (locked) return [child];
        const text = child.value;
        STUDY_INLINE_RE.lastIndex = 0;
        let match, last = 0;
        const out = [];
        while ((match = STUDY_INLINE_RE.exec(text))) {
          const token = match[0];
          if (match.index > last) out.push({type:"text", value:text.slice(last, match.index)});
          if (token.startsWith("==") && token.endsWith("==")) {
            out.push({type:"element", tagName:"span", properties:{className:["study-hl"]}, children:[{type:"text", value:token.slice(2, -2)}]});
          } else if (/[：:]$/.test(token)) {
            out.push({type:"element", tagName:"span", properties:{className:["study-warn"]}, children:[{type:"text", value:token}]});
          } else {
            out.push({type:"element", tagName:"code", properties:{className:["study-auto-code"]}, children:[{type:"text", value:token}]});
          }
          last = match.index + token.length;
        }
        if (!out.length) return [child];
        if (last < text.length) out.push({type:"text", value:text.slice(last)});
        return out;
      });
    }
    walk(tree, false);
  };
}

export const messageRehype = [
  [rehypeKatex, {output:"mathml", trust:false}],
  [rehypeHighlight, {ignoreMissing:true}],
];
