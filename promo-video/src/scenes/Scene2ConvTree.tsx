import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import {
  ArrowUpRight,
  GitBranch,
  MessageSquare,
  Quote,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { COLORS, FONT_MONO } from "../brand";
import { clampRange, fadeInOut, sp } from "../motion";
import {
  AnimatedCursor,
  DotCanvas,
  PunchCaption,
  TopProgressPill,
} from "../components/Chrome";

export const Scene2ConvTree: React.FC = () => {
  const frame = useCurrentFrame();

  // Phase 0 (0..66): Cross out endless linear chat ("别再往上翻聊天记录了。")
  // Phase 1 (66..325): Spacious Document + Highlight + UNFOLDING Margin Note & 2 Sub-Chats + Indented Tree
  // Phase 2 (325..540): Dual-Pane Parent/Child Conversation Tree + Click Highlight to Jump Back!
  const introOut = clampRange(frame, 54, 70, 0, 1);
  const stageIn = clampRange(frame, 62, 82, 0, 1);

  // Yellow highlight drag (f=88..126)
  const highlightSweep = clampRange(frame, 88, 126, 0, 100);
  // Click badge "2" at f=148 -> Unfold margin callouts with spacious gaps!
  const unfold1 = sp(frame, 152, "cinematic");
  const unfold2 = sp(frame, 168, "cinematic");
  const unfold3 = sp(frame, 184, "cinematic");
  const lineDraw = clampRange(frame, 150, 198, 0, 1);

  // Phase 2 dual-pane transition (f=322..354)
  const dualPane = clampRange(frame, 322, 354, 0, 1);
  // Jump-back pulse when clicking yellow quote chip at f=452
  const jumpBackPulse = sp(frame, 452, "slam");

  // Cursor path across Phase 1 & Phase 2
  let cx = 420;
  let cy = 472;
  let clicking = false;
  if (frame < 132) {
    cx = clampRange(frame, 88, 126, 392, 872);
    cy = 474;
  } else if (frame < 290) {
    cx = clampRange(frame, 132, 148, 872, 922);
    cy = clampRange(frame, 132, 148, 474, 520);
    clicking = frame >= 146 && frame <= 155;
  } else if (frame < 360) {
    cx = clampRange(frame, 290, 322, 922, 1380);
    cy = clampRange(frame, 290, 322, 520, 515);
    clicking = frame >= 320 && frame <= 328;
  } else {
    cx = clampRange(frame, 415, 450, 1380, 1240);
    cy = clampRange(frame, 415, 450, 515, 224);
    clicking = frame >= 450 && frame <= 459;
  }

  return (
    <DotCanvas>
      {/* =====================================================
          PHASE 0: Cross out endless scrolling linear chat (0..66f)
         ===================================================== */}
      {introOut < 0.99 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: COLORS.darkBg,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            opacity: 1 - introOut,
            zIndex: 90,
          }}
        >
          <div
            style={{
              position: "relative",
              width: 980,
              height: 400,
              borderRadius: 24,
              backgroundColor: COLORS.darkCard,
              border: "1px solid #26344F",
              overflow: "hidden",
              padding: 28,
              marginBottom: 34,
            }}
          >
            <div
              style={{
                transform: `translateY(${interpolate(frame, [0, 56], [0, -240])}px)`,
                display: "flex",
                flexDirection: "column",
                gap: 14,
                opacity: 0.72,
              }}
            >
              {[
                "用户：为什么 RR 还会出现幻读？",
                "AI：幻读是指同一事务中两次范围查询结果行数不一致…",
                "用户：那行锁为什么锁不住？",
                "AI：因为行锁只作用于已有索引记录…",
                "用户：等等，上面你说的第 2 种情况能再展开吗？",
                "AI：好的，回到刚才的聚簇索引…",
                "用户：不对，我问的是 20 分钟前那个事务表！",
              ].map((m, i) => (
                <div
                  key={i}
                  style={{
                    padding: "14px 20px",
                    borderRadius: 14,
                    backgroundColor: i % 2 === 0 ? "#1E293B" : "#151E2E",
                    color: "#CBD5E1",
                    fontSize: 20,
                    fontWeight: 600,
                  }}
                >
                  {m}
                </div>
              ))}
            </div>
            {/* Crimson Diagonal Strike */}
            <svg
              width="980"
              height="400"
              style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
            >
              <line
                x1="70"
                y1="350"
                x2={70 + clampRange(frame, 16, 36, 0, 840)}
                y2={350 - clampRange(frame, 16, 36, 0, 300)}
                stroke="#EF4444"
                strokeWidth="12"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div
            style={{
              fontSize: 58,
              fontWeight: 900,
              color: "#FFFFFF",
              letterSpacing: "-0.03em",
              transform: `scale(${0.92 + 0.08 * sp(frame, 8, "slam")})`,
            }}
          >
            别再往上翻<span style={{ color: "#F87171" }}>聊天记录</span>了。
          </div>
        </div>
      )}

      {/* =====================================================
          PHASE 1 & 2: SPACIOUS UNFOLDING MARGIN ANNOTATIONS & CONVERSATION TREE
         ===================================================== */}
      <TopProgressPill activeStep={1} label="对话树 · 旁注展开与双栏秒回溯" opacity={stageIn} />

      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: stageIn,
          padding: "96px 40px 44px 40px",
        }}
      >
        {/* FAR-LEFT: Spacious Indented Conversation Tree Sidebar (Always visible, opens up further in Phase 2) */}
        <div
          style={{
            position: "absolute",
            left: 40,
            top: 96,
            width: 268,
            height: 928,
            borderRadius: 22,
            backgroundColor: "#FFFFFF",
            border: `1.5px solid ${COLORS.line}`,
            boxShadow: "0 14px 36px rgba(16,32,51,0.06)",
            padding: "22px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 16,
              fontWeight: 800,
              color: COLORS.ink,
              paddingBottom: 12,
              borderBottom: `1px solid ${COLORS.line}`,
            }}
          >
            <GitBranch size={18} color={COLORS.sprout} />
            课程对话树
          </div>

          {/* Spacious Tree Hierarchy with Clear Branch Connectors */}
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 18, paddingTop: 6 }}>
            {/* Vertical trunk line */}
            <div
              style={{
                position: "absolute",
                left: 16,
                top: 46,
                height: 292,
                width: 2.5,
                backgroundColor: COLORS.brandBorder,
                borderRadius: 2,
              }}
            />
            {/* Active green path highlight in Phase 2 */}
            <div
              style={{
                position: "absolute",
                left: 16,
                top: 46,
                height: dualPane * 108,
                width: 3,
                backgroundColor: COLORS.sprout,
                borderRadius: 2,
              }}
            />

            {/* Root Node */}
            <div
              style={{
                padding: "13px 14px",
                borderRadius: 14,
                backgroundColor: COLORS.brandSoft,
                border: `1.5px solid ${COLORS.brandBorder}`,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 800, color: COLORS.brand, marginBottom: 4 }}>
                根对话 · Ch4 精读
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, color: COLORS.ink }}>
                事务隔离与并发总览
              </div>
            </div>

            {/* Child Branch 1 (Spaciously Indented) */}
            <div style={{ paddingLeft: 32, position: "relative" }}>
              <div
                style={{
                  position: "absolute",
                  left: 16,
                  top: 26,
                  width: 16,
                  height: 2.5,
                  backgroundColor: dualPane > 0.3 ? COLORS.sprout : COLORS.brandBorder,
                }}
              />
              <div
                style={{
                  padding: "13px 14px",
                  borderRadius: 14,
                  backgroundColor: dualPane > 0.3 ? COLORS.sproutSoft : "#FFFFFF",
                  border: `1.5px solid ${dualPane > 0.3 ? COLORS.sprout : COLORS.lineStrong}`,
                  boxShadow: dualPane > 0.3 ? "0 8px 20px rgba(60,176,132,0.16)" : "none",
                  opacity: 0.45 + 0.55 * unfold2,
                  transform: `translateX(${(1 - unfold2) * -10}px)`,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, color: COLORS.sprout, marginBottom: 3 }}>
                  ↳ 高亮分支 1 · P.28
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: COLORS.ink }}>
                  为什么幻读需要间隙锁？
                </div>
              </div>
            </div>

            {/* Grandchild Node */}
            <div style={{ paddingLeft: 54, position: "relative" }}>
              <div
                style={{
                  position: "absolute",
                  left: 40,
                  top: -18,
                  height: 44,
                  width: 2,
                  backgroundColor: COLORS.lineStrong,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: 40,
                  top: 26,
                  width: 14,
                  height: 2,
                  backgroundColor: COLORS.lineStrong,
                }}
              />
              <div
                style={{
                  padding: "11px 13px",
                  borderRadius: 12,
                  backgroundColor: COLORS.surface,
                  border: `1px solid ${COLORS.line}`,
                  opacity: 0.35 + 0.65 * unfold3,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: COLORS.muted, marginBottom: 2 }}>
                  ↳ 二级追问
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.ink2 }}>
                  间隙锁会导致死锁吗？
                </div>
              </div>
            </div>

            {/* Child Branch 2 */}
            <div style={{ paddingLeft: 32, position: "relative" }}>
              <div
                style={{
                  position: "absolute",
                  left: 16,
                  top: 26,
                  width: 16,
                  height: 2.5,
                  backgroundColor: COLORS.brandBorder,
                }}
              />
              <div
                style={{
                  padding: "13px 14px",
                  borderRadius: 14,
                  backgroundColor: "#FFFFFF",
                  border: `1.5px solid ${COLORS.line}`,
                  opacity: 0.45 + 0.55 * unfold3,
                  transform: `translateX(${(1 - unfold3) * -10}px)`,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, color: COLORS.brand, marginBottom: 3 }}>
                  ↳ 高亮分支 2 · P.28
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: COLORS.ink }}>
                  2024 真题锁范围演练
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: "auto",
              padding: "14px 16px",
              borderRadius: 14,
              backgroundColor: COLORS.surface,
              fontSize: 14,
              color: COLORS.muted,
              lineHeight: 1.55,
              fontWeight: 600,
            }}
          >
            每一处高亮都锚定在原件页码，前后分支随时切换不丢上下文。
          </div>
        </div>

        {/* =====================================================
            PHASE 1 MAIN AREA: PDF + SPACIOUS UNFOLDING MARGIN ANNOTATIONS
           ===================================================== */}
        {dualPane < 0.99 && (
          <div
            style={{
              position: "absolute",
              left: 334,
              top: 96,
              right: 40,
              height: 928,
              opacity: 1 - dualPane,
              transform: `translateX(${-dualPane * 60}px)`,
            }}
          >
            {/* Document Reader Card (Left-Center, crisp & uncrowded) */}
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: 680,
                height: 928,
                borderRadius: 24,
                backgroundColor: "#FFFFFF",
                border: `1.5px solid ${COLORS.lineStrong}`,
                boxShadow: "0 20px 54px rgba(16,32,51,0.08)",
                padding: "28px 36px",
                display: "flex",
                flexDirection: "column",
                gap: 20,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingBottom: 16,
                  borderBottom: `1px solid ${COLORS.line}`,
                }}
              >
                <span style={{ fontSize: 18, fontWeight: 800, color: COLORS.ink }}>
                  Ch4_事务与并发控制.pdf
                </span>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 14,
                    fontWeight: 700,
                    padding: "4px 12px",
                    borderRadius: 8,
                    backgroundColor: COLORS.surface2,
                    color: COLORS.brand,
                  }}
                >
                  第 28 / 46 页
                </span>
              </div>

              <div style={{ fontSize: 24, fontWeight: 900, color: COLORS.ink }}>
                4.3 InnoDB 锁机制与幻读控制
              </div>

              <div style={{ fontSize: 19, lineHeight: 1.85, color: COLORS.ink2 }}>
                在可重复读（Repeatable Read）隔离级别下，普通的{" "}
                <code style={{ fontFamily: FONT_MONO, color: COLORS.codeRose }}>SELECT</code>{" "}
                查询属于快照读，通过 MVCC 读取历史版本，不阻塞写入。
              </div>

              {/* Highlighted & Annotated Core Passage */}
              <div style={{ fontSize: 20, lineHeight: 1.95, color: COLORS.ink }}>
                当执行带锁的范围查询（当前读）时，
                <span
                  style={{
                    backgroundImage: `linear-gradient(90deg, ${COLORS.mark} ${highlightSweep}%, transparent ${highlightSweep}%)`,
                    padding: "3px 4px",
                    borderRadius: 4,
                    fontWeight: 700,
                    color: COLORS.markInk,
                  }}
                >
                  InnoDB 会使用临键锁（Next-Key Lock）同时锁定索引记录本身以及记录之前的间隙，
                </span>
                <span
                  style={{
                    backgroundColor: highlightSweep > 75 ? COLORS.noteFill : "transparent",
                    borderBottom: highlightSweep > 75 ? `3px solid ${COLORS.noteLine}` : "none",
                    padding: "3px 5px",
                    borderRadius: 4,
                    fontWeight: 800,
                    color: COLORS.ink,
                  }}
                >
                  从而彻底阻止其他事务在查询范围内插入新行产生幻读
                </span>
                {/* Signature Overlap Count Badge "2" */}
                {highlightSweep > 85 && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 28,
                      height: 28,
                      borderRadius: 999,
                      backgroundColor: COLORS.ink,
                      color: COLORS.mark,
                      fontSize: 15,
                      fontWeight: 900,
                      fontFamily: FONT_MONO,
                      marginLeft: 6,
                      verticalAlign: "middle",
                      boxShadow: "0 4px 12px rgba(16,32,51,0.28)",
                    }}
                  >
                    2
                  </span>
                )}
                。
              </div>

              <div style={{ fontSize: 18, lineHeight: 1.85, color: COLORS.muted }}>
                若查询条件未命中索引，InnoDB 将退化为全表扫描并在聚簇索引所有记录与间隙上加锁，大幅降低并发吞吐量，工程中应确保范围条件走二级索引或主键索引。
              </div>

              {/* Compact Bottom Formula Box */}
              <div
                style={{
                  marginTop: "auto",
                  padding: "18px 22px",
                  borderRadius: 14,
                  backgroundColor: COLORS.surface,
                  border: `1px solid ${COLORS.line}`,
                  fontFamily: FONT_MONO,
                  fontSize: 16,
                  color: COLORS.ink,
                }}
              >
                Next-Key Lock = Record Lock (记录锁) + Gap Lock (左开右闭间隙锁)
              </div>
            </div>

            {/* Curved Leader Lines connecting Highlight -> Spacious Unfolded Margin Callouts */}
            <svg
              width="1546"
              height="928"
              style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 10 }}
            >
              {/* Purple line to Margin Note Card */}
              <path
                d="M 622 418 C 700 418, 700 185, 768 185"
                fill="none"
                stroke={COLORS.noteLine}
                strokeWidth="2.8"
                strokeDasharray="6 5"
                pathLength={1}
                strokeDashoffset={1 - lineDraw}
                opacity={unfold1}
              />
              {/* Warm amber/emerald line to Sub-Chat 1 */}
              <path
                d="M 622 426 C 705 426, 705 445, 768 445"
                fill="none"
                stroke={COLORS.sprout}
                strokeWidth="3"
                pathLength={1}
                strokeDashoffset={1 - lineDraw}
                opacity={unfold2}
              />
              {/* Slate-blue line to Sub-Chat 2 */}
              <path
                d="M 622 434 C 705 434, 705 715, 768 715"
                fill="none"
                stroke={COLORS.brand}
                strokeWidth="2.8"
                pathLength={1}
                strokeDashoffset={1 - lineDraw}
                opacity={unfold3}
              />
              {/* Anchor dot on badge */}
              {lineDraw > 0.05 && (
                <circle cx="622" cy="426" r="6" fill={COLORS.sprout} />
              )}
            </svg>

            {/* RIGHT MARGIN: 3 SPACIOUSLY SEPARATED UNFOLDED CALLOUT CARDS (拉开间距!) */}
            <div
              style={{
                position: "absolute",
                left: 768,
                top: 42,
                width: 770,
                display: "flex",
                flexDirection: "column",
                gap: 32,
              }}
            >
              {/* Margin Callout 1: Lavender Personal Annotation */}
              <div
                style={{
                  padding: "24px 28px",
                  borderRadius: 22,
                  backgroundColor: "#F9F5FF",
                  border: `2px solid ${COLORS.noteLine}`,
                  boxShadow: "0 18px 42px rgba(105,63,172,0.12)",
                  transform: `translateX(${(1 - unfold1) * 70}px) scale(${0.94 + 0.06 * unfold1})`,
                  opacity: unfold1,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 16,
                      fontWeight: 900,
                      color: COLORS.noteLine,
                    }}
                  >
                    <StickyNote size={18} />
                    淡紫批注旁注 · P.28
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: COLORS.noteLine, opacity: 0.75 }}>
                    展开编辑
                  </span>
                </div>
                <div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.6, color: COLORS.ink }}>
                  考前必背！区分「快照读不加锁」和「当前读加临键锁」，去年期末大题第二问直接考这里。
                </div>
              </div>

              {/* Margin Callout 2: Linked Sub-Conversation 1 */}
              <div
                style={{
                  padding: "24px 28px",
                  borderRadius: 22,
                  backgroundColor: "#FFFFFF",
                  border: `2px solid ${COLORS.sprout}`,
                  boxShadow: "0 20px 48px rgba(60,176,132,0.16)",
                  transform: `translateX(${(1 - unfold2) * 85}px) scale(${0.94 + 0.06 * unfold2})`,
                  opacity: unfold2,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 12px",
                      borderRadius: 999,
                      backgroundColor: COLORS.sproutSoft,
                      color: COLORS.sprout,
                      fontSize: 14,
                      fontWeight: 800,
                    }}
                  >
                    <GitBranch size={15} />
                    高亮对应子对话 ① · 3 轮深挖
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 15, fontWeight: 800, color: COLORS.sprout }}>
                    进入双栏 <ArrowUpRight size={17} />
                  </span>
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, color: COLORS.ink, marginBottom: 8 }}>
                  为什么幻读必须靠间隙锁，行锁不够吗？
                </div>
                <div style={{ fontSize: 17, color: COLORS.ink2, lineHeight: 1.6 }}>
                  AI：行锁只能锁住<strong>已存在</strong>的索引记录，挡不住其他事务往范围空隙里{" "}
                  <code style={{ fontFamily: FONT_MONO, color: COLORS.codeRose }}>INSERT</code> 新行…
                </div>
              </div>

              {/* Margin Callout 3: Linked Sub-Conversation 2 */}
              <div
                style={{
                  padding: "24px 28px",
                  borderRadius: 22,
                  backgroundColor: "#FFFFFF",
                  border: `1.5px solid ${COLORS.brandBorder}`,
                  boxShadow: "0 16px 40px rgba(16,32,51,0.08)",
                  transform: `translateX(${(1 - unfold3) * 100}px) scale(${0.94 + 0.06 * unfold3})`,
                  opacity: unfold3,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 12px",
                      borderRadius: 999,
                      backgroundColor: COLORS.brandSoft,
                      color: COLORS.brand,
                      fontSize: 14,
                      fontWeight: 800,
                    }}
                  >
                    <MessageSquare size={15} />
                    高亮对应子对话 ② · 含错题反思
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: COLORS.muted }}>
                    11/02 · 点击秒回
                  </span>
                </div>
                <div style={{ fontSize: 21, fontWeight: 900, color: COLORS.ink, marginBottom: 8 }}>
                  用 2024 期末真题演练一次 Next-Key Lock 区间
                </div>
                <div style={{ fontSize: 17, color: COLORS.ink2, lineHeight: 1.6 }}>
                  AI：区间为左开右闭 <code style={{ fontFamily: FONT_MONO, color: COLORS.codeRose }}>(10, 20]</code>，因此插入 id=15 直接阻塞…
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================
            PHASE 2 MAIN AREA: DUAL-PANE PARENT / CHILD CONVERSATION TREE
           ===================================================== */}
        {dualPane > 0.01 && (
          <div
            style={{
              position: "absolute",
              left: 334,
              top: 96,
              right: 40,
              height: 850,
              display: "grid",
              gridTemplateColumns: "1fr 1.08fr",
              gap: 24,
              opacity: dualPane,
              transform: `translateX(${(1 - dualPane) * 80}px)`,
            }}
          >
            {/* Middle Column: Parent Conversation */}
            <div
              style={{
                borderRadius: 24,
                backgroundColor: "#FFFFFF",
                border: `1.5px solid ${COLORS.line}`,
                boxShadow: "0 16px 42px rgba(16,32,51,0.06)",
                padding: "24px 28px",
                display: "flex",
                flexDirection: "column",
                gap: 18,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 14, borderBottom: `1px solid ${COLORS.line}` }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: COLORS.brand }}>
                  左栏 · 父对话上下文
                </span>
                <span style={{ fontSize: 14, fontWeight: 700, color: COLORS.muted }}>
                  Ch4 事务并发主线
                </span>
              </div>

              <div
                style={{
                  alignSelf: "flex-end",
                  padding: "14px 18px",
                  borderRadius: 16,
                  backgroundColor: COLORS.brandSoft,
                  color: COLORS.ink,
                  fontSize: 17,
                  fontWeight: 700,
                }}
              >
                总结一下 RR 隔离级别下怎么防幻读？
              </div>

              <div
                style={{
                  padding: "18px 20px",
                  borderRadius: 16,
                  backgroundColor: COLORS.surface,
                  fontSize: 17,
                  lineHeight: 1.7,
                  color: COLORS.ink2,
                }}
              >
                InnoDB 在 RR 下用两套机制配合：
                <br />
                1. 普通查询用 MVCC 快照读；
                <br />
                2. 加锁查询用{" "}
                <span
                  style={{
                    backgroundColor: COLORS.mark,
                    padding: "2px 6px",
                    borderRadius: 4,
                    fontWeight: 800,
                    color: COLORS.markInk,
                    boxShadow:
                      frame >= 452
                        ? `0 0 0 ${6 * Math.sin(jumpBackPulse * Math.PI)}px rgba(255,219,102,0.55)`
                        : "none",
                  }}
                >
                  Next-Key Lock（记录锁 + 间隙锁）
                </span>{" "}
                封住范围空隙。
              </div>

              <div
                style={{
                  padding: "14px 18px",
                  borderRadius: 14,
                  backgroundColor: COLORS.sproutSoft,
                  border: `1.5px solid ${COLORS.sproutBorder}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: 15,
                  fontWeight: 800,
                  color: COLORS.sprout,
                }}
              >
                <span>↳ 已从此高亮切出子分支：为什么需要间隙锁？</span>
                <span>→ 右栏</span>
              </div>
            </div>

            {/* Right Column: Active Child Branch Conversation */}
            <div
              style={{
                borderRadius: 24,
                backgroundColor: "#FFFFFF",
                border: `2px solid ${COLORS.sprout}`,
                boxShadow: "0 22px 54px rgba(60,176,132,0.14)",
                padding: "24px 28px",
                display: "flex",
                flexDirection: "column",
                gap: 18,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 14, borderBottom: `1px solid ${COLORS.line}` }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 900, color: COLORS.sprout }}>
                  <Sparkles size={17} />
                  右栏 · 当前子分支追问
                </span>
                {/* Clickable Jump-Back Yellow Pill */}
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "7px 14px",
                    borderRadius: 999,
                    backgroundColor: COLORS.mark,
                    color: COLORS.markInk,
                    fontSize: 14,
                    fontWeight: 900,
                    boxShadow: frame >= 450 ? "0 0 0 5px rgba(255,219,102,0.45)" : "none",
                  }}
                >
                  <Quote size={14} />
                  回跳原件高亮 · P.28 ↗
                </span>
              </div>

              <div
                style={{
                  alignSelf: "flex-end",
                  padding: "14px 18px",
                  borderRadius: 16,
                  backgroundColor: COLORS.ink,
                  color: "#FFFFFF",
                  fontSize: 18,
                  fontWeight: 700,
                }}
              >
                为什么幻读必须靠间隙锁，只用行锁不够吗？
              </div>

              <div
                style={{
                  padding: "20px 22px",
                  borderRadius: 16,
                  backgroundColor: COLORS.surface,
                  fontSize: 18,
                  lineHeight: 1.75,
                  color: COLORS.ink,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div>
                  <strong style={{ color: COLORS.keyBlue }}>核心原因：</strong>
                  行锁只能挂在<strong>已存在</strong>的索引记录上。新插入的“幽灵行”还不存在，行锁根本无处可挂！
                </div>
                <div
                  style={{
                    padding: "12px 16px",
                    borderRadius: 12,
                    backgroundColor: "#FFFFFF",
                    border: `1px solid ${COLORS.lineStrong}`,
                    fontFamily: FONT_MONO,
                    fontSize: 16,
                    color: COLORS.codeRose,
                  }}
                >
                  已有记录: [10] ─── 间隙 (10, 20) ─── [20]
                  <br />
                  Next-Key Lock 锁死 (10, 20] → INSERT id=15 阻塞 ✓
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <AnimatedCursor
        x={cx}
        y={cy}
        clicking={clicking}
        opacity={fadeInOut(frame, 82, 520, 8, 12)}
      />

      {/* Clean bottom punchline only in Phase 2 (zero clutter during Phase 1 unfold!) */}
      {frame >= 365 && (
        <PunchCaption
          frame={frame}
          delay={368}
          text="点一下高亮，"
          accent="秒回当时怎么懂的。"
          position="bottom-center"
        />
      )}
    </DotCanvas>
  );
};
