import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {ChevronRight, FileText, MessageCircle, Upload} from "lucide-react";
import {useLanguage} from "./language";
import {uid} from "./data";

export function PeerTabs({nodes,current,onChoose}) {
  const {display,t}=useLanguage();
  const active=React.useRef(null);
  useEffect(() => {
    const tab = active.current;
    if (!tab) return;
    const strip = tab.parentElement;
    const bounds = strip.getBoundingClientRect();
    const rect = tab.getBoundingClientRect();
    if (rect.right > bounds.right) strip.scrollLeft += rect.right - bounds.right;
    else if (rect.left < bounds.left) strip.scrollLeft += rect.left - bounds.left;
  }, [current?.id, nodes.length]);
  if(nodes.length < 2) return <span>{display(current,"title") || t("New conversation")}</span>;
  return <div className="peer-tabs" role="group" aria-label={t("Switch branch")}>{nodes.map(node =>
    <button key={node.id} ref={node.id===current.id ? active : null} title={display(node,"title")}
      aria-pressed={node.id===current.id} onClick={()=>onChoose(node)}>{display(node,"title")}</button>
  )}</div>;
}

const courseDiscussions = "course-discussions";

export function ReadingTree({docs, chats, docId, chatId, selectionVersion, openDoc, openChat}) {
  const {display, t} = useLanguage();
  const [manualExpansion, setManualExpansion] = useState(null);
  const tree = useRef(null);
  const heading = useRef(null);
  const activeRow = useRef(null);
  const byId = new Map(chats.map(chat => [chat.id, chat]));
  const visibleDocs = new Set(docs.map(doc => doc.id));
  const childrenByParent = new Map();
  const groupFor = chat => visibleDocs.has(chat.doc) ? chat.doc : courseDiscussions;

  for (const chat of chats) {
    const parent = byId.has(chat.parent) ? chat.parent : groupFor(chat);
    const siblings = childrenByParent.get(parent) || [];
    siblings.push(chat);
    childrenByParent.set(parent, siblings);
  }

  const active = byId.get(chatId);
  const ancestors = [];
  if (active) {
    const seen = new Set();
    let node = active;
    while (node && !seen.has(node.id)) {
      ancestors.unshift(node);
      seen.add(node.id);
      node = byId.get(node.parent);
    }
  }
  const automaticPath = ancestors.length
    ? [groupFor(ancestors[0]), ...ancestors.slice(0, -1).map(node => node.id)]
    : [];
  const selection = JSON.stringify([selectionVersion, docId, chatId, automaticPath]);
  const expandedPath = manualExpansion?.selection === selection ? manualExpansion.path : automaticPath;

  useLayoutEffect(() => {
    const container = tree.current;
    const row = activeRow.current;
    if (!container || !row) return;
    const viewport = container.getBoundingClientRect();
    const visibleTop = viewport.top + heading.current.offsetHeight;
    const bounds = row.getBoundingClientRect();
    if (bounds.top < visibleTop) container.scrollTop += bounds.top - visibleTop;
    else if (bounds.bottom > viewport.bottom) container.scrollTop += bounds.bottom - viewport.bottom;
  }, [selection]);

  function entry({id, label, parents, icon: Icon, kind, selected, choose, seen}) {
    const children = (childrenByParent.get(id) || []).filter(chat => !seen.has(chat.id));
    const path = [...parents, id];
    const expanded = expandedPath[parents.length] === id;
    function toggle() {
      setManualExpansion({selection, path: expanded ? parents : path});
    }

    return <li key={id}>
      <div className={"tree-row tree-" + kind} style={{"--depth": Math.min(parents.length, 6)}}>
        {children.length > 0 ? <button type="button" className="tree-disclosure" aria-expanded={expanded}
          aria-label={t(expanded ? "Collapse {name}" : "Expand {name}", {name: label})} onClick={toggle}>
          <ChevronRight size={14} aria-hidden="true"/>
        </button> : <span className="tree-disclosure" aria-hidden="true"/>}
        <button type="button" className="tree-link" aria-current={selected ? "page" : undefined}
          ref={selected ? activeRow : undefined} title={label} onClick={choose || toggle}>
          <Icon size={15} strokeWidth={1.7} aria-hidden="true"/>
          <span>{label}</span>
        </button>
      </div>
      {expanded && children.length > 0 && <ul>{children.map(chat => entry({
        id: chat.id, label: display(chat, "title"), parents: path, kind: "conversation", icon: MessageCircle,
        selected: chat.id === chatId, seen: new Set([...seen, chat.id]),
        choose: () => openChat(chat.id),
      }))}</ul>}
    </li>;
  }

  return <section className="reading-tree" ref={tree} aria-label={t("Course materials")}>
    <strong ref={heading}>{t("Course materials")}</strong>
    <ul>{docs.map(doc => entry({
      id: doc.id, label: doc.name, parents: [], kind: "document", icon: FileText, seen: new Set(),
      selected: doc.id === docId && !active, choose: () => openDoc(doc.id),
    }))}
    {childrenByParent.has(courseDiscussions) && entry({
      id: courseDiscussions, label: t("Course conversations"), parents: [], kind: "document",
      icon: MessageCircle, seen: new Set(),
    })}</ul>
  </section>;
}

