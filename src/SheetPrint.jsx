import React, {useEffect, useRef, useState} from "react";
import {ArrowUpRight, Download, Printer} from "lucide-react";
import {SheetHighlightMenu} from "./SheetHighlights.jsx";
import {PdfReader} from "./PdfReader";
import {useLanguage} from "./language";
import {createSheetPdf} from "./sheetPdf.js";
import chinese from "@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff?inline";
import symbols from "@fontsource/noto-sans-sc/files/noto-sans-sc-90-400-normal.woff?inline";
import latin from "pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?inline";

async function fontBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Font unavailable");
  return new Uint8Array(await response.arrayBuffer());
}

let fontRequest;
function loadFonts() {
  if (!fontRequest) fontRequest = Promise.all([chinese,latin,symbols].map(fontBytes)).catch(error=>{
    fontRequest=undefined;
    throw error;
  });
  return fontRequest;
}

export function useSheetPrintShortcut(onPrint,enabled) {
  useEffect(()=>{
    if (!enabled) return;
    function shortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==="p") {
        event.preventDefault();
        onPrint();
      }
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[onPrint,enabled]);
}

function editableLine(line,erase) {
  const {offset,text,marks}=line;
  if (!marks.length) return text;
  const pieces=[];
  let previous=0;
  for (const [a,b] of marks) {
    const start=Math.max(0,a-offset),end=Math.min(text.length,b-offset);
    pieces.push(text.slice(previous,start));
    pieces.push(<tspan key={a} data-sheet-mark="" onClick={event=>{
      event.stopPropagation();
      if (window.getSelection()?.isCollapsed) erase(line.field,a,b);
    }}>{text.slice(start,end)}</tspan>);
    previous=end;
  }
  pieces.push(text.slice(previous));
  return pieces;
}

function SheetEditLayer({regions,width,height,onEdit,onMark,t}) {
  return <svg className="sheet-edit-layer" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
    {regions.map((part,i)=>
      <g key={i} data-row={part.id} role="button" tabIndex={0} aria-label={t("Edit entry")+" · "+part.title}
        onClick={()=>{if (window.getSelection()?.isCollapsed) onEdit(part.id);}}
        onKeyDown={e=>{if (e.key==="Enter" || e.key===" ") {e.preventDefault();onEdit(part.id);}}}>
        <rect className="sheet-edit-outline" x={part.x} y={part.y} width={part.width} height={part.height}/>
        {part.lines.map((line,j)=><text key={j} x={line.x} y={line.y} fontSize={line.size}
          textLength={line.width} lengthAdjust="spacingAndGlyphs" data-sheet-offset={line.offset} data-sheet-field={line.field}>
          {editableLine(line,(field,start,end)=>onMark([{id:part.id,field,start,end}],true))}
        </text>)}
      </g>)}
  </svg>;
}

export function SheetPrint({snapshot,editable,onEdit,onMark}) {
  const {t} = useLanguage();
  const frame = useRef(null);
  const grid = useRef(null);
  const [pdf,setPdf] = useState(null);
  const current = pdf?.snapshot===snapshot;
  const [failed,setFailed] = useState(null);
  const [readyUrl,setReadyUrl] = useState(null);

  useEffect(()=>{
    let active=true;
    async function prepare() {
      const fonts=await loadFonts();
      if (!active) return;
      let stats;
      const file=await createSheetPdf(snapshot,fonts,layout=>{stats=layout;});
      if (active) setPdf({file,url:URL.createObjectURL(file),snapshot,stats});
    }
    const timer=setTimeout(()=>prepare().catch(()=>{if (active) setFailed(snapshot);}),150);
    return ()=>{active=false;clearTimeout(timer);};
  },[snapshot]);
  useEffect(()=>()=>{if (pdf) URL.revokeObjectURL(pdf.url);},[pdf]);

  function printPdf() {
    if (!current) return;
    // Do not print the surrounding HTML, even when the browser blocks embedded printing.
    if (readyUrl===pdf.url && frame.current?.contentWindow) {
      try {
        frame.current.contentWindow.print();
        return;
      } catch { /* Open the same PDF in its native viewer. */ }
    }
    window.open(pdf.url,"_blank","noopener");
  }
  useSheetPrintShortcut(printPdf,true);

  const summary=current && t("Landscape A4 · {pages} page(s) · {shown} of {total} topics",
    {pages:pdf.stats.pages,shown:pdf.stats.included,total:pdf.stats.total});
  return <div className="sheet-preview">
    <div className="sheet-pdf-toolbar">
      <strong role="status">{summary || (failed===snapshot ? t("Could not create the PDF. Return to editing and try again.") : t("Preparing PDF…"))}</strong>
      <div className="sheet-actions">
        <a className="btn" aria-disabled={!current} href={current ? pdf.url : undefined} target="_blank" rel="noopener"><ArrowUpRight size={16}/>{t("Open PDF")}</a>
        <a className="btn" aria-disabled={!current} href={current ? pdf.url : undefined} download={snapshot.title+" - "+t("Cheat sheet")+".pdf"}><Download size={16}/>{t("Download PDF")}</a>
        <button className="btn primary" disabled={!current} onClick={printPdf}><Printer size={17}/>{t("Print")}</button>
      </div>
    </div>
    {pdf && <div ref={grid} className="sheet-mat" aria-busy={!current && failed!==snapshot}>
      <PdfReader continuous title={pdf.snapshot.title} file={pdf.file} zoom={100} t={t}
        pageOverlay={editable && current ? page=><SheetEditLayer regions={pdf.stats.editPages[page-1] || []}
          width={pdf.stats.width} height={pdf.stats.height} t={t} onMark={onMark} onEdit={id=>onEdit(id,pdf.stats.entryIds)}/> : undefined}/>
      {editable && current && <SheetHighlightMenu grid={grid} apply={onMark}/>}
      {navigator.pdfViewerEnabled !== false &&
        <iframe key={pdf.url} ref={frame} className="sheet-print-frame" title={t("Print")} tabIndex={-1}
          aria-hidden="true" src={pdf.url} onLoad={()=>setReadyUrl(pdf.url)}/>}
    </div>}
  </div>;
}
