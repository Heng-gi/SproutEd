import React, {useEffect, useId, useRef, useState} from "react";
import {Bell, Check, ChevronRight, CircleAlert, LoaderCircle, X} from "lucide-react";
import {useLanguage} from "./language";

export function BackgroundTasks({tasks, notice, dismissNotice, openTask, dismissTask}) {
  const {t} = useLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef(null), trigger = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const unread = tasks.filter(task => task.unread).length;
  const running = tasks.some(task => task.state === "running");
  function choose(task) {
    setOpen(false);
    openTask(task);
  }

  return <div className="background-tasks" ref={root} onKeyDown={event => {
    if (event.key === "Escape" && open) {event.stopPropagation(); setOpen(false); trigger.current?.focus();}
  }}>
    <div className="task-announcement" role="status" aria-atomic="true">
      {notice && !open && <div className="task-notice">
        <button type="button" onClick={() => choose(notice)}>
          <strong>{t(notice.message)}</strong><span>{notice.name}</span>
        </button>
        <button type="button" className="icon-btn" aria-label={t("Dismiss notification")} onClick={dismissNotice}><X size={15}/></button>
      </div>}
    </div>
    {open && <section className="task-panel" id={id} aria-label={t("Background tasks")}>
      <header><h2>{t("Background tasks")}</h2>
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
          {task.state !== "running" && ["document","scan"].includes(task.kind) &&
            <button type="button" className="icon-btn" aria-label={t("Clear task for {name}", {name:task.name})} onClick={() => dismissTask(task)}><X size={14}/></button>}
        </li>;
      })}</ul>
    </section>}
    {tasks.length > 0 && <button type="button" ref={trigger} className="task-trigger" aria-expanded={open}
      aria-controls={open ? id : undefined} aria-label={t(unread ? "Background tasks, {count} new" : "Background tasks", {count:unread})}
      title={t("Background tasks")} onClick={() => {setOpen(value => !value); dismissNotice();}}>
      {running && !unread ? <LoaderCircle size={19} aria-hidden="true" className="task-spinner"/> : <Bell size={19} aria-hidden="true"/>}
      {unread > 0 && <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
    </button>}
  </div>;
}
