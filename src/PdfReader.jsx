import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, TextLayer } from "pdfjs-dist";
import workerSource from "pdfjs-dist/build/pdf.worker.min.mjs?raw";
import { resolveHighlights, highlightSegments } from "./highlights";
import { workspaceZoom } from "./theme";

function offsetTopInScrollContainer(container, target) {
  let top = 0;
  let node = target;
  while (node && node !== container) {
    top += node.offsetTop;
    node = node.offsetParent;
  }
  if (node === container) return top;
  const zoom = workspaceZoom();
  const cRect = container.getBoundingClientRect();
  const tRect = target.getBoundingClientRect();
  return container.scrollTop + (tRect.top - cRect.top) / zoom;
}

// The preview can be opened directly from Finder, with no CDN or web server.
GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
const assets = import.meta.glob("../node_modules/pdfjs-dist/{cmaps/*.bcmap,standard_fonts/*.{pfb,ttf},wasm/*.wasm}", {
  eager: true,
  query: "?url&inline",
  import: "default",
});
export class PdfAssets {
  async fetch({ kind, filename }) {
    const folder = { cMapUrl: "cmaps", standardFontDataUrl: "standard_fonts", wasmUrl: "wasm" }[kind];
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
            button.setAttribute("aria-label", t("View {count} highlights", { count: part.count }));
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

function PdfPageSlot({
  pdf,
  pageNum,
  totalPages,
  width,
  zoom,
  defaultAspect,
  active,
  highlights,
  choicesById,
  onSelect,
  onHighlight,
  onVisibleChange,
  pageOverlay,
  t,
}) {
  const wrapRef = useRef(null);
  const stageRef = useRef(null);
  const layerRef = useRef(null);
  const [inRange, setInRange] = useState(active);
  const [aspect, setAspect] = useState(defaultAspect);
  const [renderTick, setRenderTick] = useState(0);

  const pageWidth = Math.max(120, Math.round((width * zoom) / 100));
  const pageHeight = Math.max(80, Math.round(pageWidth * aspect));

  useEffect(() => {
    if (active) setInRange(true);
  }, [active]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const scrollRoot = el.closest(".reader-scroll");
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setInRange(entry.isIntersecting);
      },
      { root: scrollRoot || null, rootMargin: "900px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !onVisibleChange) return;
    const scrollRoot = el.closest(".reader-scroll");
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        onVisibleChange(pageNum, entry.isIntersecting ? entry.intersectionRatio : 0, entry.boundingClientRect.top);
      },
      { root: scrollRoot || null, threshold: [0, 0.15, 0.35, 0.6, 0.85, 1] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNum, onVisibleChange]);

  useEffect(() => {
    const surface = stageRef.current;
    if (!pdf || !width || !surface) return;
    if (!inRange) {
      layerRef.current = null;
      surface.replaceChildren();
      return;
    }
    let cancelled = false,
      canvasJob,
      textJob;
    layerRef.current = null;
    (async () => {
      const sheet = await pdf.getPage(pageNum);
      if (cancelled) return;
      const base = sheet.getViewport({ scale: 1 });
      const nextAspect = base.height / base.width;
      if (Math.abs(nextAspect - aspect) > 0.01) setAspect(nextAspect);
      const scale = (width / base.width) * (zoom / 100);
      const viewport = sheet.getViewport({ scale });
      const canvas = document.createElement("canvas");
      const text = document.createElement("div");
      text.className = "pdf-text";
      const density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(viewport.width * density);
      canvas.height = Math.ceil(viewport.height * density);
      surface.style.width = viewport.width + "px";
      surface.style.height = viewport.height + "px";
      surface.style.setProperty("--total-scale-factor", scale * viewport.userUnit);
      surface.replaceChildren(canvas, text);
      canvasJob = sheet.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
      textJob = new TextLayer({ textContentSource: sheet.streamTextContent(), container: text, viewport });
      await Promise.all([canvasJob.promise, textJob.render()]);
      if (cancelled) return;
      layerRef.current = text;
      setRenderTick((n) => n + 1);
    })().catch(() => {});
    return () => {
      cancelled = true;
      canvasJob?.cancel();
      textJob?.cancel();
    };
  }, [pdf, pageNum, zoom, width, inRange]);

  useLayoutEffect(() => {
    if (layerRef.current && highlights) paintMarks(layerRef.current, highlights, choicesById, t);
  }, [highlights, choicesById, renderTick, t]);

  const selectText = (event) => {
    if (layerRef.current) onSelect?.(event, layerRef.current, pageNum);
  };

  return (
    <div
      ref={wrapRef}
      className="pdf-page-slot"
      data-pdf-page={pageNum}
      style={{ width: pageWidth + "px" }}
    >
      <div
        className="pdf-sheet"
        ref={stageRef}
        style={{ width: pageWidth + "px", height: pageHeight + "px" }}
        aria-label={t("Page {page}", { page: pageNum })}
        tabIndex={0}
        onMouseUp={selectText}
        onKeyUp={(e) => {
          if (e.key === "Shift" || e.key.startsWith("Arrow")) selectText(e);
        }}
        onClick={(e) => {
          const ids = e.target.closest("mark")?.dataset.highlightIds;
          if (ids && (e.target.closest(".highlight-count") || !window.getSelection()?.toString().trim())) {
            onHighlight?.(JSON.parse(ids));
          }
        }}
        onKeyDown={(e) => {
          const ids = e.target.closest("mark")?.dataset.highlightIds;
          if (ids && ["Enter", " "].includes(e.key)) {
            e.preventDefault();
            onHighlight?.(JSON.parse(ids));
          }
        }}
      />
      {inRange && pageOverlay?.(pageNum)}
      {totalPages > 1 && <span className="pdf-page-badge">{pageNum} / {totalPages}</span>}
    </div>
  );
}

export function PdfReader({
  file,
  title = file.name,
  page,
  pageJump = 0,
  zoom,
  highlights,
  choicesById,
  continuous = false,
  pageOverlay,
  onPages,
  onPageChange,
  onReady,
  onSelect,
  onHighlight,
  t,
}) {
  const host = useRef(null),
    stage = useRef(null),
    layer = useRef(null);
  const reportPages = useRef(onPages);
  reportPages.current = onPages;
  const reportPageChange = useRef(onPageChange);
  reportPageChange.current = onPageChange;
  const ready = useRef(onReady);
  ready.current = onReady;

  const [pdf, setPdf] = useState(null),
    [width, setWidth] = useState(0),
    [defaultAspect, setDefaultAspect] = useState(0.75);
  const [status, setStatus] = useState("loading"),
    [render, setRender] = useState(0);

  const visibleRatios = useRef(new Map());
  const programmaticUntil = useRef(0);
  const swipeLock = useRef(0);
  const initialScrolled = useRef(false);
  const currentPageRef = useRef(page);
  currentPageRef.current = page;

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    // Observe the outer non-scrolling preview container when inside exercise previews
    // so vertical scrollbar toggling at 130-140% zoom never feeds back into width.
    const previewBox = el.closest(".exercise-source-preview");
    const target = previewBox || el;
    const measure = () => {
      const next = previewBox
        ? Math.max(180, Math.floor(previewBox.clientWidth - 36))
        : Math.floor(el.clientWidth || 0);
      setWidth((prev) => (prev && Math.abs(prev - next) <= 2 ? prev : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let stopped = false,
      task;
    setPdf(null);
    setStatus("loading");
    initialScrolled.current = false;
    visibleRatios.current.clear();
    (async () => {
      const data = new Uint8Array(await file.arrayBuffer());
      if (stopped) return;
      task = getDocument({ data, useWorkerFetch: false, BinaryDataFactory: PdfAssets, useSystemFonts: true });
      const loaded = await task.promise;
      if (stopped) return;
      const first = await loaded.getPage(1);
      if (stopped) return;
      const vp = first.getViewport({ scale: 1 });
      setDefaultAspect(vp.height / vp.width);
      reportPages.current?.(loaded.numPages);
      setPdf(loaded);
      if (continuous) setStatus("ready");
    })().catch(() => {
      if (!stopped) setStatus("error");
    });
    return () => {
      stopped = true;
      task?.destroy().catch(() => {});
    };
  }, [file, continuous]);

  // Continuous mode: jump cleanly to target page on initial load or explicit pageJump (citations / < > / input / outline)
  useEffect(() => {
    if (!continuous || !pdf || !width) return;
    const container = host.current?.closest(".reader-scroll");
    const targetPage = Math.max(1, Math.min(page || 1, pdf.numPages));
    const slot = host.current?.querySelector(`[data-pdf-page="${targetPage}"]`);
    if (!container || !slot) return;

    const shouldJump = !initialScrolled.current || pageJump > 0;
    if (!shouldJump) return;

    const isExplicitJump = initialScrolled.current && pageJump > 0;
    initialScrolled.current = true;
    visibleRatios.current.clear();
    programmaticUntil.current = Date.now() + 800;

    const alignToSlot = () => {
      const targetTop = Math.max(0, offsetTopInScrollContainer(container, slot) - 12);
      container.scrollTop = targetTop;
    };

    alignToSlot();
    // Re-align once on the next frame in case newly mounted page slots adjust layout height
    const raf = requestAnimationFrame(() => {
      alignToSlot();
      if (isExplicitJump) {
        const sheet = slot.querySelector(".pdf-sheet");
        sheet?.animate?.(
          [
            { boxShadow: "0 0 0 3px var(--brand)" },
            { boxShadow: "0 0 0 0 transparent" },
          ],
          { duration: 900, easing: "ease-out" },
        );
      }
    });
    ready.current?.();
    return () => cancelAnimationFrame(raf);
  }, [continuous, pdf, width, pageJump]);

  // Continuous mode: keyboard Left/Right & horizontal trackpad swipe for page flipping
  useEffect(() => {
    if (!continuous || !pdf) return;
    const container = host.current?.closest(".reader-scroll");
    if (!container) return;

    const stepPage = (delta) => {
      const next = Math.max(1, Math.min(pdf.numPages, (currentPageRef.current || 1) + delta));
      if (next === currentPageRef.current) return;
      reportPageChange.current?.(next, { jump: true });
    };

    const onKeyDown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest("input, textarea, select")) return;
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        stepPage(-1);
      } else if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        stepPage(1);
      }
    };

