import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useRef, useState} from "react";
import {SheetPrint, useSheetPrintShortcut} from "./SheetPrint.jsx";
import {ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, Files, Pencil, Plus, Printer, Sparkles, Trash2, Undo2, X} from "lucide-react";
import {PageHeading} from "./PageHeading";
import {useLanguage} from "./language";
import {documentContext} from "./studyContext";
import {uid} from "./uid";
import {weaknessCandidates} from "./learningMemory";
import {courseSheet, sampleTopics, extractSheet, generateSheet, replaceGenerated, sheetSources, sheetTopic, sortSheet} from "./sheetContent.js";
import {changeMark, editSheetRow} from "./sheetMarks.js";
import {MarkedText, SheetHighlightMenu} from "./SheetHighlights.jsx";
import "./styles/cheat-sheet.css";

function EntryEditor({row, save, cancel, move, remove, index, count}) {
  const {t} = useLanguage();
  const [draft, setDraft] = useState(row);
  function field(key, label, maxLength, lines) {
    const Tag = lines ? "textarea" : "input";
    return <label>{t(label)}
      <Tag value={draft[key] || ""} autoFocus={key==="title"} maxLength={maxLength} rows={lines}
        onChange={event=>setDraft({...draft,[key]:event.target.value})}/>
    </label>;
  }
  return <form className="sheet-editor" onSubmit={event=>{
    event.preventDefault();
    save(editSheetRow(row,{...draft, title:draft.title.trim(), text:draft.text.trim(), example:draft.example?.trim() || ""}));
  }}>
    <div className="sheet-actions"><b>{t(row.id ? "Edit entry" : "Add entry")}</b>
      {row.id && <>
        <button type="button" className="btn" disabled={index===0} onClick={()=>move(-1)}><ArrowUp size={15}/>{t("Move earlier")}</button>
        <button type="button" className="btn" disabled={index===count-1} onClick={()=>move(1)}><ArrowDown size={15}/>{t("Move later")}</button>
      </>}
    </div>
    {field("title","Title",100)}
    {field("text","Key points",4000,3)}
    {field("example","Example or formula (optional)",1200,2)}
    <div className="sheet-actions">
      {row.id && <button type="button" className="link sheet-remove" onClick={remove}><Trash2 size={16}/>{t("Remove entry")}</button>}
      <button type="button" className="btn" onClick={cancel}>{t("Cancel")}</button>
      <button className="btn primary" disabled={!draft.title.trim() || !draft.text.trim()}><Check size={16}/>{t("Save")}</button>
    </div>
  </form>;
}

