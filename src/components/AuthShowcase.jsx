import React, { useCallback, useEffect, useRef, useState } from "react";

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
  const track = useRef(null);
  const drag = useRef(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const move = useCallback(next => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    el.scrollTo({left: el.children[next].offsetLeft, behavior: reduced ? "instant" : "smooth"});
  }, [reduced]);
  useEffect(() => {
    if (paused || focused || hovered || reduced) return;
    const timer = setInterval(() => {
      if (!document.hidden && !drag.current) move((index + 1) % slides.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [index, paused, focused, hovered, reduced, move, slides.length]);

  return (
    <aside className="account-showcase" aria-label={zh ? "功能介绍" : "Feature tour"}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={e => setFocused(e.currentTarget.contains(e.relatedTarget))}>
      <div className="account-showcase-stack">
        <div className="account-showcase-track" ref={track}
          onScroll={e => {
            const el = e.currentTarget;
            if (el.clientWidth) setIndex(Math.min(slides.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
          }}
          onPointerDown={e => {
            if (e.pointerType !== "mouse" || e.button !== 0) return;
            drag.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={e => {
            if (drag.current == null) return;
            const distance = e.clientX - drag.current;
            drag.current = null;
            if (Math.abs(distance) > 30) move(Math.max(0, Math.min(slides.length - 1, index - Math.sign(distance))));
          }}
          onLostPointerCapture={() => { drag.current = null; }}>
          {slides.map((slide, i) => <article className="account-showcase-card" key={i} aria-hidden={index !== i}>
            <p className="account-showcase-quote">{slide.before}<span className="account-showcase-highlight">{slide.highlight}</span>{slide.after}</p>
            <div className="account-showcase-meta"><div><strong>{slide.author}</strong><span>{slide.role}</span></div></div>
          </article>)}
        </div>
      </div>
      <div className="account-showcase-pills">
        {slides.map((slide, i) => <button key={i} type="button"
          aria-label={slide.author} title={slide.author} aria-current={i === index || undefined}
          className={"account-showcase-pill" + (i === index ? " active" : "")} onClick={() => move(i)} />)}
        {!reduced && <button className="tour-playback" type="button" aria-pressed={paused}
          aria-label={zh ? "暂停自动轮播" : "Pause automatic rotation"} onClick={() => setPaused(!paused)}>
          {paused ? "▶" : "Ⅱ"}
        </button>}
      </div>
    </aside>
  );
}