    const onWheel = (event) => {
      // Only interpret strong intentional horizontal swipes when viewport isn't horizontally scrollable
      const canScrollX = container.scrollWidth > container.clientWidth + 8;
      if (canScrollX) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.8 && Math.abs(event.deltaX) > 36) {
        const now = Date.now();
        if (now < swipeLock.current) return;
        swipeLock.current = now + 380;
        event.preventDefault();
        stepPage(event.deltaX > 0 ? 1 : -1);
      }
    };

    container.addEventListener("keydown", onKeyDown);
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      container.removeEventListener("keydown", onKeyDown);
      container.removeEventListener("wheel", onWheel);
    };
  }, [continuous, pdf]);

  const handleVisibleChange = useMemo(() => {
    return (pageNum, ratio, top) => {
      if (ratio > 0) visibleRatios.current.set(pageNum, { ratio, top });
      else visibleRatios.current.delete(pageNum);
      if (Date.now() < programmaticUntil.current) return;
      let bestPage = null;
      let bestScore = -Infinity;
      for (const [num, info] of visibleRatios.current) {
        // Favor higher visibility ratio, with slight tie-breaker toward upper page
        const score = info.ratio * 100 - Math.abs(info.top - 120) * 0.04;
        if (score > bestScore) {
          bestScore = score;
          bestPage = num;
        }
      }
      if (bestPage && bestPage !== currentPageRef.current) {
        reportPageChange.current?.(bestPage, { jump: false });
      }
    };
  }, []);

  // Single-page mode rendering (used by ExerciseSource compact previews)
  useEffect(() => {
    if (continuous || !pdf || !width) return;
    let cancelled = false,
      canvasJob,
      textJob;
    const surface = stage.current;
    layer.current = null;
    setStatus("loading");
    (async () => {
      const sheet = await pdf.getPage(Math.min(page, pdf.numPages));
      if (cancelled) return;
      const scale = (width / sheet.getViewport({ scale: 1 }).width) * (zoom / 100);
      const viewport = sheet.getViewport({ scale });
      const canvas = document.createElement("canvas"),
        text = document.createElement("div");
      text.className = "pdf-text";
      const density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(viewport.width * density);
      canvas.height = Math.ceil(viewport.height * density);
      surface.style.width = viewport.width + "px";
      surface.style.height = viewport.height + "px";
      surface.style.setProperty("--total-scale-factor", scale * viewport.userUnit);
      surface.replaceChildren(canvas, text);
      canvasJob = sheet.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
      textJob = new TextLayer({ textContentSource: sheet.streamTextContent(), container: text, viewport });
      await Promise.all([canvasJob.promise, textJob.render()]);
      if (cancelled) return;
      layer.current = text;
      setStatus(text.textContent.trim() ? "ready" : "image");
      setRender((n) => n + 1);
      ready.current?.();
    })().catch(() => {
      if (!cancelled) setStatus("error");
    });
    return () => {
      cancelled = true;
      canvasJob?.cancel();
      textJob?.cancel();
    };
  }, [continuous, pdf, page, zoom, width]);

  useLayoutEffect(() => {
    if (!continuous && layer.current && highlights) paintMarks(layer.current, highlights, choicesById, t);
  }, [continuous, highlights, choicesById, render, t]);

  const marksByPage = useMemo(() => {
    const map = new Map();
    if (!continuous || !highlights) return map;
    for (const h of highlights) {
      const p = h.page || 1;
      if (!map.has(p)) map.set(p, []);
      map.get(p).push(h);
    }
    return map;
  }, [continuous, highlights]);

  if (continuous) {
    const pageNumbers = pdf ? Array.from({ length: pdf.numPages }, (_, i) => i + 1) : [];
    return (
      <div className="pdf-reader pdf-reader-continuous" ref={host} aria-label={title}>
        {pdf && width > 0 && (
          <div className="pdf-pages">
            {pageNumbers.map((num) => (
              <PdfPageSlot
                key={num}
                pdf={pdf}
                pageNum={num}
                totalPages={pdf.numPages}
                width={width}
                zoom={zoom}
                defaultAspect={defaultAspect}
                active={Math.abs(num - (page || 1)) <= 2}
                highlights={marksByPage.get(num)}
                choicesById={choicesById}
                onSelect={onSelect}
                onHighlight={onHighlight}
                pageOverlay={pageOverlay}
                onVisibleChange={handleVisibleChange}
                t={t}
              />
            ))}
          </div>
        )}
        {status === "loading" && <p role="status">{t("Loading page…")}</p>}
        {status === "error" && (
          <p role="alert">{t("This PDF could not be opened. Check that the file is readable and unlocked.")}</p>
        )}
      </div>
    );
  }

  const selectText = (event) => {
    if (layer.current) onSelect?.(event, layer.current);
  };
  return (
    <div className="pdf-reader" ref={host}>
      <div
        className="pdf-sheet"
        ref={stage}
        aria-label={title}
        tabIndex={0}
        onMouseUp={selectText}
        onKeyUp={(e) => {
          if (e.key === "Shift" || e.key.startsWith("Arrow")) selectText(e);
        }}
        onClick={(e) => {
          const ids = e.target.closest("mark")?.dataset.highlightIds;
          if (ids && (e.target.closest(".highlight-count") || !window.getSelection()?.toString().trim()))
            onHighlight(JSON.parse(ids));
        }}
        onKeyDown={(e) => {
          const ids = e.target.closest("mark")?.dataset.highlightIds;
          if (ids && ["Enter", " "].includes(e.key)) {
            e.preventDefault();
            onHighlight(JSON.parse(ids));
          }
        }}
      />
      {status === "loading" && <p role="status">{t("Loading page…")}</p>}
      {status === "error" && (
        <p role="alert">{t("This PDF could not be opened. Check that the file is readable and unlocked.")}</p>
      )}
      {status === "image" && <p role="status">{t("This page is an image. It has no selectable text.")}</p>}
    </div>
  );
}
