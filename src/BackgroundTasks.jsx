import React, {useEffect, useId, useRef, useState} from "react";
import {Bell, Check, ChevronRight, CircleAlert, GripVertical, LoaderCircle, X} from "lucide-react";
import {useLanguage} from "./language";

const STORAGE_KEY = "ailearner-bg-tasks-offset";

function clampOffset(offset) {
  if (typeof window === "undefined") return {right: 10, bottom: 10};
  const maxRight = Math.max(10, window.innerWidth - 56);
  const maxBottom = Math.max(10, window.innerHeight - 56);
  return {
    right: Math.min(maxRight, Math.max(8, Math.round(offset.right))),
    bottom: Math.min(maxBottom, Math.max(8, Math.round(offset.bottom))),
  };
}

function loadOffset() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && Number.isFinite(raw.right) && Number.isFinite(raw.bottom)) return clampOffset(raw);
  } catch {}
  return {right: 10, bottom: 10};
}

export function BackgroundTasks({tasks, notice, dismissNotice, openTask, dismissTask}) {
  const {t} = useLanguage();
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(loadOffset);
  const [dragging, setDragging] = useState(false);
  const root = useRef(null), trigger = useRef(null);
  const dragState = useRef(null);
  const suppressClick = useRef(false);
  const id = useId();

  useEffect(() => {
    const onResize = () => setOffset(prev => clampOffset(prev));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function startDrag(event) {
    if (event.button !== 0) return;
    dragState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originRight: offset.right,
      originBottom: offset.bottom,
      moved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function moveDrag(event) {
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) > 5) {
      state.moved = true;
      setDragging(true);
    }
    if (state.moved) {
      const next = clampOffset({
        right: state.originRight - dx,
        bottom: state.originBottom - dy,
      });
      setOffset(next);
    }
  }

  function endDrag(event) {
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragState.current = null;
    if (state.moved) {
      suppressClick.current = true;
      setDragging(false);
      setOffset(current => {
        const clamped = clampOffset(current);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(clamped)); } catch {}
        return clamped;
      });
      setTimeout(() => { suppressClick.current = false; }, 0);
    }
  }

  const unread = tasks.filter(task => task.unread).length;
  const running = tasks.some(task => task.state === "running");
  function choose(task) {
    setOpen(false);
    openTask(task);
  }

  return <div
    className={"background-tasks" + (dragging ? " is-dragging" : "")}
    ref={root}
    style={{right: offset.right + "px", bottom: offset.bottom + "px"}}
    onKeyDown={event => {
      if (event.key === "Escape" && open) {event.stopPropagation(); setOpen(false); trigger.current?.focus();}
    }}
  >
    <div className="task-announcement" role="status" aria-atomic="true">
      {notice && !open && <div className="task-notice">
        <span
          className="task-drag-handle"
          title={t("Drag to reposition")}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <GripVertical size={14} aria-hidden="true"/>
        </span>
        <button type="button" onClick={() => { if (!suppressClick.current) choose(notice); }}>
          <strong>{t(notice.message, notice.params)}</strong><span>{notice.name}</span>
        </button>
        <button type="button" className="icon-btn" aria-label={t("Dismiss notification")} onClick={dismissNotice}><X size={15}/></button>
      </div>}
    </div>
    {open && <section className="task-panel" id={id} aria-label={t("Background tasks")}>
      <header
        className="task-panel-head"
        onPointerDown={event => { if (!event.target.closest("button")) startDrag(event); }}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <h2>{t("Background tasks")}</h2>
        <button type="button" className="icon-btn" aria-label={t("Close")} onClick={() => {setOpen(false); trigger.current?.focus();}}><X size={16}/></button>
      </header>
      <ul>{tasks.map(task => {
        const Icon = task.state === "running" ? LoaderCircle : task.state === "error" ? CircleAlert : task.state === "ready" ? Check : ChevronRight;
        return <li key={task.id}>
          <button type="button" className="task-row" onClick={() => choose(task)}>
            <Icon size={16} className={task.state === "running" ? "task-spinner" : undefined} aria-hidden="true"/>
            <span><strong>{task.name}</strong><small>{t(task.message, task.params)}</small></span>
            {task.unread && <i aria-hidden="true"/>}
          </button>
          {task.state !== "running" && ["document","scan","cheatsheet","sprint"].includes(task.kind) &&
            <button type="button" className="icon-btn" aria-label={t("Clear task for {name}", {name:task.name})} onClick={() => dismissTask(task)}><X size={14}/></button>}
        </li>;
      })}</ul>
    </section>}
    {tasks.length > 0 && <button
      type="button"
      ref={trigger}
      className="task-trigger"
      aria-expanded={open}
      aria-controls={open ? id : undefined}
      aria-label={t(unread ? "Background tasks, {count} new" : "Background tasks", {count:unread})}
      title={t("Background tasks (drag to move)")}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={() => {
        if (suppressClick.current) return;
        setOpen(value => !value);
        dismissNotice();
      }}
    >
      {running && !unread ? <LoaderCircle size={17} aria-hidden="true" className="task-spinner"/> : <Bell size={17} aria-hidden="true"/>}
      {unread > 0 && <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
    </button>}
  </div>;
}
