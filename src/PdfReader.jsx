import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {getDocument, GlobalWorkerOptions, TextLayer} from "pdfjs-dist";
import workerSource from "pdfjs-dist/build/pdf.worker.min.mjs?raw";
import {resolveHighlights, highlightSegments} from "./highlights";

// The preview can be opened directly from Finder, with no CDN or web server.
GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerSource], {type: "text/javascript"}));
const assets = import.meta.glob("../node_modules/pdfjs-dist/{cmaps/*.bcmap,standard_fonts/*.{pfb,ttf},wasm/*.wasm}", {
  eager: true, query: "?url&inline", import: "default",
});
export class PdfAssets {
  async fetch({kind, filename}) {
    const folder = {cMapUrl: "cmaps", standardFontDataUrl: "standard_fonts", wasmUrl: "wasm"}[kind];
    const url = assets[`../node_modules/pdfjs-dist/${folder}/${filename}`];
    if (!url) throw new Error(`Missing PDF resource: ${filename}`);
    return new Uint8Array(await (await fetch(url)).arrayBuffer());
  }
}

function paintMarks(layer, highlights, choicesById, t) {
  for (const mark of layer.querySelectorAll("mark")) mark.replaceWith(mark.textContent);
  layer.normalize();
  const ranges = resolveHighlights(layer.textContent, highlights);
  if (!ranges.length) return;
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let start = 0;
  for (const node of nodes) {
    const end = start + node.length;
    const parts = highlightSegments(node.data, start, ranges, choicesById);
    if (parts.some((part) => part.ids.length)) {
      const fragment = document.createDocumentFragment();
      for (const part of parts) {
        if (part.ids.length) {
          const mark = document.createElement("mark");
          mark.dataset.highlightIds = JSON.stringify(part.ids);
          mark.tabIndex = 0;
          mark.setAttribute("aria-haspopup", "dialog");
          if (part.annotation) {
            mark.dataset.annotation = part.annotation;
            mark.setAttribute("aria-label", t("Passage with a note") + " · " + part.text);
          }
          mark.textContent = part.text;
          if (part.count) {
            const anchor = document.createElement("i");
            anchor.className = "highlight-count-anchor";
            const button = document.createElement("button");
            button.type = "button";
            button.className = "highlight-count";
            button.dataset.count = part.count;
            button.setAttribute("aria-haspopup", "dialog");
            button.setAttribute("aria-label", t("View {count} highlights", {count: part.count}));
            anchor.append(button);
            mark.append(anchor);
          }
          fragment.append(mark);
        } else fragment.append(part.text);
      }
      node.replaceWith(fragment);
    }
    start = end;
  }
}

export function PdfReader({file, title = file.name, page, zoom, highlights, choicesById, onPages, onReady, onSelect, onHighlight, t}) {
  const host = useRef(null), stage = useRef(null), layer = useRef(null);
  const reportPages = useRef(onPages);
  reportPages.current = onPages;
  const ready = useRef(onReady);
  ready.current = onReady;
  const [pdf, setPdf] = useState(null), [width, setWidth] = useState(0);
  const [status, setStatus] = useState("loading"), [render, setRender] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.floor(host.current?.clientWidth || 0));
    const observer = new ResizeObserver(measure);
    observer.observe(host.current);
    measure();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let stopped = false, task;
    setPdf(null);
    setStatus("loading");
    (async () => {
      const data = new Uint8Array(await file.arrayBuffer());
      if (stopped) return;
      task = getDocument({data, useWorkerFetch: false, BinaryDataFactory: PdfAssets, useSystemFonts: true});
      const loaded = await task.promise;
      if (stopped) return;
      reportPages.current?.(loaded.numPages);
      setPdf(loaded);
    })().catch(() => {if (!stopped) setStatus("error");});
    return () => {stopped = true; task?.destroy().catch(() => {});};
  }, [file]);
  useEffect(() => {
    if (!pdf || !width) return;
    let cancelled = false, canvasJob, textJob;
    const surface = stage.current;
    layer.current = null;
    setStatus("loading");
    (async () => {
      const sheet = await pdf.getPage(Math.min(page, pdf.numPages));
      if (cancelled) return;
      const scale = width / sheet.getViewport({scale: 1}).width * zoom / 100;
      const viewport = sheet.getViewport({scale});
      const canvas = document.createElement("canvas"), text = document.createElement("div");
      text.className = "pdf-text";
      const density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(viewport.width * density);
      canvas.height = Math.ceil(viewport.height * density);
      surface.style.width = viewport.width + "px";
      surface.style.height = viewport.height + "px";
      surface.style.setProperty("--total-scale-factor", scale * viewport.userUnit);
      surface.replaceChildren(canvas, text);
      canvasJob = sheet.render({canvas, viewport, transform: [density, 0, 0, density, 0, 0]});
      textJob = new TextLayer({textContentSource: sheet.streamTextContent(), container: text, viewport});
      await Promise.all([canvasJob.promise, textJob.render()]);
      if (cancelled) return;
      layer.current = text;
      setStatus(text.textContent.trim() ? "ready" : "image");
      setRender((n) => n+1);
      ready.current?.();
    })().catch(() => {if (!cancelled) setStatus("error");});
    return () => {cancelled = true; canvasJob?.cancel(); textJob?.cancel();};
  }, [pdf, page, zoom, width]);
  useLayoutEffect(() => {
    if (layer.current && highlights) paintMarks(layer.current, highlights, choicesById, t);
  }, [highlights, choicesById, render, t]);
  const selectText = (event) => {
    if (layer.current) onSelect?.(event, layer.current);
  };
  return <div className="pdf-reader" ref={host}>
    <div className="pdf-sheet" ref={stage} aria-label={title} tabIndex={0}
      onMouseUp={selectText} onKeyUp={(e) => {if (e.key === "Shift" || e.key.startsWith("Arrow")) selectText(e);}}
      onClick={(e) => {
        const ids = e.target.closest("mark")?.dataset.highlightIds;
        if (ids && (e.target.closest(".highlight-count") || !window.getSelection()?.toString().trim())) onHighlight(JSON.parse(ids));
      }}
      onKeyDown={(e) => {
        const ids = e.target.closest("mark")?.dataset.highlightIds;
        if (ids && ["Enter", " "].includes(e.key)) {e.preventDefault(); onHighlight(JSON.parse(ids));}
      }} />
    {status === "loading" && <p role="status">{t("Loading page…")}</p>}
    {status === "error" && <p role="alert">{t("This PDF could not be opened. Check that the file is readable and unlocked.")}</p>}
    {status === "image" && <p role="status">{t("This page is an image. It has no selectable text.")}</p>}
  </div>;
}
