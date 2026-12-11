import React from "react";
import { useCurrentFrame } from "remotion";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  FileText,
  Flame,
  Paperclip,
  Sparkles,
  Upload,
} from "lucide-react";
import { COLORS, FONT_MONO } from "../brand";
import { clampRange, fadeInOut, sp } from "../motion";
import {
  AnimatedCursor,
  DotCanvas,
  PunchCaption,
  TopProgressPill,
} from "../components/Chrome";

const UPLOAD_FILES = [
  { name: "教学大纲.pdf", tag: "大纲", color: COLORS.brand },
  { name: "Ch4_事务与并发控制.pptx", tag: "课件", color: COLORS.sprout },
  { name: "Ch6_B+树与索引.pptx", tag: "课件", color: COLORS.sprout },
  { name: "2024期末真题卷.pdf", tag: "真题", color: "#D97706" },
  { name: "SQL实验与作业集.docx", tag: "习题", color: "#7C3AED" },
];

export const Scene1PlanNotes: React.FC = () => {
  const frame = useCurrentFrame();

  // Phase A (0..130): Upload + Regular/Sprint Mode Toggle + 3-Day Plan
  // Phase B (130..355): Hero Close-Up of Real Colorful Study Note!
  // Phase C (355..480): Note slides left, Grounded Exercise Panel slides in right!
  const phaseB = clampRange(frame, 122, 150, 0, 1);
  const phaseC = clampRange(frame, 348, 378, 0, 1);

  // Mode toggle at frame 58
  const isSprint = frame >= 58;
  const toggleP = sp(frame, 58, "snappy");

  // Typing goal text (64..102)
  const goalFull = "3 天冲刺，重点复习 SQL、范式和事务并发控制";
  const typedCount = Math.floor(clampRange(frame, 64, 102, 0, goalFull.length));

  // Cursor in Phase A (clicks 考前冲刺 at f=58)
  const cursorAX = clampRange(frame, 26, 56, 580, 1075);
  const cursorAY = clampRange(frame, 26, 56, 480, 292);
  const cursorAOp = fadeInOut(frame, 22, 118, 10, 14);

  // Yellow highlight sweep inside Note (f=168..208)
  const yellowSweep = clampRange(frame, 168, 208, 0, 100);
  // Red warn pulse at f=225
  const warnPulse = sp(frame, 225, "slam");
  // Subtle camera pan down the colorful note during hero close-up
  const noteScrollY = clampRange(frame, 155, 338, 0, -56);

  // Cursor in Phase C (clicks Option B at f=415)
  const cursorCX = clampRange(frame, 384, 412, 1620, 1450);
  const cursorCY = clampRange(frame, 384, 412, 760, 568);
  const answered = frame >= 415;
  const answerP = sp(frame, 415, "snappy");

  // 3-beat punch pills during Note & Exercise reveal
  const beat1 = sp(frame, 150, "slam");
  const beat2 = sp(frame, 225, "slam");
  const beat3 = sp(frame, 355, "slam");

  return (
    <DotCanvas>
      <TopProgressPill activeStep={0} label="双模式 · 冲刺笔记与出题" />

      {/* =====================================================
          PHASE A: Course Builder & Regular vs Exam Sprint Mode
         ===================================================== */}
      {phaseB < 0.99 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 40,
            opacity: 1 - phaseB,
            transform: `scale(${1 + phaseB * 0.14}) translateY(${-phaseB * 40}px)`,
            perspective: 1400,
          }}
        >
          <div
            style={{
              width: 1460,
              borderRadius: 28,
              backgroundColor: COLORS.card,
              border: `1.5px solid ${COLORS.line}`,
              boxShadow: "0 28px 70px rgba(16,32,51,0.10)",
              padding: "38px 46px",
              transform: `rotateX(${(1 - sp(frame, 0, "cinematic")) * 6}deg)`,
            }}
          >
            {/* Header + Regular / Exam Sprint Segmented Pill */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 28,
              }}
            >
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.sprout, marginBottom: 6 }}>
                  打造课程 · 数据库系统
                </div>
                <div style={{ fontSize: 34, fontWeight: 900, color: COLORS.ink, letterSpacing: "-0.02em" }}>
                  {isSprint ? "按考试范围制定冲刺计划" : "把学习资料整理成一门课"}
                </div>
              </div>

              {/* Mode Switch Pill */}
              <div
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  padding: 6,
                  borderRadius: 999,
                  backgroundColor: COLORS.surface2,
                  border: `1px solid ${COLORS.lineStrong}`,
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: 6,
                    left: 6 + toggleP * 168,
                    width: 164,
                    height: 46,
                    borderRadius: 999,
                    backgroundColor: COLORS.ink,
                    boxShadow: "0 6px 16px rgba(16,32,51,0.22)",
                  }}
                />
                <div
                  style={{
                    position: "relative",
                    zIndex: 2,
                    width: 164,
                    height: 46,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    fontSize: 18,
                    fontWeight: 700,
                    color: isSprint ? COLORS.muted : "#FFFFFF",
                  }}
                >
                  <BookOpen size={18} />
                  正常上课
                </div>
                <div
                  style={{
                    position: "relative",
                    zIndex: 2,
                    width: 168,
                    height: 46,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    fontSize: 18,
                    fontWeight: 700,
                    color: isSprint ? "#FFFFFF" : COLORS.muted,
                  }}
                >
                  <Flame size={18} color={isSprint ? COLORS.mark : COLORS.muted} />
                  考前冲刺
                </div>
              </div>
            </div>

            {/* Uploaded Files Strip */}
            <div
              style={{
                padding: "20px 24px",
                borderRadius: 18,
                backgroundColor: COLORS.surface,
                border: `1.5px dashed ${COLORS.brandBorder}`,
                marginBottom: 24,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 15,
                  fontWeight: 700,
                  color: COLORS.brand,
                  marginBottom: 14,
                }}
              >
                <Upload size={17} />
                已导入 14 份课程资料（课件 · 大纲 · 往年真题 · 作业）
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                {UPLOAD_FILES.map((file, idx) => {
                  const fp = sp(frame, 6 + idx * 6, "snappy");
                  return (
                    <div
                      key={file.name}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "10px 16px",
                        borderRadius: 12,
                        backgroundColor: "#FFFFFF",
                        border: `1px solid ${COLORS.line}`,
                        boxShadow: "0 4px 12px rgba(16,32,51,0.05)",
                        transform: `translateY(${(1 - fp) * -22}px) scale(${0.9 + 0.1 * fp})`,
                        opacity: fp,
                      }}
                    >
                      <FileText size={17} color={file.color} />
                      <span style={{ fontSize: 16, fontWeight: 700, color: COLORS.ink }}>
                        {file.name}
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: 6,
                          backgroundColor: COLORS.surface2,
                          color: file.color,
                        }}
                      >
                        {file.tag}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Goal Input + Instant 3-Day Plan Cards */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "16px 22px",
                borderRadius: 16,
                backgroundColor: "#FFFFFF",
                border: `2px solid ${isSprint ? COLORS.sprout : COLORS.lineStrong}`,
                marginBottom: 22,
              }}
            >
              <Sparkles size={22} color={COLORS.sprout} />
              <span style={{ fontSize: 20, fontWeight: 700, color: COLORS.ink, flex: 1 }}>
                {goalFull.slice(0, typedCount)}
                {frame >= 64 && frame < 110 && (
                  <span style={{ color: COLORS.sprout }}>|</span>
                )}
              </span>
              <span
                style={{
                  padding: "9px 20px",
                  borderRadius: 10,
                  backgroundColor: COLORS.ink,
                  color: "#FFFFFF",
                  fontSize: 16,
                  fontWeight: 800,
                }}
              >
                确认并生成计划 →
              </span>
            </div>

            {/* 3-Day Sprint Plan Preview */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 18 }}>
              {[
                { day: "Day 1", title: "事务隔离级别 · MVCC · 临键锁", meta: "自动生成彩色笔记 + 6 道真题", active: true },
                { day: "Day 2", title: "B+ 树索引 · 查询优化 · 代价估算", meta: "自动生成彩色笔记 + 5 道改编题", active: false },
                { day: "Day 3", title: "函数依赖 · BCNF · SQL 窗口函数", meta: "错题专练 + 一键生成 A4 速查表", active: false },
              ].map((d, idx) => {
                const dp = sp(frame, 82 + idx * 8, "snappy");
                return (
                  <div
                    key={d.day}
                    style={{
                      padding: "18px 20px",
                      borderRadius: 16,
                      backgroundColor: d.active ? COLORS.sproutSoft : COLORS.surface,
                      border: `1.5px solid ${d.active ? COLORS.sprout : COLORS.line}`,
                      transform: `translateY(${(1 - dp) * 20}px)`,
                      opacity: dp,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <Calendar size={16} color={d.active ? COLORS.sprout : COLORS.brand} />
                      <span
                        style={{
                          fontSize: 15,
                          fontWeight: 900,
                          fontFamily: FONT_MONO,
                          color: d.active ? COLORS.sprout : COLORS.brand,
                        }}
                      >
                        {d.day}
                      </span>
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: COLORS.ink, marginBottom: 6 }}>
                      {d.title}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: COLORS.muted }}>
                      {d.meta}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <AnimatedCursor
            x={cursorAX}
            y={cursorAY}
            clicking={frame >= 56 && frame <= 64}
            opacity={cursorAOp}
          />

          <PunchCaption
            frame={frame}
            delay={10}
            text="一学期课件，"
            accent="全丢进来。"
            position="top-right"
            opacity={1 - phaseB}
          />
        </div>
      )}

      {/* =====================================================
          PHASE B & C: REAL COLORFUL SPRINT NOTE CLOSE-UP + EXERCISES
         ===================================================== */}
      {phaseB > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: phaseB,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 52,
          }}
        >
          {/* 3-Beat Punch Pills pinned cleanly at top-right */}
          <div
            style={{
              position: "absolute",
              top: 26,
              right: 44,
              zIndex: 80,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            {[
              { p: beat1, text: "笔记写好了。", bg: COLORS.ink, fg: "#FFFFFF", dot: COLORS.sprout },
              { p: beat2, text: "坑标红了。", bg: "#DC2626", fg: "#FFFFFF", dot: COLORS.mark },
              { p: beat3, text: "题，直接刷。", bg: COLORS.brand, fg: "#FFFFFF", dot: "#FFFFFF" },
            ].map((b, i) => (
              <div
                key={i}
                style={{
                  padding: "11px 22px",
                  borderRadius: 14,
                  backgroundColor: b.bg,
                  color: b.fg,
                  fontSize: 24,
                  fontWeight: 900,
                  letterSpacing: "-0.02em",
                  boxShadow: "0 12px 28px rgba(16,32,51,0.18)",
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  transform: `translateY(${(1 - b.p) * -20}px) scale(${0.86 + 0.14 * b.p})`,
                  opacity: b.p,
                }}
              >
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 999,
                    backgroundColor: b.dot,
                  }}
                />
                {b.text}
              </div>
            ))}
          </div>

          {/* Left/Center Hero Card: Authentic Rich-Styled Sprint Note */}
          <div
            style={{
              position: "absolute",
              left: 340 - phaseC * 285,
              top: 102,
              width: 1220 - phaseC * 190,
              height: 910,
              borderRadius: 26,
              backgroundColor: "#FFFFFF",
              border: `1.5px solid ${COLORS.lineStrong}`,
              boxShadow: "0 26px 70px rgba(16,32,51,0.12)",
              overflow: "hidden",
              transform: `scale(${0.95 + 0.05 * phaseB - phaseC * 0.03})`,
            }}
          >
            {/* Note Top Chrome */}
            <div
              style={{
                padding: "20px 32px",
                backgroundColor: COLORS.surface,
                borderBottom: `1px solid ${COLORS.line}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span
                  style={{
                    padding: "5px 12px",
                    borderRadius: 8,
                    backgroundColor: COLORS.sprout,
                    color: "#FFFFFF",
                    fontSize: 15,
                    fontWeight: 800,
                  }}
                >
                  Day 1 冲刺笔记
                </span>
                <span style={{ fontSize: 24, fontWeight: 900, color: COLORS.ink }}>
                  事务隔离级别、MVCC 与幻读防坑
                </span>
              </div>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 14px",
                  borderRadius: 999,
                  backgroundColor: COLORS.brandSoft,
                  color: COLORS.brand,
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                <Paperclip size={15} />
                已锚定 3 处课件原页
              </span>
            </div>

            {/* Rich Visual Study Sheet Body (exact semantic styling from sprintMaterials.js) */}
            <div
              style={{
                padding: "28px 36px",
                transform: `translateY(${noteScrollY}px)`,
                display: "flex",
                flexDirection: "column",
                gap: 20,
              }}
            >
              {/* Section 1 */}
              <div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 900,
                    color: COLORS.ink,
                    marginBottom: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 22,
                      borderRadius: 4,
                      backgroundColor: COLORS.brand,
                    }}
                  />
                  一、核心机制：快照读 vs 当前读
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 19, lineHeight: 1.65, color: COLORS.ink2 }}>
                  <div>
                    •{" "}
                    <strong style={{ color: COLORS.keyBlue, fontWeight: 800 }}>
                      MVCC 多版本并发控制：
                    </strong>
                    依赖隐藏列{" "}
                    <code style={codeChipStyle}>trx_id</code>、
                    <code style={codeChipStyle}>roll_pointer</code> 与{" "}
                    <code style={codeChipStyle}>Undo Log</code> 版本链，配合{" "}
                    <code style={codeChipStyle}>Read View</code> 实现无锁读。
                  </div>

                  {/* Bright Yellow Exam Takeaway Highlight */}
                  <div style={{ paddingLeft: 16 }}>
                    <span
                      style={{
                        backgroundImage: `linear-gradient(90deg, ${COLORS.markSheet} ${yellowSweep}%, transparent ${yellowSweep}%)`,
                        padding: "4px 8px",
                        borderRadius: 6,
                        fontWeight: 800,
                        color: COLORS.markInk,
                      }}
                    >
                      必考结论：快照读靠 Read View 解决不可重复读；当前读靠临键锁（Next-Key Lock）彻底堵死幻读。
                    </span>
                  </div>

                  {/* Red Exam Trap Warning */}
                  <div
                    style={{
                      padding: "14px 18px",
                      borderRadius: 12,
                      backgroundColor: COLORS.warnSoft,
                      border: `1.5px solid ${COLORS.warnBorder}`,
                      borderLeft: `5px solid ${COLORS.warnRed}`,
                      transform: `scale(${1 + Math.sin(warnPulse * Math.PI) * 0.025})`,
                    }}
                  >
                    <strong style={{ color: COLORS.warnRed, fontWeight: 900 }}>
                      易错：
                    </strong>
                    <span style={{ color: "#7F1D1D", fontWeight: 700 }}>
                      MySQL 默认 <code style={codeChipStyle}>RR</code> 级别下，普通{" "}
                      <code style={codeChipStyle}>SELECT</code> 不加锁！只有{" "}
                      <code style={codeChipStyle}>SELECT ... FOR UPDATE</code>{" "}
                      当前读才会触发间隙锁（Gap Lock）。
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Clean Comparison Table */}
              <div>
                <div
                  style={{
                    fontSize: 21,
                    fontWeight: 900,
                    color: COLORS.ink,
                    marginBottom: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 20,
                      borderRadius: 4,
                      backgroundColor: COLORS.sprout,
                    }}
                  />
                  二、四种隔离级别速查对照
                </div>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "separate",
                    borderSpacing: 0,
                    borderRadius: 12,
                    overflow: "hidden",
                    border: `1px solid ${COLORS.lineStrong}`,
                    fontSize: 17,
                  }}
                >
                  <thead>
                    <tr style={{ backgroundColor: COLORS.surface, color: COLORS.ink }}>
                      <th style={thStyle}>隔离级别</th>
                      <th style={thStyle}>脏读</th>
                      <th style={thStyle}>不可重复读</th>
                      <th style={thStyle}>幻读</th>
                      <th style={thStyle}>核心实现</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["读未提交 (RU)", "✗ 会发生", "✗ 会发生", "✗ 会发生", "不加读锁", false],
                      ["读已提交 (RC)", "✓ 避免", "✗ 会发生", "✗ 会发生", "每次 SELECT 生成 Read View", false],
                      ["可重复读 (RR · 默认)", "✓ 避免", "✓ 避免", "✓ 临键锁堵死", "事务首次 Read View + Next-Key", true],
                      ["串行化 (Serializable)", "✓ 避免", "✓ 避免", "✓ 避免", "读写均加表/行级锁", false],
                    ].map(([lv, d1, d2, d3, impl, hi], idx) => (
                      <tr
                        key={idx}
                        style={{
                          backgroundColor: hi ? COLORS.sproutSoft : "#FFFFFF",
                          fontWeight: hi ? 800 : 600,
                        }}
                      >
                        <td style={{ ...tdStyle, color: hi ? COLORS.ink : COLORS.ink2 }}>{lv}</td>
                        <td style={{ ...tdStyle, color: String(d1).startsWith("✓") ? COLORS.sprout : COLORS.warnRed }}>{d1}</td>
                        <td style={{ ...tdStyle, color: String(d2).startsWith("✓") ? COLORS.sprout : COLORS.warnRed }}>{d2}</td>
                        <td style={{ ...tdStyle, color: String(d3).startsWith("✓") ? COLORS.sprout : COLORS.warnRed }}>{d3}</td>
                        <td style={{ ...tdStyle, color: COLORS.brand, fontSize: 15 }}>{impl}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Verbatim Source Quote Bar */}
              <div
                style={{
                  padding: "14px 20px",
                  borderRadius: 12,
                  backgroundColor: COLORS.brandSoft,
                  border: `1px solid ${COLORS.brandBorder}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: 16,
                }}
              >
                <span style={{ color: COLORS.ink2, fontWeight: 600 }}>
                  <strong style={{ color: COLORS.brand }}>出处引用：</strong>
                  “InnoDB 在 RR 级别通过 Next-Key Lock 锁住记录与前序间隙，阻止范围幻读插入。”
                </span>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontWeight: 800,
                    color: COLORS.brand,
                    whiteSpace: "nowrap",
                    marginLeft: 16,
                  }}
                >
                  Ch4_事务与并发.pdf · P.28 ↗
                </span>
              </div>
            </div>
          </div>

          {/* Right Slide-in Panel (Phase C): Grounded Practice Exercise */}
          {phaseC > 0.01 && (
            <div
              style={{
                position: "absolute",
                right: 48,
                top: 102,
                width: 760,
                height: 910,
                borderRadius: 26,
                backgroundColor: "#FFFFFF",
                border: `2px solid ${COLORS.brandBorder}`,
                boxShadow: "0 26px 70px rgba(16,32,51,0.14)",
                padding: "28px 32px",
                display: "flex",
                flexDirection: "column",
                gap: 20,
                transform: `translateX(${(1 - phaseC) * 420}px)`,
                opacity: phaseC,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    style={{
                      padding: "5px 12px",
                      borderRadius: 8,
                      backgroundColor: COLORS.sproutSoft,
                      color: COLORS.sprout,
                      fontSize: 15,
                      fontWeight: 800,
                    }}
                  >
                    原题 · 配套自测 1/6
                  </span>
                  <span
                    style={{
                      padding: "5px 12px",
                      borderRadius: 8,
                      backgroundColor: COLORS.brandSoft,
                      color: COLORS.brand,
                      fontSize: 14,
                      fontWeight: 700,
                    }}
                  >
                    出处：2024 期末卷 T4
                  </span>
                </div>
                <span style={{ fontSize: 14, fontWeight: 700, color: COLORS.muted }}>
                  锚定当天笔记
                </span>
              </div>

              <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.55, color: COLORS.ink }}>
                在 InnoDB 默认可重复读（RR）下，事务 A 执行：
                <div
                  style={{
                    marginTop: 12,
                    padding: "14px 18px",
                    borderRadius: 12,
                    backgroundColor: COLORS.surface,
                    fontFamily: FONT_MONO,
                    fontSize: 17,
                    color: COLORS.codeRose,
                    border: `1px solid ${COLORS.line}`,
                  }}
                >
                  SELECT * FROM Orders WHERE id &gt; 10 FOR UPDATE;
                </div>
                <div style={{ marginTop: 12 }}>
                  此时事务 B 尝试插入 <code style={codeChipStyle}>id = 15</code> 的新订单，会发生什么？
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 6 }}>
                {[
                  { k: "A", t: "立即插入成功，因为 id=15 尚不存在，行锁无法锁定" },
                  { k: "B", t: "阻塞等待，Next-Key Lock 锁住了 (10, +∞) 间隙防止幻读", correct: true },
                  { k: "C", t: "直接抛出死锁异常并回滚事务 A" },
                ].map((opt) => {
                  const chosen = answered && opt.correct;
                  return (
                    <div
                      key={opt.k}
                      style={{
                        padding: "18px 20px",
                        borderRadius: 16,
                        backgroundColor: chosen ? COLORS.sproutSoft : COLORS.surface,
                        border: `2px solid ${chosen ? COLORS.sprout : COLORS.line}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        fontSize: 18,
                        fontWeight: chosen ? 800 : 600,
                        color: COLORS.ink,
                      }}
                    >
                      <span
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          backgroundColor: chosen ? COLORS.sprout : "#FFFFFF",
                          color: chosen ? "#FFFFFF" : COLORS.brand,
                          border: `1px solid ${chosen ? COLORS.sprout : COLORS.lineStrong}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 900,
                          fontFamily: FONT_MONO,
                          flexShrink: 0,
                        }}
                      >
                        {opt.k}
                      </span>
                      <span style={{ flex: 1 }}>{opt.t}</span>
                      {chosen && <CheckCircle2 size={24} color={COLORS.sprout} />}
                    </div>
                  );
                })}
              </div>

              {/* Instant Grounded Explanation */}
              {answered && (
                <div
                  style={{
                    marginTop: "auto",
                    padding: "18px 22px",
                    borderRadius: 16,
                    backgroundColor: COLORS.sproutSoft,
                    border: `1.5px solid ${COLORS.sproutBorder}`,
                    transform: `translateY(${(1 - answerP) * 18}px)`,
                    opacity: answerP,
                  }}
                >
                  <div style={{ fontSize: 17, fontWeight: 900, color: COLORS.sprout, marginBottom: 6 }}>
                    ✓ 回答正确 · 对应 Day 1 笔记「易错点」
                  </div>
                  <div style={{ fontSize: 16, color: COLORS.ink2, lineHeight: 1.55, fontWeight: 600 }}>
                    带 <code style={codeChipStyle}>FOR UPDATE</code> 的范围查询属于当前读，InnoDB 加临键锁封锁区间间隙，彻底阻止幻读插入。
                  </div>
                </div>
              )}
            </div>
          )}

          <AnimatedCursor
            x={cursorCX}
            y={cursorCY}
            clicking={frame >= 413 && frame <= 421}
            opacity={fadeInOut(frame, 380, 472, 10, 12)}
          />
        </div>
      )}
    </DotCanvas>
  );
};

const codeChipStyle: React.CSSProperties = {
  fontFamily: FONT_MONO,
  fontSize: "0.9em",
  fontWeight: 700,
  color: COLORS.codeRose,
  backgroundColor: COLORS.codeBg,
  padding: "2px 8px",
  borderRadius: 6,
};

const thStyle: React.CSSProperties = {
  textAlign: "left",
  padding: "11px 14px",
  borderBottom: `1.5px solid ${COLORS.lineStrong}`,
  fontWeight: 800,
};

const tdStyle: React.CSSProperties = {
  padding: "11px 14px",
  borderBottom: `1px solid ${COLORS.line}`,
};
