// Centralized brand & design-token config for SproutEd (学芽) promo video.
// Swap logo files in public/brand/ or edit strings here to update the entire film in one place.

export const BRAND = {
  zhName: "学芽",
  enName: "SproutEd",
  bilingual: "学芽 · SproutEd",
  slogan: "学得明白，考得漂亮。",
  subSlogan: "面向整门课程的开源 AI 学习工作空间",
  iconLight: "brand/sprouted-icon-light.svg",
  iconDark: "brand/sprouted-icon-dark.svg",
  lockupLight: "brand/sprouted-lockup-bilingual-light.svg",
  lockupDark: "brand/sprouted-lockup-bilingual-dark.svg",
} as const;

export const COLORS = {
  // App architectural canvas (from src/styles/tokens.css)
  appBg: "#FAFAFA",
  card: "#FFFFFF",
  surface: "#F4F6F9",
  surface2: "#EEF1F6",
  line: "#E6E9F0",
  lineStrong: "#D5DBE6",

  // Ink & brand (from src/styles/tokens.css + brand-assets)
  ink: "#102033",
  ink2: "#334155",
  muted: "#64748B",
  faint: "#94A3B8",
  brand: "#4C6694",
  brandSoft: "#EEF3FA",
  brandBorder: "#D4E0F1",
  sprout: "#3CB084",
  sproutLight: "#5EC09B",
  sproutSoft: "#EAF7F2",
  sproutBorder: "#BCE7D6",

  // Highlights & Notes (AGENTS.md invariant)
  mark: "#FFDB66",
  markSheet: "#FEF08A",
  markInk: "#242015",
  noteFill: "#E4D6FE",
  noteLine: "#693FAC",

  // Semantic Study Sheet colors (from src/sheetSemantics.js)
  keyBlue: "#2563EB",
  warnRed: "#DC2626",
  warnSoft: "#FEF2F2",
  warnBorder: "#FECACA",
  codeRose: "#BE123C",
  codeBg: "#F1F5F9",
  headingBg: "#F1F3F6",

  // Dark hook backdrop
  darkBg: "#0B101A",
  darkCard: "#131B2A",
  darkBorder: "#23304A",
} as const;

export const FONT_SANS =
  '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans SC", "Segoe UI", system-ui, sans-serif';
export const FONT_MONO =
  '"JetBrains Mono", "Cascadia Code", Consolas, "Courier New", monospace';
