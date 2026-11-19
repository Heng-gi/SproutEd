import React, {useId, useState} from "react";
import {BookOpen, FileText, Folder, MessageCircle, Search, ChevronDown, SlidersHorizontal, X} from "lucide-react";
import {useLanguage} from "./language";

const groups = [
  ["courses", "Courses", Folder], ["documents", "Documents", FileText],
  ["chats", "Conversations", MessageCircle], ["knowledge", "Knowledge", BookOpen],
];
const normalize = value => String(value || "").normalize("NFKC").toLowerCase();

function Filter({label, active, children, ...props}) {
  return <label className="search-filter" data-active={active || undefined}>
    <select aria-label={label} {...props}>{children}</select>
    <ChevronDown size={14} aria-hidden="true"/>
  </label>;
}

export function WorkspaceSearch({db, courseId, openCourse, openDocument, openChat, openKnowledge, restore}) {
  const {t, display, aliases} = useLanguage();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState(courseId || "");
  const [type, setType] = useState("");
  const [days, setDays] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const advancedId = useId();
  const [sort,setSort] = useState("relevance");
  const [archived,setArchived] = useState(false);
  const [from,setFrom] = useState("");
  const [through,setThrough] = useState("");
  const invalidRange = days === "custom" && from && through && from > through;
  const courses = db.courses.filter(item => !item.trash && (!item.archived || archived));
  const browsing = Boolean(query.trim() || scope || type || days || archived);
  const filtered = Boolean(scope || type || days || archived || sort !== "relevance");
  function clearFilters() {
    setScope(""); setType(""); setDays(""); setFrom(""); setThrough("");
    setArchived(false); setSort("relevance");
  }
  const term = normalize(query.trim());
  const match = value => normalize(value).includes(term);
  const open = {courses:openCourse, documents:openDocument, chats:openChat, knowledge:openKnowledge};
  const results = groups.filter(([key]) => !type || key === type).map(([key,label,Icon]) => {
    const items = [];
    for (const item of db[key]) {
      const course = courses.find(c => c.id === (key === "courses" ? item.id : item.course));
      if (!course || item.trash || (!archived && item.archived) || item.merged || (scope && (course.id !== scope || key === "courses"))) continue;
      const lastVisit = db.recent?.find(r => key === "chats" ? r.chat === item.id : key === "documents" && r.doc === item.id);
      const time = Math.max(item.updatedAt || 0, lastVisit?.time || 0);
      if (!browsing && !lastVisit) continue;
      if (invalidRange) continue;
      if (days === "custom") {
        if ((from || through) && !time) continue;
        if (from && time < new Date(from+"T00:00:00").getTime()) continue;
        if (through && time > new Date(through+"T23:59:59.999").getTime()) continue;
      } else if (days && time < Date.now() - Number(days)*86400000) continue;
      const field = key === "chats" ? "title" : "name";
      const title = display(item, field);
      const index = term ? item.messages?.findIndex(m => match(m.text)) ?? -1 : -1;
      const detail = index >= 0 ? item.messages[index].text : display(item,"description") || t(item.folder) || "";
      if (term && ![title,item[field],aliases(item,field),detail,item.description].some(match)) continue;
      const pos = term ? normalize(detail).indexOf(term) : 0;
      const start = Math.max(0,pos-25);
      const rank = normalize(title) === term ? 3 : match(title) ? 2 : 1;
      items.push({id:item.id,title,index,time,rank,archived:!!(course.archived || item.archived),snippet: index >= 0 ? (start ? "…" : "") + detail.slice(start,start+110) : "", course:display(course,"name")});
    }
    items.sort((a,b) => (term && sort === "relevance" ? b.rank-a.rank : 0) || b.time-a.time);
    return {key,label,Icon,items:!browsing ? items.slice(0,3) : items};
  }).filter(group => group.items.length);

  function selectResult(key, item) {
    if (item.archived) restore(key, item.id);
    if (key === "chats") openChat(item.id, item.index);
    else open[key](item.id);
  }

  return <>
    <div className="workspace-search-input">
      <Search size={21} aria-hidden="true"/>
      <input type="search" autoFocus aria-label={t("Search workspace")}
        placeholder={t("Search by keyword…")} value={query} onChange={e => setQuery(e.target.value)}/>
    </div>
    <div className="search-filter-bar">
      <Filter label={t("Course")} active={Boolean(scope)} value={scope} onChange={e => setScope(e.target.value)}>
        <option value="">{t("All courses")}</option>
        {courses.map(c => <option key={c.id} value={c.id}>{display(c,"name")}</option>)}
      </Filter>
      <Filter label={t("Type")} active={Boolean(type)} value={type} onChange={e => setType(e.target.value)}>
        <option value="">{t("All types")}</option>
        {groups.map(([key,label]) => <option key={key} value={key}>{t(label)}</option>)}
      </Filter>
      <Filter label={t("Last activity")} active={Boolean(days)} value={days} onChange={e => setDays(e.target.value)}>
        <option value="">{t("Any time")}</option>
        <option value="7">{t("Last 7 days")}</option>
        <option value="30">{t("Last 30 days")}</option>
        <option value="custom">{t("Custom dates")}</option>
      </Filter>
      <button type="button" className="search-options" title={t("More search options")}
        aria-label={t("More search options")} aria-expanded={advancedOpen} aria-controls={advancedId}
        data-active={archived || sort !== "relevance" || undefined} onClick={() => setAdvancedOpen(open => !open)}>
        <SlidersHorizontal size={16} aria-hidden="true"/>
      </button>
      {filtered && <button type="button" className="search-reset" title={t("Clear filters")}
        aria-label={t("Clear filters")} onClick={clearFilters}><X size={15} aria-hidden="true"/></button>}
    </div>
    <div className="search-advanced-panel" id={advancedId} hidden={!advancedOpen}>
      <label>{t("Sort")}
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="relevance">{t("Relevance")}</option>
          <option value="recent">{t("Most recent")}</option>
        </select>
      </label>
      <label><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)}/> {t("Include archived")}</label>
    </div>
    {days === "custom" && <div className="search-date-range">
      <label>{t("From")}<input type="date" value={from} max={through} onChange={e => setFrom(e.target.value)}/></label>
      <label>{t("Through")}<input type="date" value={through} min={from} onChange={e => setThrough(e.target.value)}/></label>
    </div>}
    <div className="workspace-results">
      {!browsing && results.length > 0 && <p className="search-recent">{t("Recent items")}</p>}
      {results.map(({key, label, Icon, items}) => <section key={key}>
        {browsing && <h3>{t(label)}</h3>}
        {items.map(item => {
          const detail = [item.archived && t("Restore to open"), key !== "courses" && item.course, item.snippet].filter(Boolean).join(" · ");
          return <button type="button" className="workspace-result" key={item.id} onClick={() => selectResult(key, item)}>
            <Icon size={18} strokeWidth={1.7} aria-hidden="true"/>
            <span><strong>{item.title}</strong>{detail && <small>{detail}</small>}</span>
          </button>;
        })}
      </section>)}
      {!results.length && <div className="search-empty" role="status">
        <p>{t(invalidRange ? "Date range is reversed." : browsing ? "No matching results." : "Search to find your materials.")}</p>
      </div>}
    </div>
  </>;
}
