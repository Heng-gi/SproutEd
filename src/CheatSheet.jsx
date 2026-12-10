import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useMemo, useRef, useState} from "react";
import {SheetPrint} from "./SheetPrint.jsx";
import {ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, Files, FileText, Plus, Minus, Columns3, Type, Sparkles, Trash2, Undo2, X} from "lucide-react";
import {PageHeading} from "./PageHeading";
import {useLanguage} from "./language";
import {documentContext} from "./studyContext";
import {uid} from "./uid";
import {weaknessCandidates} from "./learningMemory";
import {courseSheet, sampleTopics, generateSheet, replaceGenerated, sheetSources, sheetTopic, sortSheet} from "./sheetContent.js";
import {sheetDimensions, sheetPrintSettings} from "./sheetLayout.js";
import {changeMark, editSheetRow} from "./sheetMarks.js";
import "./styles/cheat-sheet.css";

function SheetStepper({label,value,dimension,unit,onChange}) {
  const {t}=useLanguage();
  const {min,max,step}=sheetDimensions[dimension];
  function adjust(direction) {
    onChange(Number((value+direction*step).toFixed(1)));
  }
  return <div className="sheet-setting" role="group" aria-label={label}>
    <span>{label}</span>
    <div className="sheet-stepper">
      <button type="button" aria-label={t("Decrease {setting}",{setting:label})} disabled={value<=min} onClick={()=>adjust(-1)}><Minus size={15}/></button>
      <span>{value}{unit && <small> {unit}</small>}</span>
      <button type="button" aria-label={t("Increase {setting}",{setting:label})} disabled={value>=max} onClick={()=>adjust(1)}><Plus size={15}/></button>
    </div>
  </div>;
}

function EntryEditor({row, save, cancel, move, remove, index, count, source}) {
  const {t} = useLanguage();
  const [draft, setDraft] = useState(row);
  const dialog=useRef(null);
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  function field(key, label, maxLength, lines) {
    const Tag = lines ? "textarea" : "input";
    return <label>{t(label)}
      <Tag name={key} value={draft[key] || ""} autoFocus={key==="title"} maxLength={maxLength} rows={lines}
        onChange={event=>setDraft({...draft,[key]:event.target.value})}/>
    </label>;
  }
  return <dialog ref={dialog} className="sheet-entry-dialog" aria-label={t(row.id ? "Edit entry" : "Add entry")} onCancel={e=>{e.preventDefault();cancel();}}>
    <form className="sheet-editor" onSubmit={event=>{
    event.preventDefault();
    save(editSheetRow(row,{...draft, title:draft.title.trim(), text:draft.text.trim(), example:draft.example?.trim() || ""}));
  }}>
    <div className="sheet-actions"><b>{t(row.id ? "Edit entry" : "Add entry")}</b>
      {row.id && <>
        <button type="button" className="btn" disabled={index===0} onClick={()=>move(-1)}><ArrowUp size={15}/>{t("Move earlier")}</button>
        <button type="button" className="btn" disabled={index===count-1} onClick={()=>move(1)}><ArrowDown size={15}/>{t("Move later")}</button>
      </>}
    </div>
    {source}
    {field("title","Title",100)}
    {field("text","Key points",4000,7)}
    {field("example","Example or formula (optional)",1200,2)}
    <div className="sheet-actions">
      {row.id && <button type="button" className="link sheet-remove" onClick={remove}><Trash2 size={16}/>{t("Remove entry")}</button>}
      <button type="button" className="btn" onClick={cancel}>{t("Cancel")}</button>
      <button className="btn primary" disabled={!draft.title.trim() || !draft.text.trim()}><Check size={16}/>{t("Save")}</button>
    </div>
  </form></dialog>;
}