export function ExerciseImport({onSave}) {
  const {t}=useLanguage();
  const [title,setTitle]=useState(""), [body,setBody]=useState(""), [error,setError]=useState("");
  const [source,setSource]=useState("");
  const entries=body.trim().split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);
  function parse(entry) {
    const [prompt,...solution]=entry.split(/\n(?:答案|Answer)\s*[:：]\s*/i);
    return {prompt:prompt.trim(),explanation:solution.join("\n").trim()};
  }
  const parsed=entries.map(parse);
  async function read(file) {
    if(!file) return;
    try {
      if(!/\.(txt|md)$/i.test(file.name)) throw Error();
      const text=await file.text();
      if(!text.trim()) throw Error();
      setBody(text); setSource(file.name); setTitle(file.name.replace(/\.[^.]+$/,"")); setError("");
    } catch {setError(t("Choose a readable text file."));}
  }
  return <form className="exercise-import" onSubmit={e=>{
    e.preventDefault(); const setId=uid();
    onSave(parsed.map(item=>({...item,id:uid(),setId,setName:title.trim(),source:source||title.trim(),
      title:item.prompt,topic:title.trim(),kind:"Written response",options:null,answer:null})));
  }}><label>{t("Exercise set name")}<input required value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label className="import-file"><Upload size={16}/>{t("Upload TXT or Markdown")}<input type="file" accept=".txt,.md" onChange={e=>read(e.target.files[0])}/></label>
    <label>{t("Enter or paste questions")}<textarea required rows={6} value={body} onChange={e=>setBody(e.target.value)} placeholder={t("Separate questions with a blank line. Add an optional Answer: on the next line.")}/></label>
    {error && <p role="alert">{error}</p>}
    {parsed.length>0 && <details><summary>{t("Preview")} · {parsed.length}</summary><ol>{parsed.map((q,i)=><li key={i}>{q.prompt} · {q.explanation || t("No answer key")}</li>)}</ol></details>}
    <button className="btn primary" disabled={!title.trim()||!parsed.length||parsed.some(q=>!q.prompt)}>{t("Add to course")}</button></form>;
}

export function PracticeLibrary({course,questions,history,start,add,tab,setTab,saved,toggleSaved}) {
  const {t,display}=useLanguage();
  const sets=new Map();
  for(const q of questions){const key=q.setId||"examples";if(!sets.has(key)) sets.set(key,[]);sets.get(key).push(q);}
  const selected=["History","Mistakes","My question bank"].includes(tab)?tab:"Practice";
  function questionRow(q) {
    return <div className="question-row" key={q.id}><button className="question-link" onClick={()=>start([q])}>{t(q.prompt)}</button>
      <button aria-pressed={saved.includes(q.id)} onClick={()=>toggleSaved(q.id)}>{t(saved.includes(q.id)?"Saved":"Save question")}</button></div>;
  }
  const wrong=questions.filter(q=>history.some(h=>h.results.some(r=>r.id===q.id && r.score===0)));
  return <div className="page"><div className="page-heading"><div><div className="eyebrow">{display(course,"name")}</div><h1>{t("Class exercises")}</h1></div>
    {(questions.length>0 || history.length>0) && <button className="btn primary" onClick={add}>{t("Add exercises")}</button>}</div>
    {questions.length===0&&!history.length ? <div className="empty"><h2>{t("No exercises in this course yet")}</h2><p>{t("Upload a text exercise sheet or enter your first question.")}</p>
    <button className="btn primary" onClick={add}>{t("Upload or enter exercises")}</button></div> : <>
    <div className="tabs">{["Practice","History","Mistakes","My question bank"].map(key=><button key={key} aria-pressed={selected===key} className={selected===key?"active":""} onClick={()=>setTab(key)}>{t(key)}</button>)}</div>
    {selected==="Practice" && [...sets.entries()].map(([id,items])=><section className="exercise-set" key={id}><div className="section-title"><div><h2>{items[0].setName||t("Collective communication")}</h2><small>{items.length} {t("questions")} · {id === "examples" ? t("Sample exercises") : items[0].source}</small></div><button className="btn primary" onClick={()=>start(items)}>{t("Start practice")}</button></div><details><summary>{t("View questions")}</summary>{items.map(questionRow)}</details></section>)}
    {selected==="My question bank" && (questions.some(q=>saved.includes(q.id)) ? questions.filter(q=>saved.includes(q.id)).map(questionRow) : <p>{t("No saved questions yet.")}</p>)}
    {selected==="History" && (history.length ? history.map(h=><details className="exercise-set" key={h.id}><summary>{h.date} · {h.results.length} {t("questions")} · {h.score===null?t("Unscored"):h.score+"%"}</summary>
      {h.results.map((r,index)=>{const q=questions.find(item=>item.id===r.id);return <div key={index}><h3>{t(q?.prompt || r.id)}</h3>
      <p>{t("Your answer")} · {t(q?.options?.[r.answer] ?? r.answer)}</p>{q?.explanation && <p>{t(q.explanation)}</p>}</div>;})}</details>) : <p>{t("Complete a session to see your history.")}</p>)}
    {selected==="Mistakes" && (wrong.length ? wrong.map(q=><button key={q.id} className="question-link" onClick={()=>start([q])}>{t(q.prompt)}</button>) : <p>{t("No incorrect answers yet.")}</p>)}</>}</div>;
}
