import React, {useEffect, useRef, useState} from "react";
import {ArrowUpRight} from "lucide-react";
import {PdfReader} from "./PdfReader";
import {ReaderControls} from "./ReaderControls";
import {useLanguage} from "./language";
import {isImageDocument, isPagedDocument} from "./studyContext";

export function ExerciseSource({file, type, page, name, zoom = 100, onPages}) {
  const {t} = useLanguage();
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file || !isImageDocument(type)) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, type]);
  if (isImageDocument(type)) return url && <img className="exercise-source-image" src={url} alt={name}
    style={onPages ? {width:zoom + "%", maxWidth:"none"} : undefined}/>;
  if (file && isPagedDocument(type)) return <PdfReader file={file} title={name} page={page || 1} zoom={zoom} onPages={onPages} t={t}/>;
  return null;
}

function SourcePreview({file, type, page, name, open, initialZoom = 80}) {
  const {t} = useLanguage();
  const [current, setCurrent] = useState(page || 1);
  const [zoom, setZoom] = useState(initialZoom);
  const [pages, setPages] = useState(0);
  const viewport = useRef(null);
  useEffect(() => { viewport.current?.scrollTo(0, 0); }, [current]);
  return <div className="exercise-source-preview">
    <div className="exercise-source-viewport" ref={viewport} tabIndex={0} role="region" aria-label={name}>
      <ExerciseSource file={file} type={type} name={name} page={current} zoom={zoom} onPages={setPages}/>
    </div>
    <ReaderControls compact page={Math.min(current, pages || current)} pages={pages} onPage={setCurrent}
      zoom={zoom} minZoom={40} onZoom={setZoom}>
      {open && <button className="icon-btn" type="button" onClick={() => open(current)}
        aria-label={t("Open source document")} title={t("Open source document")}><ArrowUpRight size={18}/></button>}
    </ReaderControls>
  </div>;
}

export function ExerciseSourceDisclosure({file, type, page, name}) {
  const {t} = useLanguage();
  const [open, setOpen] = useState(false);
  return <details className="exercise-source" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t("Source material")}{page && isPagedDocument(type) ? " · " + t("Page {current}", {current:page}) : ""}</summary>
    {open && <SourcePreview key={page} file={file} type={type} page={page} name={name}/>}
  </details>;
}

export function PracticeSource({doc, page, load, open}) {
  const {t} = useLanguage();
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const visual = isPagedDocument(doc.type) || isImageDocument(doc.type);
  useEffect(() => {
    if (!visual) return;
    const controller = new AbortController();
    Promise.resolve(load(doc, controller.signal)).then(result => {
      if (controller.signal.aborted) return;
      if (result) setFile(result);
      else setError("The original document file is missing.");
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [doc.id, visual]);
  return <aside className="practice-source" aria-label={t("Source material")}>
    <header className="practice-source-heading">
      <h2>{t("Source material")}</h2>
      <span title={doc.name}>{doc.name}</span>
    </header>
    {file && <SourcePreview file={file} name={doc.name} type={doc.type} page={page} initialZoom={open ? 100 : 70} open={open && (value => open(doc.id,value))}/>}
    {visual && !file && <div className="practice-source-status">
      <p role={error ? "alert" : "status"}>{t(error || "Preparing the document preview…")}</p>
      {error && open && <button className="icon-btn" type="button" onClick={() => open(doc.id, page)}
        aria-label={t("Open source document")} title={t("Open source document")}><ArrowUpRight size={18}/></button>}
    </div>}
    {!visual && <div className="exercise-source-preview">
      {doc.text && <pre className="exercise-source-text">{open ? doc.text : doc.text.slice(0, 16000)}</pre>}
      {open && <button className="icon-btn" type="button" onClick={() => open(doc.id, page)}
        aria-label={t("Open source document")} title={t("Open source document")}><ArrowUpRight size={18}/></button>}
    </div>}
  </aside>;
}
