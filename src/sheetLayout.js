export const sheetDimensions = {
  fontSizePt: {min:6, max:14, step:0.5},
  marginMm: {min:4, max:20, step:1},
  lineSpacing: {min:1.1, max:2, step:0.1},
};

export function validSheetDimension(value, {min,max,step}) {
  if (!Number.isFinite(value) || value < min || value > max) return false;
  const steps = (value-min)/step;
  return Math.abs(steps-Math.round(steps)) < 1e-8;
}

export function sheetPrintSettings(sheet) {
  // Older courses store a size name and have no custom paper dimensions.
  return {
    columns: Number.isInteger(sheet.columns) && sheet.columns>=1 && sheet.columns<=6 ? sheet.columns : 4,
    fontSizePt: sheet.fontSizePt ?? ({Small:7.5,Medium:9,Large:11}[sheet.size] || 7.5),
    marginMm: sheet.marginMm ?? 6,
    lineSpacing: sheet.lineSpacing ?? 1.2,
  };
}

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
