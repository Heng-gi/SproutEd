export function sameAnchor(a, b) {
  if (a.text !== b.text || a.doc !== b.doc || (a.chat || null) !== (b.chat || null)) return false;
  if (a.chat ? (a.messageIndex != null && b.messageIndex != null && a.messageIndex !== b.messageIndex) : a.page !== b.page) return false;
  return a.start == null || b.start == null || a.start === b.start;
}

// Split at every start/end so clicking a shared part returns every matching quote.
export function highlightSegments(text, offset, ranges, choicesById) {
  const end = offset + text.length;
  const hits = ranges.filter((r) => r.start < end && r.end > offset);
  const edges = [...new Set([offset, end, ...hits.flatMap((r) =>
    [Math.max(offset, r.start), Math.min(end, r.end)])])].sort((a, b) => a - b);
  return edges.slice(1).map((to, index) => {
    const from = edges[index];
    const active = hits.filter((r) => r.start < to && r.end > from);
    const ids = active.map((r) => r.id);
    const part = {text: text.slice(from - offset, to - offset), ids};
    if (active.some(mark => mark.note)) {
      const highlighted = active.some(mark => mark.manual !== false ||
        choicesById?.get(mark.id)?.some(choice => choice.chat));
      part.annotation = highlighted ? "combined" : "note";
    }
    // A text node or PDF glyph span may end in the middle of the same overlap.
    if (ids.length && (active.some((r) => r.end === to) || ranges.some((r) => r.start === to))) {
      const count = ids.reduce((total, id) => total + (choicesById?.get(id)?.length || 1), 0);
      if (count > 1) part.count = count;
    }
    return part;
  });
}

export function highlightChoicesById(marks, chats) {
  const available = new Map(chats.filter((c) => !c.trash).map((c) => [c.id, c]));
  const chatIds = new Map(marks.map((mark) => [mark.id, new Set(mark.chats)]));
  for (const chat of available.values()) {
    for (const message of chat.messages) {
      for (const ref of message.refs || []) chatIds.get(ref.id)?.add(chat.id);
    }
  }
  return new Map(marks.map((mark) => {
    const choices = [];
    for (const id of chatIds.get(mark.id)) {
      if (available.has(id)) choices.push({mark, chat: available.get(id)});
    }
    if (!choices.length) choices.push({mark, chat: null});
    return [mark.id, choices];
  }));
}

export function conversationSubtree(chats, roots) {
  const children = new Map();
  for (const chat of chats) {
    if (!children.has(chat.parent)) children.set(chat.parent, []);
    children.get(chat.parent).push(chat.id);
  }
  const ids = new Set(roots);
  for (const id of ids) {
    for (const child of children.get(id) || []) ids.add(child);
  }
  return ids;
}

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
    if (highlight.wholeMessage) return [{...highlight,start:0,end:content.length}];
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
