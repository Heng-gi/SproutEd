// Offsets refer to the original document's text nodes, not rendered markup.
export function captureTextAnchor(root, selection) {
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const raw = range.toString();
  const text = raw.trim().slice(0, 1500);
  if (!text) return null;
  const prefixRange = range.cloneRange();
  prefixRange.selectNodeContents(root);
  prefixRange.setEnd(range.startContainer, range.startOffset);
  const start = prefixRange.toString().length + raw.indexOf(raw.trim());
  const end = start + text.length;
  const content = root.textContent;
  return { text, start, end, prefix: content.slice(Math.max(0, start - 40), start), suffix: content.slice(end, end + 40) };
}

export function resolveHighlights(content, highlights) {
  return highlights.flatMap(highlight => {
    const {text, start, end, prefix, suffix} = highlight;
    if (!text) return [];
    if (Number.isInteger(start) && end === start + text.length && content.slice(start, end) === text) {
      return [{...highlight, start, end}];
    }
    // Older saved annotations only have quoted text. Locate it in the original
    // document instead of creating another paragraph at the bottom.
    let found = content.indexOf(text), best = -1, bestScore = -1;
    while (found !== -1) {
      const score = (prefix && content.slice(Math.max(0, found-prefix.length), found) === prefix ? 1 : 0)
        + (suffix && content.slice(found+text.length, found+text.length+suffix.length) === suffix ? 1 : 0);
      if (score > bestScore) { best = found; bestScore = score; }
      found = content.indexOf(text, found + 1);
    }
    return best < 0 ? [] : [{...highlight, start: best, end: best + text.length}];
  });
}
