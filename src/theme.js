// Change this one value to set the team's default theme color.
export const defaultThemeColor = "#245cd1";

export function workspaceZoom() {
  return Number(getComputedStyle(document.documentElement).zoom) || 1;
}

export const normalTextSize = 17;
export const textSizes = [[15, "Small"], [normalTextSize, "Medium"], [20, "Large"]];
export function readingSize(value) {
  const size = Number(value);
  if (!Number.isFinite(size) || size <= 0) return normalTextSize;
  if (size <= 16) return 15;
  return size >= 19 ? 20 : normalTextSize;
}
