import { Easing, interpolate, spring } from "remotion";

export const FPS = 60;
export const WIDTH = 1920;
export const HEIGHT = 1080;

// Exact beat-locked 38.0s timeline (2280 frames @ 60fps)
export const TIMELINE = {
  hook: { start: 0, duration: 330 },       // 0.0s - 5.5s
  planNotes: { start: 330, duration: 480 }, // 5.5s - 13.5s
  convTree: { start: 810, duration: 540 },  // 13.5s - 22.5s
  knowledge: { start: 1350, duration: 330 }, // 22.5s - 28.0s
  cheatSheet: { start: 1680, duration: 420 }, // 28.0s - 35.0s
  outro: { start: 2100, duration: 180 },    // 35.0s - 38.0s
} as const;

export const TOTAL_FRAMES = 2280;

export const SPRINGS = {
  snappy: { damping: 18, stiffness: 220, mass: 0.7 },
  cinematic: { damping: 24, stiffness: 130, mass: 0.9 },
  slam: { damping: 14, stiffness: 280, mass: 0.65 },
  gentle: { damping: 28, stiffness: 90, mass: 1.0 },
} as const;

export function sp(
  frame: number,
  delay = 0,
  preset: keyof typeof SPRINGS = "snappy"
): number {
  return spring({
    frame: Math.max(0, frame - delay),
    fps: FPS,
    config: SPRINGS[preset],
  });
}

export function clampRange(
  frame: number,
  inStart: number,
  inEnd: number,
  outStart: number,
  outEnd: number,
  easing = Easing.out(Easing.cubic)
): number {
  return interpolate(frame, [inStart, inEnd], [outStart, outEnd], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });
}

export function fadeInOut(
  frame: number,
  start: number,
  end: number,
  fadeIn = 12,
  fadeOut = 12
): number {
  const inVal = interpolate(frame, [start, start + fadeIn], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const outVal = interpolate(frame, [end - fadeOut, end], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return Math.min(inVal, outVal);
}
