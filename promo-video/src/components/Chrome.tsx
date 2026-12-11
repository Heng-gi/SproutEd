import React from "react";
import { Img, staticFile } from "remotion";
import { BRAND, COLORS, FONT_SANS } from "../brand";
import { sp } from "../motion";

export const DotCanvas: React.FC<{
  children: React.ReactNode;
  dark?: boolean;
  style?: React.CSSProperties;
}> = ({ children, dark = false, style }) => (
  <div
    style={{
      position: "relative",
      width: "100%",
      height: "100%",
      overflow: "hidden",
      fontFamily: FONT_SANS,
      backgroundColor: dark ? COLORS.darkBg : COLORS.appBg,
      backgroundImage: dark
        ? "radial-gradient(rgba(148,163,184,0.14) 1.2px, transparent 1.2px)"
        : "radial-gradient(rgba(76,102,148,0.15) 1.2px, transparent 1.2px)",
      backgroundSize: "24px 24px",
      color: dark ? "#F8FAFC" : COLORS.ink,
      ...style,
    }}
  >
    {children}
  </div>
);

export const TopProgressPill: React.FC<{
  activeStep: number; // 0..3
  label: string;
  opacity?: number;
}> = ({ activeStep, label, opacity = 1 }) => {
  const steps = 4;
  return (
    <div
      style={{
        position: "absolute",
        top: 28,
        left: 44,
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "9px 18px 9px 14px",
        borderRadius: 999,
        backgroundColor: "rgba(255,255,255,0.92)",
        border: `1px solid ${COLORS.line}`,
        boxShadow: "0 6px 20px rgba(16,32,51,0.06)",
        backdropFilter: "blur(8px)",
        opacity,
      }}
    >
      <Img
        src={staticFile(BRAND.iconLight)}
        style={{ width: 22, height: 26, objectFit: "contain" }}
      />
      <span
        style={{
          fontSize: 16,
          fontWeight: 700,
          letterSpacing: "-0.01em",
          color: COLORS.ink,
        }}
      >
        {BRAND.bilingual}
      </span>
      <div
        style={{
          width: 1,
          height: 16,
          backgroundColor: COLORS.lineStrong,
        }}
      />
      <span
        style={{
          fontSize: 15,
          fontWeight: 600,
          color: COLORS.brand,
        }}
      >
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 4 }}>
        {Array.from({ length: steps }).map((_, i) => (
          <div
            key={i}
            style={{
              width: i === activeStep ? 22 : 7,
              height: 7,
              borderRadius: 999,
              backgroundColor:
                i === activeStep
                  ? COLORS.sprout
                  : i < activeStep
                  ? COLORS.brand
                  : COLORS.lineStrong,
            }}
          />
        ))}
      </div>
    </div>
  );
};

export const PunchCaption: React.FC<{
  frame: number;
  delay?: number;
  text: string;
  accent?: string;
  position?: "bottom-center" | "top-right" | "bottom-left";
  dark?: boolean;
  opacity?: number;
}> = ({
  frame,
  delay = 0,
  text,
  accent,
  position = "bottom-center",
  dark = true,
  opacity = 1,
}) => {
  const p = sp(frame, delay, "snappy");
  const posStyle: React.CSSProperties =
    position === "bottom-center"
      ? {
          bottom: 34,
          left: "50%",
          transform: `translate(-50%, ${(1 - p) * 26}px) scale(${0.94 + 0.06 * p})`,
        }
      : position === "top-right"
      ? {
          top: 26,
          right: 44,
          transform: `translate(0, ${(1 - p) * -18}px) scale(${0.94 + 0.06 * p})`,
        }
      : {
          bottom: 36,
          left: 48,
          transform: `translate(0, ${(1 - p) * 24}px) scale(${0.94 + 0.06 * p})`,
        };

  return (
    <div
      style={{
        position: "absolute",
        zIndex: 80,
        padding: "14px 28px",
        borderRadius: 16,
        backgroundColor: dark
          ? "rgba(16, 32, 51, 0.92)"
          : "rgba(255, 255, 255, 0.96)",
        border: dark
          ? "1px solid rgba(255,255,255,0.14)"
          : `1px solid ${COLORS.lineStrong}`,
        boxShadow: dark
          ? "0 18px 44px rgba(10, 18, 30, 0.34)"
          : "0 14px 36px rgba(16, 32, 51, 0.14)",
        color: dark ? "#FFFFFF" : COLORS.ink,
        fontSize: 30,
        fontWeight: 800,
        letterSpacing: "-0.02em",
        whiteSpace: "nowrap",
        display: "flex",
        alignItems: "center",
        gap: 12,
        opacity: p * opacity,
        ...posStyle,
      }}
    >
      {accent ? (
        <>
          <span>{text}</span>
          <span
            style={{
              color: dark ? COLORS.mark : COLORS.sprout,
            }}
          >
            {accent}
          </span>
        </>
      ) : (
        <span>{text}</span>
      )}
    </div>
  );
};

export const AnimatedCursor: React.FC<{
  x: number;
  y: number;
  clicking?: boolean;
  opacity?: number;
}> = ({ x, y, clicking = false, opacity = 1 }) => {
  if (opacity <= 0.01) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        zIndex: 100,
        pointerEvents: "none",
        opacity,
        transform: `scale(${clicking ? 0.86 : 1})`,
      }}
    >
      {clicking && (
        <div
          style={{
            position: "absolute",
            left: -14,
            top: -14,
            width: 34,
            height: 34,
            borderRadius: 999,
            border: `2.5px solid ${COLORS.sprout}`,
            backgroundColor: "rgba(60, 176, 132, 0.22)",
          }}
        />
      )}
      <svg width="30" height="34" viewBox="0 0 28 32" fill="none">
        <path
          d="M4 2.5L24.5 16.2L15.2 18.1L19.6 27.6L15.5 29.5L11.1 20L4 25.4V2.5Z"
          fill="#102033"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