export function CheatSheet({course, docs, chats, state, update, openDoc, openMessage, ask, modelKey, modelReady, settingsLink}) {
  const {t, display, language} = useLanguage();
  const sheet = courseSheet(course);
  const samples = course.cheatSheet ? sampleTopics(course) : [];
  const grid = useRef(null);
  const readable = docs.filter(doc=>documentContext(doc).trim());
  const [selected,setSelected] = useState(()=>sheet.sources?.length ? sheet.sources : readable.map(doc=>doc.id));
  const selectedIds = new Set(selected);
  const readableIds = new Set(readable.map(doc=>doc.id));
  const chosen = readable.filter(doc=>selectedIds.has(doc.id));
  const rangeStart = useRef(null);
  function toggleSource(id,checked,extend) {
    const start=rangeStart.current;
    if (extend && start && readableIds.has(start.id)) {
      const ids=[...readableIds];
      const a=ids.indexOf(start.id), b=ids.indexOf(id);
      const range=ids.slice(Math.min(a,b),Math.max(a,b)+1);
      setSelected(previous=>{
        const next=new Set(previous);
        for (const source of range) {
          if (start.checked) next.add(source);
          else next.delete(source);
        }
        return [...next];
      });
    } else {
      rangeStart.current={id,checked};
      setSelected(previous=>checked ? [...new Set([...previous,id])] : previous.filter(item=>item!==id));
    }
  }
  function selectAllSources(all) {
    rangeStart.current=null;
    setSelected(all ? [...readableIds] : []);
  }
  const [picking,setPicking] = useState(!sheet.rows.length);
  const [preview,setPreview] = useState(null);
  const [editing,setEditing] = useState(null);
  const [undo,setUndo] = useState(null);
  const [busy,setBusy] = useState(false);
  const [progress,setProgress]=useState("");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const request = useRef(null);
  const resume=useRef({});
  const panel = useRef(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{
    if (editing || picking && sheet.rows.length) panel.current?.scrollIntoView({block:"nearest"});
  },[editing,picking]);
  const weak = course.memoryEnabled !== false && sheet.weakFirst;
  const topics = weak ? weaknessCandidates(state,course.id) : [];
  const ordered = sortSheet(sheet.rows,topics);
  const locked = busy || !!editing;
  function patch(values) {
    update(db=>{
      const owner = db.courses.find(c=>c.id===course.id && !c.trash && !c.archived);
      if (owner) owner.cheatSheet = {...courseSheet(owner),...values};
    });
  }
  function mark(parts,erase) {
    const rows=sheet.rows.map(row=>parts.filter(part=>part.id===row.id).reduce(
      (item,{field,start,end})=>changeMark(item,field,start,end,erase), row));
    window.getSelection()?.removeAllRanges();
    patch({rows,highlight:true});
  }
  function marked(row,field) {
    return <MarkedText row={row} field={field} show={sheet.highlight} interactive={!locked} onErase={mark}/>;
  }
  function begin(row) {
    setEditing(row);
    setPicking(false);
    setError("");
    setNotice("");
  }
  function move(offset) {
    const index = ordered.findIndex(item=>item.id===editing.id);
    const rows = [...ordered];
    rows.splice(index+offset,0,...rows.splice(index,1));
    patch({rows,weakFirst:false});
  }
  function save(row) {
    const rows = row.id ? sheet.rows.map(item=>item.id===row.id ? row : item) : [...sheet.rows,{...row,id:uid()}];
    patch({rows});
    setEditing(null);
  }
  function remove() {
    setUndo({row:editing,index:sheet.rows.findIndex(item=>item.id===editing.id)});
    patch({rows:sheet.rows.filter(item=>item.id!==editing.id)});
    setEditing(null);
  }
  function restore() {
    const rows = [...sheet.rows];
    rows.splice(undo.index,0,undo.row);
    patch({rows});
    setUndo(null);
  }
  async function build(ai) {
    if (!chosen.length || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setProgress("");
    setError("");
    setNotice("");
    try {
      const {sources} = sheetSources(chosen);
      const result = ai ? await generateSheet({sources,topics,language,ask,
        modelKey,resume:resume.current,signal:controller.signal,
        onProgress:counts=>setProgress(t(counts.doneFiles ? "Processed {doneFiles} of {totalFiles} documents" : "Preparing {totalFiles} documents…",counts))}) : extractSheet(sources,topics);
      if (controller.signal.aborted) return;
      const rows = replaceGenerated(sheet.rows,result);
      patch({rows,sources:chosen.map(doc=>doc.id)});
      setPicking(false);
      setUndo(null);
      const missing = chosen.filter(doc=>!result.some(row=>row.docId===doc.id));
      setNotice([
        missing.length && t("Not covered: {names}",{names:missing.map(doc=>doc.name).join(", ")}),
        !ai && t("Extracted from the original text without AI.")].filter(Boolean).join(" "));
    } catch (err) {
      if (!controller.signal.aborted) {
        const reason=t(err.name==="TimeoutError" ? "The model request timed out." : err.message,err.values);
        const hint=ai && resume.current.results?.size ? t("Retry here to continue where you left off.") : "";
        setError([reason,hint].filter(Boolean).join(" "));
      }
    } finally {
      if (request.current===controller) {
        request.current=null;
        setBusy(false);
      }
    }
  }
  function sourceLink(row) {
    const doc = docs.find(item=>item.id===row.docId);
    const chat = chats.find(item=>item.id===row.chatId);
    if (!doc && !chat) return row.docId || row.chatId ? <span>{t("Source unavailable")}</span> : null;
    const label = doc ? doc.name + (row.page ? " · "+t("Page {page}",{page:row.page}) : "") : display(chat,"title");
    return <button className="sheet-source" title={label} onClick={()=>doc ? openDoc(doc.id,row.page,{resume:false}) : openMessage(chat,row.messageIndex)}>
      <span>{doc ? doc.name : label}</span>{doc && row.page && <span>· {t("Page {page}",{page:row.page})}</span>}<ArrowUpRight size={14}/>
    </button>;
  }
  function previewPdf() {
    setPreview({title:display(course,"name"),count:t("{count} topics",{count:ordered.length}),
      rows:ordered,columns:sheet.columns,size:sheet.size,highlight:sheet.highlight});
  }
  useSheetPrintShortcut(previewPdf,!preview && ordered.length>0 && !locked);
  if (preview) return <SheetPrint snapshot={preview} onBack={()=>setPreview(null)}/>;
  const paperStyle = {"--sheet-columns":sheet.columns,"--sheet-size":{Small:"7.5pt",Medium:"9pt",Large:"11pt"}[sheet.size]};
  const caption = <div className="sheet-caption"><h2>{display(course,"name")}</h2><span>{t("{count} topics",{count:ordered.length})}</span></div>;
  const entries = ordered.map((row,i)=>{
    const topic = sheetTopic(row,topics);
    return <article key={row.id} data-row={row.id}>
      <div className="sheet-heading">
        <span>{String(i+1).padStart(2,"0")}</span><h3 data-sheet-field="title">{marked(row,"title")}</h3>
        <button className="icon-btn" disabled={locked} aria-label={t("Edit entry")+": "+row.title} onClick={()=>begin(row)}><Pencil size={15}/></button>
      </div>
      <div className="sheet-body" data-sheet-field="text">{marked(row,"text")}</div>
      {row.example && <pre data-sheet-field="example">{marked(row,"example")}</pre>}
      <div className="sheet-foot">{sourceLink(row)}{topic && <span className="sheet-missed">{t("Missed {count} times",{count:topic.misses})}</span>}</div>
    </article>;
  });
  return <div className="page sheet-page">
    <style>{"@media print { @page { size: A4 landscape; margin: 10mm; } }"}</style>
    <PageHeading title={t("Cheat sheet")}>
      <div className="sheet-actions">
        <button className="btn" disabled={locked} onClick={()=>begin({title:"",text:""})}><Plus size={17}/>{t("Add entry")}</button>
        <button className="btn primary" disabled={!ordered.length || locked} onClick={previewPdf}><Printer size={17}/>{t("Print preview")}</button>
      </div>
    </PageHeading>
    <div className="sheet-controls">
      <button className="btn" disabled={locked} aria-expanded={picking} onClick={()=>setPicking(!picking)}>
        <Files size={16}/>{t("Source materials")} · {chosen.length}<ChevronDown size={15}/>
      </button>
      <label><input type="checkbox" disabled={locked || course.memoryEnabled===false} checked={weak}
        onChange={()=>patch({weakFirst:!weak})}/>{t("Mistakes first")}</label>
      {!!samples.length &&
        <button className="link" disabled={locked} onClick={()=>{patch({rows:[...sheet.rows,...samples]});setPicking(false);setUndo(null);}}>{t("Add sample topics")}</button>}
      <div className="sheet-space"/>
      <label>{t("Layout")}<select value={sheet.columns} onChange={event=>patch({columns:Number(event.target.value)})}>
        <option value={2}>{t("Two columns")}</option><option value={3}>{t("Three columns")}</option><option value={4}>{t("Four columns")}</option>
      </select></label>
      <label>{t("Text size")}<select value={sheet.size} onChange={event=>patch({size:event.target.value})}>
        {["Small","Medium","Large"].map(size=><option key={size} value={size}>{t(size)}</option>)}
      </select></label>
      <label><input type="checkbox" checked={sheet.highlight} onChange={()=>patch({highlight:!sheet.highlight})}/>{t("Highlight key points")}</label>
    </div>
    <div ref={panel} className="sheet-panels">
      {picking && <section className="sheet-pick">
        {docs.length>0 && <div className="sheet-actions">
          <button type="button" className="btn" disabled={busy || chosen.length===readable.length}
            onClick={()=>selectAllSources(true)}>{t("Select all")}</button>
          <button type="button" className="btn" disabled={busy || !chosen.length}
            onClick={()=>selectAllSources(false)}>{t("Deselect all")}</button>
          <span role="status">{t("{count} selected",{count:chosen.length})}</span>
          {readable.length>1 && <small>{t("Shift-click to select a range.")}</small>}
        </div>}
        <div className="sheet-files">
          {!docs.length && <span>{t("Upload course materials or add an entry manually.")}</span>}
          {docs.map(doc=>{
            const available = readableIds.has(doc.id);
            const checked = available && selectedIds.has(doc.id);
            return <label key={doc.id} onClick={e=>{
              if (e.shiftKey && e.target.tagName!=="INPUT" && available && !busy) {
                e.preventDefault();
                toggleSource(doc.id,!checked,true);
              }
            }}><input type="checkbox" checked={checked}
              disabled={busy || !available}
              onChange={e=>toggleSource(doc.id,e.target.checked,e.nativeEvent.shiftKey)}/>
              <span>{doc.name}{!available && " · "+t("Text unavailable")}</span></label>;
          })}
        </div>
        {sheet.rows.some(row=>!row.manual) && <p>{t("Updating replaces generated entries and keeps your additions and edits.")}</p>}
        {course.memoryEnabled===false && <p>{t("Mistakes first is unavailable while course memory is off.")}</p>}
        <div className="sheet-actions">
          {busy ? <><WorkStatus>{progress || t("Preparing cheat sheet…")}</WorkStatus>
            <button className="btn" onClick={()=>request.current?.abort()}><X size={16}/>{t("Cancel")}</button></> : <>
            <button className="btn" disabled={!chosen.length} onClick={()=>build(false)}>{t("Extract text")}</button>
            {modelReady ? <button className="btn primary" disabled={!chosen.length} onClick={()=>build(true)}>
              <Sparkles size={16}/>{t("Generate with AI")}</button> : settingsLink}
          </>}
        </div>
        {error && <p className="sheet-error" role="alert">{error}</p>}
      </section>}
      {editing && <EntryEditor row={editing} save={save} cancel={()=>setEditing(null)} move={move} remove={remove}
        index={ordered.findIndex(item=>item.id===editing.id)} count={ordered.length}/>}
      {notice && <p role="status">{notice}</p>}
      {undo && <button className="link" disabled={locked} onClick={restore}>
        <Undo2 size={15}/>{t("Undo removal")}</button>}
    </div>
    {!!ordered.length && <div className="sheet-mat">
      <section className="sheet-paper" style={paperStyle}>
        {caption}
        <div ref={grid} className={"sheet-grid"+(ordered.length<=sheet.columns ? " sheet-short" : "")}>{entries}</div>
      </section>
      {!locked && <>
        <SheetHighlightMenu grid={grid} apply={mark}/>
        <p className="sheet-mark-tip">{t("Select text to highlight it. Click a highlight to remove it.")}</p>
      </>}
    </div>}
  </div>;
}
