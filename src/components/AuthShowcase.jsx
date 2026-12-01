import React, { useState } from "react";

const slidesZh = [
  {
    before: "以前复习总要在讲义、课件和零散笔记之间反复切换。现在在 AILearner 里，",
    highlight: "选定任意段落就能发起分支追问",
    after: "，所有高亮、批注和对话都紧贴原文页码，像一位记住我所有学习脉络的私人助教。",
    author: "双栏精读与分支追问",
    role: "PDF / 课件原版阅读 · 原位高亮与批注",
  },
  {
    before: "面对几十页课程资料与真题卷，",
    highlight: "文档检索与自动习题提取",
    after: "能帮我迅速定位关键知识点、整理错题与学习记忆，让每一次练习都回溯到教材原页。",
    author: "课程记忆与针对性练习",
    role: "关键词与混合检索 · 个性化习题批改",
  },
  {
    before: "所有课程资料、知识点与对话历史按课程清晰沉淀，",
    highlight: "支持自有 AI 模型接入与本地数据导出",
    after: "，安静专注地陪你把每一门硬核课程真正学透。",
    author: "可控的个人学习空间",
    role: "多模型接入 · 完整历史与归档恢复",
  },
];

const slidesEn = [
  {
    before: "Instead of juggling slides, PDFs, and scattered notes across tabs, ",
    highlight: "branch follow-up conversations right from any passage",
    after: " — every yellow highlight, lavender note, and reply stays anchored to the original page.",
    author: "Two-Panel Reader & Branching Tutor",
    role: "Paged PDF & Slide Reader · Inline Notes & Citations",
  },
  {
    before: "Turn long course handouts and problem sets into mastery. ",
    highlight: "Course retrieval and exercise extraction",
    after: " connect every practice question and graded takeaway back to its exact source page.",
    author: "Course Memory & Grounded Practice",
    role: "Keyword & Hybrid RAG · Guided Review",
  },
  {
    before: "Organize every course, concept, and discussion tree in one calm workspace with ",
    highlight: "your own AI models and full data portability",
    after: " built for deep, focused study.",
    author: "Your Quiet Study Workspace",
    role: "Flexible Model Providers · Full Archive & Export",
  },
];

export function AuthShowcase({ zh }) {
  const slides = zh ? slidesZh : slidesEn;
  const [index, setIndex] = useState(0);
  const current = slides[index % slides.length];

  return (
    <aside className="account-showcase" aria-hidden="true">
      <div className="account-showcase-stack">
        <div className="account-showcase-card">
          <p className="account-showcase-quote">
            {current.before}
            <span className="account-showcase-highlight">{current.highlight}</span>
            {current.after}
          </p>
          <div className="account-showcase-meta">
            <div>
              <strong>{current.author}</strong>
              <span>{current.role}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="account-showcase-pills">
        {slides.map((slide, i) => (
          <button
            key={slide.author}
            type="button"
            tabIndex={-1}
            className={"account-showcase-pill" + (i === index ? " active" : "")}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </aside>
  );
}
