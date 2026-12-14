import React, {useId, useRef, useState} from "react";
import {BookOpen, Check, ChevronRight, Ellipsis, FileText, GitBranch, MessageCircle, Search} from "lucide-react";
import {useLanguage} from "./language";

const recentLimit = 3;

function RecentRow({row, current, course, onOpen}) {
  const {display, t} = useLanguage();
  const {isChat, item} = row;
  const title = (isChat ? display(item, "title") : item.name) || t("Untitled");
  const Icon = isChat ? MessageCircle : FileText;
  return <button className="recent-row" title={title} aria-current={current ? "page" : undefined}
    onClick={() => onOpen(row)}>
    <Icon size={16} strokeWidth={1.7} aria-hidden="true"/>
    <span>{title}</span>
    {course && <small>{course}</small>}
  </button>;
}

export function RecentItems({rows, folded, onToggle, onViewAll, onOpen, currentDoc, currentChat}) {
  const {t} = useLanguage();
  return <section className="rail-recent" aria-label={t("Recently opened")}>
    <div className="rail-heading">
      <button aria-expanded={!folded} aria-controls="rail-recent-items" onClick={onToggle}>
        <ChevronRight size={14} aria-hidden="true"/><span>{t("Recents")}</span>
      </button>
      {rows.length > recentLimit && <button className="rail-all" aria-haspopup="dialog"
        onClick={onViewAll}>{t("View all")}</button>}
    </div>
    <div id="rail-recent-items" hidden={folded}>
      {rows.slice(0, recentLimit).map(row => <RecentRow key={row.isChat + "/" + row.item.id}
        row={row} current={row.item.id === (row.isChat ? currentChat : currentDoc)} onOpen={onOpen}/>)}
    </div>
  </section>;
}

export function RecentHistory({rows, courses, onOpen}) {
  const {t, display} = useLanguage();
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const names = new Map(courses.map(course => [course.id, display(course, "name")]));
  const matches = rows.filter(({item, isChat}) =>
    [isChat ? display(item, "title") : item.name, names.get(item.course)]
      .some(label => label?.toLowerCase().includes(term)));
  return <div className="recent-history">
    <label className="search-input">
      <Search size={18} aria-hidden="true"/>
      <input type="search" aria-label={t("Search recent items")} placeholder={t("Search recent items")}
        value={query} onChange={event => setQuery(event.target.value)}/>
    </label>
    <div className="recent-results">
      {matches.map(row => <RecentRow key={row.isChat + "/" + row.item.id}
        row={row} course={names.get(row.item.course)} onOpen={onOpen}/>)}
      {!matches.length && <p role="status">{t("No matching results.")}</p>}
    </div>
  </div>;
}

export function WorkspacePath({document: source, branch, onSource, onChoose}) {
  const {t, display} = useLanguage();
  const [open, setOpen] = useState(false);
  const disclosure = useRef(null);
  const menuId = useId();
  const origin = {label:source?.name || t("Course conversations"), icon:source ? FileText : BookOpen, choose:onSource};
  const steps = [origin, ...branch.map((node, index) => ({
    label:display(node, "title") || t("New conversation"),
    icon:index === 0 ? MessageCircle : GitBranch,
    choose:() => onChoose(node.id),
  }))];
  const current = steps.at(-1);
  const parent = branch.length > 1 ? steps.at(-2) : null;
  function step(item, className) {
    return <div className={className}>
      <button title={item.label} onClick={item.choose}>
        <item.icon size={16} strokeWidth={1.8} aria-hidden="true"/><span>{item.label}</span>
      </button>
      <ChevronRight size={15} aria-hidden="true"/>
    </div>;
  }
  return <nav className="workspace-path" aria-label={t("Conversation path")}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        disclosure.current.focus();
      }
    }}>
    {branch.length > 0 && step(origin, "path-origin")}
    {branch.length > 0 && <div className={"path-more" + (branch.length > 2 ? " deep" : parent ? " nested" : "")}>
      <button ref={disclosure} aria-label={t("Show full path")} title={t("Show full path")}
        aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={() => setOpen(value => !value)}>
        <Ellipsis size={17} aria-hidden="true"/>
      </button>
      <ChevronRight size={15} aria-hidden="true"/>
      {open && <div id={menuId} className="path-menu">
        <strong>{t("Conversation path")}</strong>
        {steps.map((item, index) => item === current ?
          <div key={index} aria-current="page">
            <item.icon size={16} aria-hidden="true"/><span>{item.label}</span><Check size={15} aria-hidden="true"/>
          </div> :
          <button key={index} onClick={() => { setOpen(false); item.choose(); }}>
            <item.icon size={16} aria-hidden="true"/><span>{item.label}</span>
          </button>)}
      </div>}
    </div>}
    {parent && step(parent, "path-parent")}
    <div className="path-current" aria-current="page" title={current.label}>
      <current.icon size={17} aria-hidden="true"/><span>{current.label}</span>
    </div>
  </nav>;
}