export function CheatSheet({course, docs, chats, state, update, openDoc, openMessage, ask, modelKey, modelReady, settingsLink, bgJob, onStartBg, onCancelBg}) {
  const {t, display} = useLanguage();
  const sheet = useMemo(()=>courseSheet(course),[course]);
  const samples = course.cheatSheet ? sampleTopics(course) : [];
  const editableIds = useRef([]);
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
  const [tab,setTab] = useState(sheet.rows.length ? "layout" : "content");
  const showPaper=tab==="layout";
  const [editing,setEditing] = useState(null);
  const [undo,setUndo] = useState(null);
  const panel = useRef(null);
  const busy = !!bgJob?.running;
  const progress = bgJob?.progress || "";
  const error = bgJob?.error || "";
  const notice = bgJob?.notice || "";
  const wasBusy = useRef(busy);
  useEffect(()=>{
    if (wasBusy.current && !busy && !error && sheet.rows.length) {
      setPicking(false);
      setTab("layout");
    }
    wasBusy.current = busy;
  },[busy, error, sheet.rows.length]);
  useEffect(()=>{
    if (picking && sheet.rows.length) panel.current?.scrollIntoView({block:"nearest"});
  },[picking]);
  const weak = course.memoryEnabled !== false && sheet.weakFirst;
  const topics = useMemo(()=>weak ? weaknessCandidates(state,course.id) : [],[weak,state,course.id]);
  const ordered = useMemo(()=>sortSheet(sheet.rows,topics),[sheet.rows,topics]);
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
  function begin(row,ids=[]) {
    editableIds.current=ids;
    setTab("content");
    setEditing(row);
    setPicking(false);
  }
  function move(offset) {
    const id=editableIds.current[editableIds.current.indexOf(editing.id)+offset];
    const index=ordered.findIndex(item=>item.id===editing.id);
    const target=ordered.findIndex(item=>item.id===id);
    if (target<0 || index<0) return;
    const position=editableIds.current.indexOf(editing.id);
    [editableIds.current[position],editableIds.current[position+offset]]=[id,editing.id];
    const rows = [...ordered];
    rows.splice(target,0,...rows.splice(index,1));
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
    return <button type="button" className="sheet-source" title={label} onClick={()=>doc ? openDoc(doc.id,row.page,{resume:false}) : openMessage(chat,row.messageIndex)}>
      <span>{doc ? doc.name : label}</span>{doc && row.page && <span>· {t("Page {page}",{page:row.page})}</span>}<ArrowUpRight size={14}/>
    </button>;
  }
  const title=display(course,"name");
  const {columns,fontSizePt,marginMm,lineSpacing}=sheetPrintSettings(sheet);
  const snapshot=useMemo(()=>({title,count:t("{count} topics",{count:ordered.length}),rows:ordered,
    columns,fontSizePt,marginMm,lineSpacing,highlight:sheet.highlight,pageLimit,
    weakIds:topics.length ? ordered.filter(row=>sheetTopic(row,topics)).map(row=>row.id) : [],
    selectionLabel:(shown,total)=>t("{shown} of {total} topics",{shown,total})}),
    [title,ordered,columns,fontSizePt,marginMm,lineSpacing,sheet.highlight,pageLimit,topics,t]);
  return <div className="page sheet-page">
    <style>{"@media print { @page { size: A4 landscape; margin: 10mm; } }"}</style>
    <PageHeading title={t("Cheat sheet")}/>
    <div className="sheet-tabs" role="tablist" aria-label={t("Cheat sheet")}>
      {[["content","Edit content",Type],["layout","Layout",Columns3]].map(([key,label,Icon])=>
        <button key={key} id={"sheet-tab-"+key} type="button" role="tab" aria-selected={tab===key}
          aria-controls={"sheet-panel-"+key} tabIndex={tab===key ? 0 : -1}
          disabled={key==="layout" && (!ordered.length || !!editing)}
          onClick={()=>setTab(key)} onKeyDown={event=>{
            const keys=["ArrowLeft","ArrowRight","Home","End"];
            if (!keys.includes(event.key)) return;
            event.preventDefault();
            const next=event.key==="Home" ? "content" : event.key==="End" ? "layout" : showPaper ? "content" : "layout";
            const button=document.getElementById("sheet-tab-"+next);
            if (!button.disabled) {setTab(next);button.focus();}
          }}><Icon size={16}/>{t(label)}</button>)}
    </div>
    <div className="sheet-toolbox">
    <div role="tabpanel" id="sheet-panel-content" aria-labelledby="sheet-tab-content" aria-hidden={showPaper} inert={showPaper} className="sheet-controls sheet-content-controls">
      <button type="button" className={"btn sheet-scope-btn"+(picking?" is-open":"")} disabled={locked} aria-expanded={picking} onClick={()=>setPicking(!picking)}>
        <Files size={16}/><span>{t("Source materials")}</span><span className="sheet-scope-count">{chosen.length}</span><ChevronDown size={15} className="sheet-scope-chevron"/>
      </button>
      <label className="sheet-toggle"><input type="checkbox" disabled={locked || course.memoryEnabled===false} checked={weak}
        onChange={()=>patch({weakFirst:!weak})}/>{t("Mistakes first")}</label>
      {!!samples.length &&
        <button type="button" className="link" disabled={locked} onClick={()=>{patch({rows:[...sheet.rows,...samples]});setPicking(false);setUndo(null);}}>{t("Add sample topics")}</button>}
      <label className="sheet-toggle"><input type="checkbox" checked={sheet.highlight} onChange={()=>patch({highlight:!sheet.highlight})}/>{t("Highlight key points")}</label>
      <button className="btn sheet-add" disabled={locked} onClick={()=>begin({title:"",text:""})}><Plus size={16}/>{t("Add entry")}</button>
      <span className="sheet-edit-hint">{t("Click a topic on the page to edit it. Select text to highlight it.")}</span>
    </div>
    <div role="tabpanel" id="sheet-panel-layout" aria-labelledby="sheet-tab-layout" aria-hidden={!showPaper} inert={!showPaper} className="sheet-controls sheet-layout-controls">
      <div className="sheet-layout-row">
        <div className="sheet-setting" role="group" aria-label={t("Columns")}><span>{t("Columns")}</span>
          <div className="sheet-column-options">{[1,2,3,4,5,6].map(n=>
            <button key={n} type="button" aria-pressed={columns===n} onClick={()=>patch({columns:n})}>{n}</button>)}</div>
        </div>
        <SheetStepper label={t("Font size")} dimension="fontSizePt" value={fontSizePt} unit="pt" onChange={n=>patch({fontSizePt:n})}/>
      </div>
      <div className="sheet-layout-row">
        <SheetStepper label={t("Page margins")} dimension="marginMm" value={marginMm} unit="mm" onChange={n=>patch({marginMm:n})}/>
        <SheetStepper label={t("Line spacing")} dimension="lineSpacing" value={lineSpacing} onChange={n=>patch({lineSpacing:n})}/>
        <label className="sheet-print-limit">{t("Print pages")}<select value={pageLimit} onChange={e=>patch({pageLimit:Number(e.target.value)})}>
          <option value={0}>{t("Unlimited (keep text size)")}</option>
          {[1,2,3,4].map(n=><option key={n} value={n}>{n===1 ? t("Fit 1 page") : t("Fit {n} pages",{n})}</option>)}
        </select></label>
      </div>
    </div>
    </div>
    <div ref={panel} className="sheet-panels">
      {!showPaper && picking && <section className="sheet-pick">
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
      {(showPaper || !picking) && busy && <div className="studio-wait-bar">
        <WorkStatus startedAt={bgJob?.startedAt}>{progress || t("Preparing cheat sheet…")}</WorkStatus>
        <button type="button" className="studio-cancel-btn" onClick={()=>onCancelBg?.(course.id)}>{t("Cancel")}</button>
      </div>}
      {editing && <EntryEditor row={editing} save={save} cancel={()=>setEditing(null)} move={move} remove={remove}
        source={sourceLink(editing)} index={editableIds.current.indexOf(editing.id)} count={editableIds.current.length}/>}
      {notice && <p role="status">{notice}</p>}
      {undo && <button className="link" disabled={locked} onClick={restore}>
        <Undo2 size={15}/>{t("Undo removal")}</button>}
    </div>
    {!!ordered.length && <SheetPrint snapshot={snapshot} editable={!showPaper && !locked} onMark={mark}
      onEdit={(id,ids)=>{const row=ordered.find(item=>item.id===id);if (row) begin(row,ids);}}/>}
  </div>;
}
