import React, {useEffect, useRef, useState} from "react";
import {ArrowUpRight, Download, Printer} from "lucide-react";
import {PageHeading} from "./PageHeading";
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

export function SheetPrint({snapshot, onBack}) {
  const {t} = useLanguage();
  const frame = useRef(null);
  const [pdf,setPdf] = useState(null);
  const [failed,setFailed] = useState(false);
  const [ready,setReady] = useState(false);

  // Generate once for this snapshot. Resizing, scrolling and printing never run layout again.
  useEffect(()=>{
    let active = true, url;
    async function prepare() {
      const fonts = await Promise.all([chinese,latin,symbols].map(fontBytes));
      if (!active) return;
      const file = await createSheetPdf(snapshot,fonts);
      if (!active) return;
      url = URL.createObjectURL(file);
      setPdf({file,url});
    }
    prepare().catch(()=>{if (active) setFailed(true);});
    return ()=>{
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  },[snapshot]);

  function printPdf() {
    if (!pdf) return;
    // Do not print the surrounding HTML, even when the browser blocks embedded printing.
    if (ready && frame.current?.contentWindow) {
      try {
        frame.current.contentWindow.print();
        return;
      } catch { /* Open the same PDF in its native viewer. */ }
    }
    window.open(pdf.url,"_blank","noopener");
  }
  useSheetPrintShortcut(printPdf,!!pdf);

  return <div className="page sheet-page sheet-preview">
    <PageHeading title={t("Print preview")}>
      <div className="sheet-actions">
        <button className="btn" onClick={onBack}>{t("Back to editing")}</button>
        {pdf && <>
          <a className="btn" href={pdf.url} target="_blank" rel="noopener"><ArrowUpRight size={16}/>{t("Open PDF")}</a>
          <a className="btn" href={pdf.url} download={snapshot.title+" - "+t("Cheat sheet")+".pdf"}><Download size={16}/>{t("Download PDF")}</a>
          <button className="btn primary" onClick={printPdf}><Printer size={17}/>{t("Print")}</button>
        </>}
      </div>
    </PageHeading>
    {failed ? <p role="alert">{t("Could not create the PDF. Return to editing and try again.")}</p> :
      !pdf ? <p role="status">{t("Preparing PDF…")}</p> :
      <div className="sheet-mat">
        <PdfReader continuous title={snapshot.title} file={pdf.file} zoom={100} t={t}/>
        {navigator.pdfViewerEnabled !== false &&
          <iframe ref={frame} className="sheet-print-frame" title={t("Print")} tabIndex={-1}
            aria-hidden="true" src={pdf.url} onLoad={()=>setReady(true)}/>}
      </div>}
  </div>;
}
