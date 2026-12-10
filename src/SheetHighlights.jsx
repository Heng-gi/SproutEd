import React, {useEffect, useState} from "react";
import {createPortal} from "react-dom";
import {Eraser,Highlighter} from "lucide-react";
import {useLanguage} from "./language";
import {workspaceZoom} from "./theme";
import {marksOf} from "./sheetMarks.js";
import {semanticSpans} from "./sheetSemantics.js";

function renderSemanticSlice(slice, offset, spans) {
  if (!spans.length) return slice;
  const end = offset + slice.length;
  const parts = [];
  let pos = offset;
  for (const span of spans) {
    if (span.end <= pos) continue;
    if (span.start >= end) break;
    const s = Math.max(pos, span.start);
    const e = Math.min(end, span.end);
    if (s > pos) parts.push(slice.slice(pos - offset, s - offset));
    parts.push(<span key={s} className={"sem-" + span.kind}>{slice.slice(s - offset, e - offset)}</span>);
    pos = e;
  }
  if (pos < end) parts.push(slice.slice(pos - offset));
  return parts.length === 1 ? parts[0] : parts;
}

export function MarkedText({row,field,show,interactive,onErase}) {
  const {t}=useLanguage();
  const text=row[field];
  const ranges=show ? marksOf(row)[field] : null;
  const spans=semanticSpans(text,field);
  if (!ranges?.length) return renderSemanticSlice(text,0,spans);
  const pieces=[];
  let from=0;
  for (const [start,end] of ranges) {
    const erase=()=>{
      if (window.getSelection()?.isCollapsed) onErase([{id:row.id,field,start,end}],true);
    };
    if (start > from) pieces.push(<React.Fragment key={"t"+from}>{renderSemanticSlice(text.slice(from,start),from,spans)}</React.Fragment>);
    pieces.push(<mark key={"m"+start} {...(interactive && {
      role:"button",tabIndex:0,title:t("Remove highlight"),onClick:erase,
      onKeyDown:e=>{if (e.key==="Enter" || e.key===" ") {e.preventDefault(); erase();}}
    })}>{renderSemanticSlice(text.slice(start,end),start,spans)}</mark>);
    from=end;
  }
  if (from < text.length) pieces.push(<React.Fragment key={"t"+from}>{renderSemanticSlice(text.slice(from),from,spans)}</React.Fragment>);
  return <>{pieces}</>;
}

function selectionParts(grid,range) {
  if (!grid.contains(range.commonAncestorContainer)) return [];
  const parts=[];
  for (const el of grid.querySelectorAll("[data-sheet-field]")) {
    if (!range.intersectsNode(el)) continue;
    const selected=range.cloneRange();
    if (!el.contains(range.startContainer)) selected.setStart(el,0);
    if (!el.contains(range.endContainer)) selected.setEnd(el,el.childNodes.length);
    const raw=selected.toString();
    if (!raw.trim()) continue;
    const prefix=document.createRange();
    prefix.selectNodeContents(el);
    prefix.setEnd(selected.startContainer,selected.startOffset);
    const start=Number(el.dataset.sheetOffset || 0) + prefix.toString().length + raw.length-raw.trimStart().length;
    const end=start+raw.trim().length;
    const marked=Array.from(el.querySelectorAll("[data-sheet-mark],mark")).some(mark=>selected.intersectsNode(mark));
    parts.push({id:el.closest("[data-row]").dataset.row,field:el.dataset.sheetField,start,end,marked});
  }
  return parts;
}

export function SheetHighlightMenu({grid,apply}) {
  const {t}=useLanguage();
  const [menu,setMenu]=useState(null);
  useEffect(()=>{
    function read() {
      const selection=window.getSelection();
      if (!grid.current || !selection?.rangeCount || selection.isCollapsed) return setMenu(null);
      const range=selection.getRangeAt(0);
      const parts=selectionParts(grid.current,range);
      if (!parts.length) return setMenu(null);
      const rect=range.getClientRects()[0] || range.getBoundingClientRect();
      const zoom=workspaceZoom();
      const x=(rect.left+rect.width/2)/zoom;
      const top=rect.top/zoom;
      const half=Math.min(150,innerWidth/zoom/2);
      setMenu({parts,style:{
        left:Math.max(half,Math.min(x,innerWidth/zoom-half)),
        top:top>60 ? top-54 : rect.bottom/zoom+6
      }});
    }
    function hide() { setMenu(null); }
    function escape(e) { if (e.key==="Escape") hide(); }
    document.addEventListener("selectionchange",read);
    document.addEventListener("keydown",escape);
    window.addEventListener("scroll",hide,true);
    window.addEventListener("resize",hide);
    return ()=>{
      document.removeEventListener("selectionchange",read);
      document.removeEventListener("keydown",escape);
      window.removeEventListener("scroll",hide,true);
      window.removeEventListener("resize",hide);
    };
  },[grid]);
  if (!menu) return null;
  return createPortal(<div className="sheet-mark-menu" style={menu.style} onMouseDown={e=>e.preventDefault()}>
    <button onClick={()=>apply(menu.parts,false)}><Highlighter size={16}/>{t("Highlight")}</button>
    {menu.parts.some(part=>part.marked) && <button onClick={()=>apply(menu.parts,true)}><Eraser size={16}/>{t("Remove highlight")}</button>}
  </div>,document.body);
}
