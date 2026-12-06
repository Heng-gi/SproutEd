import React, {useEffect, useId, useState} from "react";
import {knowledgeIsAvailable} from "./itemRecovery";
import {api} from "./workspaceClient";
import {BookOpen, FileText, Folder, MessageCircle, Search, ChevronDown, SlidersHorizontal} from "lucide-react";
import {useLanguage} from "./language";
import {findDocumentMatch} from "./studyContext";

const groups = [
  ["courses", "Courses", Folder], ["documents", "Documents", FileText],
  ["chats", "Conversations", MessageCircle], ["knowledge", "Knowledge", BookOpen],
];
const normalize = value => String(value || "").normalize("NFKC").toLowerCase();

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightMatch({text, query}) {
  const source = String(text || "");
  const trimmed = String(query || "").trim();
  if (!source || !trimmed) return source;
  const tokens = [...new Set(trimmed.split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!tokens.length) return source;
  const re = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi");
  const parts = source.split(re);
  if (parts.length === 1) return source;
  return parts.map((part, i) =>
    i % 2 === 1 ? <mark className="search-hit" key={i}>{part}</mark> : <React.Fragment key={i}>{part}</React.Fragment>
  );
}

function Filter({label, active, children, ...props}) {
  return <label className="search-filter" data-active={active || undefined}>
    <select aria-label={label} {...props}>{children}</select>
    <ChevronDown size={14} aria-hidden="true"/>
  </label>;
}

export function WorkspaceSearch({db, user, courseId, openCourse, openDocument, openChat, openKnowledge, restore}) {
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
  const [knowledge,setKnowledge]=useState("");
  const [remote,setRemote]=useState(null);
  const browsing = Boolean(query.trim() || scope || type || days || archived || knowledge);
  const filtered = Boolean(scope || type || days || archived || knowledge || sort !== "relevance");
  function clearFilters() {
    setScope(""); setType(""); setDays(""); setFrom(""); setThrough("");
    setArchived(false); setSort("relevance"); setKnowledge("");
  }
  const term = normalize(query.trim());
  const match = value => normalize(value).includes(term);
  const documentHits = React.useMemo(() => {
    const hits = new Map();
    if (!term || (type && type !== "documents") || invalidRange) return hits;
    const courseIds = new Set(courses.map(course => course.id));
    for (const item of db.documents) {
      if (!courseIds.has(item.course) || item.trash || (!archived && item.archived) || (scope && scope !== item.course)) continue;
      const hit = findDocumentMatch(item, term);
      if (hit) hits.set(item.id, hit);
    }
    return hits;
  }, [db.documents, db.courses, term, type, invalidRange, archived, scope]);
  const open = {courses:openCourse, documents:openDocument, chats:openChat, knowledge:openKnowledge};
  const search = new URLSearchParams();
  if(term) {
    search.set("q",query.trim());
    for(const c of db.chats) if([c.title,display(c,"title"),aliases(c,"title")].some(match)) search.append("title",c.id);
  }
  if(scope) search.set("course",scope);
  if(knowledge) search.set("knowledge",knowledge);
  if(archived) search.set("archived","1");
  if(days==="custom") {
    if(from) search.set("from",new Date(from+"T00:00:00").getTime());
    if(through) search.set("through",new Date(through+"T23:59:59.999").getTime());
  } else if(days) search.set("from",Math.floor(Date.now()/60000)*60000-Number(days)*86400000);
  const searchKey=search.toString(), searchChats=!!user && browsing && (!type || type==="chats") && !invalidRange;
  useEffect(()=>{
    if(!searchChats) return;
    const abort=new AbortController();
    const timer=setTimeout(()=>{
      api("history?"+searchKey,{signal:abort.signal},user).then(data=>{
        setRemote({key:searchKey,rows:new Map(data.results.map(row=>[row.id,row]))});
      }).catch(e=>{if(!abort.signal.aborted) setRemote({key:searchKey,error:e.message});});
    },100);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[searchChats,searchKey,db.chats,user]);
  const remoteReady=remote?.key===searchKey && !!remote.rows;
  const results = groups.filter(([key]) => !type || key === type).map(([key,label,Icon]) => {
    const items = [];
    for (const item of db[key]) {
      const course = courses.find(c => c.id === (key === "courses" ? item.id : item.course));
      if (!course || item.trash || (!archived && item.archived) ||
          (key === "knowledge" && !knowledgeIsAvailable(db, item)) || (scope && (course.id !== scope || key === "courses"))) continue;
      const lastVisit = db.recent?.find(r => key === "chats" ? r.chat === item.id : key === "documents" && r.doc === item.id);
      const remoteChat=key==="chats" && searchChats;
      const hit=remoteChat && remoteReady ? remote.rows.get(item.id):null;
      if(remoteChat && !hit) continue;
      if(knowledge && (key!=="chats" || !db.knowledge.find(k=>k.id===knowledge)?.chats?.includes(item.id))) continue;
      const time=hit?.time ?? (key==="chats" ? item.updatedAt || 0 : Math.max(item.updatedAt || 0,lastVisit?.time || 0));
      if (!browsing && !lastVisit) continue;
      if (invalidRange) continue;
      if (days === "custom") {
        if ((from || through) && !time) continue;
        if (from && time < new Date(from+"T00:00:00").getTime()) continue;
        if (through && time > new Date(through+"T23:59:59.999").getTime()) continue;
      } else if (days && time < Date.now() - Number(days)*86400000) continue;
      const field = key === "chats" ? "title" : "name";
      const title = display(item, field);
      const index = hit?.index ?? (term ? item.messages?.findIndex(m=>match(m.text)) ?? -1 : -1);
      const descriptionText = display(item, "description") || item.description || "";
      const detail = (index >= 0 && item.messages?.[index]?.text) || descriptionText || t(item.folder) || "";
      const documentHit = key === "documents" ? documentHits.get(item.id) : null;
      const titleMatches = [title,item[field],aliases(item,field)].some(match);
      const otherMatches = key === "documents" ? Boolean(documentHit) :
        key === "courses" ? [display(item,"description"),item.description,aliases(item,"description")].some(match) :
        [detail,item.description].some(match);
      if (!hit && term && !titleMatches && !otherMatches) continue;
      const pos = term ? normalize(detail).indexOf(term) : 0;
      const start = Math.max(0, pos - 25);
      const descSnippet = (key === "courses" || key === "knowledge") && descriptionText
        ? (pos >= 0 && term ? (start ? "…" : "") + descriptionText.slice(start, start + 110) : descriptionText.slice(0, 110))
        : "";
      const rank = normalize(title) === term ? 3 : match(title) ? 2 : 1;
      items.push({
        id: item.id, title, index, time, rank, archived: !!(course.archived || item.archived),
        page: documentHit?.page,
        snippet: documentHit?.snippet ?? (index >= 0 ? (start ? "…" : "") + detail.slice(start, start + 110) : descSnippet),
        course: display(course, "name"),
      });
    }
    items.sort((a,b) => (term && sort === "relevance" ? b.rank-a.rank : 0) || b.time-a.time);
    return {key,label,Icon,items:!browsing ? items.slice(0,3) : items};
  }).filter(group => group.items.length);

  function selectResult(key, item) {
    if (item.archived) restore(key, item.id);
    if (key === "chats") openChat(item.id, item.index);
    else if (key === "documents" && item.page) openDocument(item.id, item.page, {resume:false});
    else open[key](item.id);
  }

  return <>
    <div className="workspace-search-input">
      <Search size={21} aria-hidden="true"/>
      <input type="text" inputMode="search" autoFocus aria-label={t("Search workspace")}
        placeholder={t("Search by keyword…")} value={query} onChange={e => setQuery(e.target.value)}/>
      {query && <button type="button" className="search-clear-btn" onClick={() => setQuery("")}>{t("Clear")}</button>}
    </div>
    <div className="search-filter-bar">
      <Filter label={t("Course")} active={Boolean(scope)} value={scope} onChange={e => {setScope(e.target.value);setKnowledge("");}}>
        <option value="">{t("All courses")}</option>
        {courses.map(c => <option key={c.id} value={c.id}>{display(c,"name")}</option>)}
      </Filter>
      <Filter label={t("Type")} active={Boolean(type)} value={type} onChange={e => {setType(e.target.value);if(e.target.value!=="chats") setKnowledge("");}}>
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
      {filtered && <button type="button" className="search-reset-text" title={t("Clear filters")}
        onClick={clearFilters}>{t("Reset")}</button>}
    </div>
    <div className="search-advanced-panel" id={advancedId} hidden={!advancedOpen}>
      <label>{t("Knowledge points")}
        <select aria-label={t("Knowledge points")} value={knowledge} onChange={e=>{setKnowledge(e.target.value);if(e.target.value) setType("chats");}}>
          <option value="">{t("All")}</option>
          {db.knowledge.filter(k=>knowledgeIsAvailable(db,k) && courses.some(c=>c.id===k.course) && (!scope || k.course===scope)).map(k=><option key={k.id} value={k.id}>{display(k,"name")}</option>)}
        </select>
      </label>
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
          const detailParts = [item.archived && t("Restore to open"), key !== "courses" && item.course,
            item.page && t("Page {page}", {page:item.page}), item.snippet].filter(Boolean);
          return <button type="button" className="workspace-result" key={item.id} onClick={() => selectResult(key, item)}>
            <Icon size={18} strokeWidth={1.7} aria-hidden="true"/>
            <span>
              <strong><HighlightMatch text={item.title} query={query}/></strong>
              {detailParts.length > 0 && <small><HighlightMatch text={detailParts.join(" · ")} query={query}/></small>}
            </span>
          </button>;
        })}
      </section>)}
      {searchChats && !remoteReady && <p role="status">{remote?.key===searchKey && remote.error || t("Searching…")}</p>}
      {!results.length && (!searchChats || remoteReady) && <div className="search-empty" role="status">
        <p>{t(invalidRange ? "Date range is reversed." : browsing ? "No matching results." : "Search to find your materials.")}</p>
      </div>}
    </div>
  </>;
}
