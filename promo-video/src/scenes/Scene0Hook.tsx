import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { AlertTriangle, Clock, FileWarning, MessageSquareWarning } from "lucide-react";
import { BRAND, COLORS, FONT_MONO, FONT_SANS } from "../brand";
import { clampRange, sp } from "../motion";
import { DotCanvas } from "../components/Chrome";

export const Scene0Hook: React.FC = () => {
  const frame = useCurrentFrame();

  // Phase 1 (0..108): Red alarm countdown card
  // Phase 2 (108..252): 3 rapid panic Bento cards
  // Phase 3 (252..330): Implode to center -> SproutEd clean reveal
  const collapse = clampRange(frame, 250, 286, 0, 1);
  const whiteReveal = clampRange(frame, 266, 300, 0, 1);
  const logoSpring = sp(frame, 280, "cinematic");

  // Rolling numbers for 0..38f
  const hours = Math.round(clampRange(frame, 4, 28, 99, 72));
  const pages = Math.round(clampRange(frame, 6, 34, 0, 680));

  // Frantic chat scroll offset inside panic card 1
  const chatScroll = interpolate(frame, [108, 252], [0, -340], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const card1P = sp(frame, 108, "slam");
  const card2P = sp(frame, 156, "slam");
  const card3P = sp(frame, 204, "slam");
  const heroP = sp(frame, 4, "slam");

  // Hero card shrinks slightly upward when the 3 panic cards slam in below
  const heroLift = clampRange(frame, 104, 126, 0, 1);

  return (
    <DotCanvas dark>
      {/* Subtle pulsing crimson radial urgency backdrop */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(220,38,38,0.18) 0%, rgba(11,16,26,0) 70%)",
          opacity: (1 - collapse) * (0.85 + 0.15 * Math.sin(frame * 0.25)),
        }}
      />

      {/* Imploding dark panic stage */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${1 - collapse * 0.88})`,
          opacity: 1 - collapse,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "56px 76px",
        }}
      >
        {/* Top Kinetic Punchline */}
        <div
          style={{
            transform: `translateY(${(1 - heroP) * 32 - heroLift * 18}px)`,
            opacity: heroP,
            textAlign: "center",
            marginBottom: heroLift > 0.5 ? 24 : 36,
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "7px 18px",
              borderRadius: 999,
              backgroundColor: "rgba(220, 38, 38, 0.16)",
              border: "1px solid rgba(248, 113, 113, 0.42)",
              color: "#FCA5A5",
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "0.06em",
              marginBottom: 16,
            }}
          >
            <AlertTriangle size={18} />
            期末周高能预警 · 数据库系统
          </div>
          <div
            style={{
              fontSize: heroLift > 0.1 ? 56 - heroLift * 10 : 56,
              fontWeight: 900,
              letterSpacing: "-0.03em",
              lineHeight: 1.15,
              color: "#FFFFFF",
            }}
          >
            离考试还有{" "}
            <span style={{ color: "#F87171", fontFamily: FONT_MONO }}>{hours}</span>{" "}
            小时。
            <span style={{ color: "#94A3B8", margin: "0 14px" }}>|</span>
            <span style={{ fontFamily: FONT_MONO }}>{pages}</span> 页 PPT，
            <span
              style={{
                backgroundColor: "#DC2626",
                color: "#FFFFFF",
                padding: "4px 16px",
                borderRadius: 12,
                marginLeft: 8,
              }}
            >
              已看 0 页
            </span>
          </div>
        </div>

        {/* Main Countdown Hero Card (before Bento panic cards appear, stays as compact header bar after) */}
        <div
          style={{
            width: 1580,
            padding: heroLift > 0.5 ? "24px 36px" : "42px 54px",
            borderRadius: 24,
            backgroundColor: COLORS.darkCard,
            border: "1.5px solid rgba(248,113,113,0.34)",
            boxShadow: "0 28px 80px rgba(0,0,0,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            transform: `scale(${0.92 + 0.08 * heroP})`,
            opacity: heroP,
            marginBottom: 28,
          }}
        >
          {[
            { label: "距离开考", value: `${hours}h 12m`, sub: "周五 09:00", red: true },
            { label: "未整理课件", value: "14 份", sub: "PDF · PPTX · 往年卷", red: false },
            { label: "总阅读量", value: `${pages} 页`, sub: "含 4 套模拟真题", red: false },
            { label: "当前进度", value: "0%", sub: "已看 0 页 · 错题未整理", red: true },
          ].map((m, idx) => (
            <div
              key={idx}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                paddingLeft: idx > 0 ? 36 : 0,
                borderLeft: idx > 0 ? "1px solid rgba(148,163,184,0.18)" : "none",
              }}
            >
              <span style={{ fontSize: 16, color: "#94A3B8", fontWeight: 600 }}>
                {m.label}
              </span>
              <span
                style={{
                  fontSize: heroLift > 0.5 ? 46 : 62,
                  fontWeight: 900,
                  fontFamily: FONT_MONO,
                  letterSpacing: "-0.03em",
                  color: m.red ? "#F87171" : "#F8FAFC",
                }}
              >
                {m.value}
              </span>
              <span style={{ fontSize: 15, color: "#64748B", fontWeight: 500 }}>
                {m.sub}
              </span>
            </div>
          ))}
        </div>

        {/* 3 Rapid Bento Panic Cards (108f, 156f, 204f) */}
        <div
          style={{
            width: 1580,
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 24,
            height: 410,
          }}
        >
          {/* Panic Card 1: Endless Linear AI Chat */}
          <div
            style={{
              backgroundColor: COLORS.darkCard,
              border: "1.5px solid rgba(248,113,113,0.38)",
              borderRadius: 22,
              padding: 24,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              transform: `translateY(${(1 - card1P) * 70}px) scale(${0.92 + 0.08 * card1P})`,
              opacity: card1P,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 18,
                  fontWeight: 800,
                  color: "#FCA5A5",
                }}
              >
                <MessageSquareWarning size={20} />
                聊天记录翻不到头
              </span>
              <span
                style={{
                  fontSize: 13,
                  fontFamily: FONT_MONO,
                  padding: "3px 10px",
                  borderRadius: 999,
                  backgroundColor: "rgba(220,38,38,0.22)",
                  color: "#FCA5A5",
                }}
              >
                第 43 轮追问
              </span>
            </div>
            <div
              style={{
                flex: 1,
                overflow: "hidden",
                position: "relative",
                borderRadius: 14,
                backgroundColor: "#0D1320",
                padding: 14,
              }}
            >
              <div style={{ transform: `translateY(${chatScroll}px)`, display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  "#29 B+树叶子节点指针怎么连？",
                  "#30 等等那聚簇索引和非聚簇区别呢",
                  "#31 上面说的回表查询再举个例子",
                  "#32 刚才那段 SQL 报错怎么改？",
                  "#33 那第三范式和 BCNF 怎么区分",
                  "#34 等等，幻读到底算不算不可重复读",
                  "#35 刚才第 29 轮讲的 B+ 树在哪来着？？",
                  "#36 找不到刚才那段回答了…",
                  "#37 算了我再重新问一遍吧",
                ].map((line, i) => (
                  <div
                    key={i}
                    style={{
                      padding: "10px 14px",
                      borderRadius: 10,
                      backgroundColor: i >= 6 ? "rgba(220,38,38,0.2)" : "#1A2438",
                      border: i >= 6 ? "1px solid rgba(248,113,113,0.45)" : "1px solid #26334D",
                      fontSize: 15,
                      color: i >= 6 ? "#FECACA" : "#CBD5E1",
                      fontWeight: i >= 6 ? 700 : 500,
                    }}
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Panic Card 2: Scattered Files Chaos */}
          <div
            style={{
              backgroundColor: COLORS.darkCard,
              border: "1.5px solid rgba(148,163,184,0.28)",
              borderRadius: 22,
              padding: 24,
              display: "flex",
              flexDirection: "column",
              transform: `translateY(${(1 - card2P) * 70}px) scale(${0.92 + 0.08 * card2P})`,
              opacity: card2P,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 18,
                  fontWeight: 800,
                  color: "#FDE68A",
                }}
              >
                <FileWarning size={20} />
                课件、笔记、真题散一地
              </span>
              <span
                style={{
                  fontSize: 13,
                  fontFamily: FONT_MONO,
                  padding: "3px 10px",
                  borderRadius: 999,
                  backgroundColor: "rgba(245,158,11,0.18)",
                  color: "#FDE68A",
                }}
              >
                18 个标签页
              </span>
            </div>
            <div style={{ position: "relative", flex: 1 }}>
              {[
                { name: "Ch4_事务与并发_最终版v3.pptx", tag: "PPT", top: 10, left: 6, rot: -3.5, c: "#F87171" },
                { name: "2023期末真题_缺答案.pdf", tag: "PDF", top: 76, left: 48, rot: 2.8, c: "#60A5FA" },
                { name: "实验3_SQL草稿_别删.docx", tag: "DOC", top: 142, left: 12, rot: -2.0, c: "#A78BFA" },
                { name: "未命名笔记(7).md", tag: "MD", top: 208, left: 64, rot: 3.2, c: "#FBBF24" },
                { name: "老师划的重点_糊图.jpg", tag: "IMG", top: 266, left: 18, rot: -1.5, c: "#34D399" },
              ].map((f, idx) => (
                <div
                  key={idx}
                  style={{
                    position: "absolute",
                    top: f.top,
                    left: f.left,
                    right: 12,
                    transform: `rotate(${f.rot}deg)`,
                    backgroundColor: "#1A2438",
                    border: "1px solid #2D3D5C",
                    borderRadius: 12,
                    padding: "11px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    boxShadow: "0 10px 24px rgba(0,0,0,0.35)",
                  }}
                >
                  <span style={{ fontSize: 15, fontWeight: 600, color: "#E2E8F0" }}>
                    {f.name}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      fontFamily: FONT_MONO,
                      color: f.c,
                    }}
                  >
                    {f.tag}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Panic Card 3: 02:47 AM Handwritten Cheat Sheet */}
          <div
            style={{
              backgroundColor: COLORS.darkCard,
              border: "1.5px solid rgba(248,113,113,0.42)",
              borderRadius: 22,
              padding: 24,
              display: "flex",
              flexDirection: "column",
              transform: `translateY(${(1 - card3P) * 70}px) scale(${0.92 + 0.08 * card3P})`,
              opacity: card3P,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 18,
                  fontWeight: 800,
                  color: "#FCA5A5",
                }}
              >
                <Clock size={20} />
                熬夜手抄 A4 小抄
              </span>
              <span
                style={{
                  fontSize: 20,
                  fontWeight: 900,
                  fontFamily: FONT_MONO,
                  color: "#F87171",
                }}
              >
                02:47 AM
              </span>
            </div>
            <div
              style={{
                flex: 1,
                borderRadius: 14,
                backgroundColor: "#F5F2EB",
                padding: 18,
                color: "#334155",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                position: "relative",
              }}
            >
              <div style={{ fontSize: 13, lineHeight: 1.7, fontFamily: FONT_SANS, opacity: 0.82 }}>
                <div style={{ textDecoration: "line-through", color: "#DC2626" }}>
                  1. 关系代数投影选择连接（写错行了重抄）
                </div>
                <div>2. 2PL两阶段锁：增长阶段只加锁不释放...</div>
                <div>3. B+树阶数m，关键字ceil(m/2)-1到m-1...</div>
                <div style={{ textDecoration: "line-through", color: "#DC2626" }}>
                  4. 写不下了字太丑，还有 5 章没抄完！！
                </div>
                <div style={{ color: "#94A3B8", marginTop: 8 }}>
                  （手已抽筋 · 剩余空白 45% · 3小时后早八考）
                </div>
              </div>
              <div
                style={{
                  alignSelf: "flex-end",
                  padding: "6px 14px",
                  borderRadius: 8,
                  backgroundColor: "#DC2626",
                  color: "#FFFFFF",
                  fontSize: 16,
                  fontWeight: 800,
                }}
              >
                A4 纸才抄了一半
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Crisp Architectural White Expansion -> Official Bilingual SproutEd Lockup */}
      {whiteReveal > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: COLORS.appBg,
            backgroundImage:
              "radial-gradient(rgba(76,102,148,0.16) 1.2px, transparent 1.2px)",
            backgroundSize: "24px 24px",
            clipPath: `circle(${whiteReveal * 130}% at 50% 50%)`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 24,
          }}
        >
          <div
            style={{
              position: "absolute",
              width: 760,
              height: 760,
              borderRadius: 999,
              background:
                "radial-gradient(circle, rgba(60,176,132,0.14) 0%, rgba(76,102,148,0.08) 45%, transparent 72%)",
              transform: `scale(${0.6 + 0.5 * logoSpring})`,
            }}
          />
          <Img
            src={staticFile(BRAND.lockupLight)}
            style={{
              width: 780,
              height: "auto",
              transform: `scale(${0.86 + 0.14 * logoSpring}) translateY(${(1 - logoSpring) * 24}px)`,
              opacity: logoSpring,
            }}
          />
        </div>
      )}
    </DotCanvas>
  );
};
