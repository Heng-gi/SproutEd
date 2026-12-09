// Keep consecutive topics together, reading down each column before moving right.
export function sheetPages(heights, columns, pageHeight, headingHeight) {
  const pages = [];
  let start = 0;
  while (start < heights.length) {
    const limit = pageHeight - (start === 0 ? headingHeight : 0);
    let end = start, used = 0, count = 1;
    while (end < heights.length) {
      const height = heights[end];
      if (height > limit) break;
      if (used + height > limit) {
        if (count === columns) break;
        count++;
        used = 0;
      }
      used += height;
      end++;
    }
    // An oversized entry needs normal page breaks, not a clipped column.
    if (end === start) {
      pages.push([[start++]]);
      continue;
    }
    // Find the shortest column height that fits this page without splitting entries.
    const items = heights.slice(start, end);
    function pack(maxHeight) {
      const groups = [[]];
      let height = 0;
      items.forEach((size, i) => {
        if (height + size > maxHeight ||
            (height && items.length - i <= columns - groups.length)) {
          groups.push([]);
          height = 0;
        }
        groups.at(-1).push(start + i);
        height += size;
      });
      return groups;
    }
    let low = Math.max(...items), high = limit;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (pack(mid).length > columns) low = mid + 1;
      else high = mid;
    }
    pages.push(pack(low));
    start = end;
  }
  return pages;
}
