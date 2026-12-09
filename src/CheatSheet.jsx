import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useRef, useState} from "react";
import {SheetPrint, useSheetPrintShortcut} from "./SheetPrint.jsx";
import {ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, Files, FileText, Pencil, Plus, Printer, Sparkles, Trash2, Undo2, X} from "lucide-react";
import {PageHeading} from "./PageHeading";
import {useLanguage} from "./language";
import {documentContext} from "./studyContext";
import {uid} from "./uid";
import {weaknessCandidates} from "./learningMemory";
import {courseSheet, sampleTopics, generateSheet, replaceGenerated, sheetSources, sheetTopic, sortSheet} from "./sheetContent.js";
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

export function CheatSheet({course, docs, chats, state, update, openDoc, openMessage, ask, modelKey, modelReady, settingsLink, bgJob, onStartBg, onCancelBg}) {
  const {t, display} = useLanguage();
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
  const panel = useRef(null);
  const busy = !!bgJob?.running;
  const progress = bgJob?.progress || "";
  const error = bgJob?.error || "";
  const notice = bgJob?.notice || "";
  const wasBusy = useRef(busy);
  useEffect(()=>{
    if (wasBusy.current && !busy && !error && sheet.rows.length) setPicking(false);
    wasBusy.current = busy;
  },[busy, error, sheet.rows.length]);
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
  const pageLimit = sheet.pageLimit ?? 0;
  function build() {
    if (!chosen.length || busy || !modelReady) return;
    setUndo(null);
    onStartBg?.(course, chosen, topics, modelKey, pageLimit);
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
      rows:ordered,columns:sheet.columns,size:sheet.size,highlight:sheet.highlight,pageLimit});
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
      <button type="button" className={"btn sheet-scope-btn"+(picking?" is-open":"")} disabled={locked} aria-expanded={picking} onClick={()=>setPicking(!picking)}>
        <Files size={16}/><span>{t("Source materials")}</span><span className="sheet-scope-count">{chosen.length}</span><ChevronDown size={15} className="sheet-scope-chevron"/>
      </button>
      <label className="sheet-toggle"><input type="checkbox" disabled={locked || course.memoryEnabled===false} checked={weak}
        onChange={()=>patch({weakFirst:!weak})}/>{t("Mistakes first")}</label>
      {!!samples.length &&
        <button type="button" className="link" disabled={locked} onClick={()=>{patch({rows:[...sheet.rows,...samples]});setPicking(false);setUndo(null);}}>{t("Add sample topics")}</button>}
      <div className="sheet-space"/>
      <label>{t("Layout")}<select value={sheet.columns} onChange={event=>patch({columns:Number(event.target.value)})}>
        <option value={2}>{t("Two columns")}</option><option value={3}>{t("Three columns")}</option><option value={4}>{t("Four columns")}</option>
      </select></label>
      <label>{t("Text size")}<select value={sheet.size} onChange={event=>patch({size:event.target.value})}>
        {["Small","Medium","Large"].map(size=><option key={size} value={size}>{t(size)}</option>)}
      </select></label>
      <label>{t("Print pages")}<select value={pageLimit} onChange={event=>patch({pageLimit:Number(event.target.value)})}>
        <option value={0}>{t("Unlimited (keep text size)")}</option>
        {[1,2,3,4].map(n=><option key={n} value={n}>{n===1 ? t("Fit 1 page") : t("Fit {n} pages",{n})}</option>)}
      </select></label>
      <label className="sheet-toggle"><input type="checkbox" checked={sheet.highlight} onChange={()=>patch({highlight:!sheet.highlight})}/>{t("Highlight key points")}</label>
    </div>
    <div ref={panel} className="sheet-panels">
      {picking && <section className="sheet-pick">
        <div className="sheet-pick-header">
          <div className="sheet-pick-title">
            <Files size={16} aria-hidden="true"/>
            <strong>{t("Select materials for AI cheat sheet")}</strong>
            {docs.length > 0 && <span className="sheet-pick-badge" role="status">{chosen.length} / {readable.length}</span>}
          </div>
          <div className="sheet-pick-tools">
            {readable.length > 0 && <>
              <button type="button" className="link" disabled={busy || chosen.length===readable.length}
                onClick={()=>selectAllSources(true)}>{t("Select all")}</button>
              <button type="button" className="link" disabled={busy || !chosen.length}
                onClick={()=>selectAllSources(false)}>{t("Deselect all")}</button>
            </>}
            {sheet.rows.length > 0 && !busy && <button type="button" className="icon-btn" aria-label={t("Close")} onClick={()=>setPicking(false)}><X size={16}/></button>}
          </div>
        </div>
        {docs.length > 0 ? <div className="sheet-files-grid">
          {docs.map(doc=>{
            const available = readableIds.has(doc.id);
            const checked = available && selectedIds.has(doc.id);
            return <label key={doc.id} title={doc.name}
              className={"sheet-file-card"+(checked?" is-selected":"")+(!available?" is-disabled":"")}
              onClick={e=>{
                if (e.shiftKey && e.target.tagName!=="INPUT" && available && !busy) {
                  e.preventDefault();
                  toggleSource(doc.id,!checked,true);
                }
              }}>
              <input type="checkbox" checked={checked} disabled={busy || !available}
                onChange={e=>toggleSource(doc.id,e.target.checked,e.nativeEvent.shiftKey)}/>
              <FileText size={16} className="sheet-file-icon" aria-hidden="true"/>
              <span className="sheet-file-meta">
                <span className="sheet-file-name">{doc.name}</span>
                {!available ? <small>{t("Text unavailable")}</small> : doc.pages > 1 ? <small>{doc.pages} {t("pages")}</small> : null}
              </span>
            </label>;
          })}
        </div> : <div className="sheet-pick-empty">{t("Upload course materials or add an entry manually.")}</div>}
        <div className="sheet-page-choice">
          <span className="sheet-page-choice-label">{t("Target pages")}</span>
          <div className="sheet-page-pills" role="group" aria-label={t("Target pages")}>
            {[0,1,2,3,4].map(n=>(
              <button key={n} type="button" disabled={busy} aria-pressed={pageLimit===n}
                className={"sheet-page-pill"+(pageLimit===n?" is-active":"")}
                onClick={()=>patch({pageLimit:n})}>
                {n===0 ? t("Unlimited (keep text size)") : n===1 ? t("1 page") : t("{n} pages",{n})}
              </button>
            ))}
          </div>
        </div>
        <div className="sheet-pick-footer">
          <div className="sheet-pick-hints">
            {sheet.rows.some(row=>!row.manual) && <span>{t("Updating replaces generated entries and keeps your additions and edits.")}</span>}
            {readable.length > 1 && <span>{t("Shift-click to select a range.")}</span>}
            {course.memoryEnabled===false && <span>{t("Mistakes first is unavailable while course memory is off.")}</span>}
          </div>
          <div className="sheet-pick-cta">
            {busy ? <>
              <WorkStatus startedAt={bgJob?.startedAt}>{progress || t("Preparing cheat sheet…")}</WorkStatus>
              <button type="button" className="btn" onClick={()=>onCancelBg?.(course.id)}><X size={16}/>{t("Cancel")}</button>
            </> : modelReady ? (
              <button type="button" className="btn primary" disabled={!chosen.length} onClick={build}>
                <Sparkles size={16}/>{t("Generate with AI")}
              </button>
            ) : <div className="sheet-model-hint"><span>{t("Connect a chat model to generate a cheat sheet.")}</span>{settingsLink}</div>}
          </div>
        </div>
        {busy && <p className="sheet-bg-tip">{t("Generating in the background. You can switch pages freely and will be notified in the lower-right corner when done.")}</p>}
        {error && <p className="sheet-error" role="alert">{error}</p>}
      </section>}
      {!picking && busy && <div className="studio-wait-bar">
        <WorkStatus startedAt={bgJob?.startedAt}>{progress || t("Preparing cheat sheet…")}</WorkStatus>
        <button type="button" className="studio-cancel-btn" onClick={()=>onCancelBg?.(course.id)}>{t("Cancel")}</button>
      </div>}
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
