import React, {useEffect, useRef, useState} from "react";
import {SquarePen} from "lucide-react";
import {useLanguage} from "./language";
import {workspaceZoom} from "./theme";

export function NotePreview({marks}) {
  const {t} = useLanguage();
  const [preview, show] = useState(null);
  const card = useRef(null);
  useEffect(() => {
    let timer;
    let active;
    const notes = new Map(marks.filter(mark => mark.note).map(mark => [mark.id, mark.note]));
    const clear = () => {
      clearTimeout(timer);
      active = null;
      show(null);
    };
    function enter(event) {
      if (card.current?.contains(event.target)) { clearTimeout(timer); return; }
      const mark = event.target.closest?.("mark[data-annotation]");
      if (!mark || event.pointerType === "touch" || event.buttons) return;
      clearTimeout(timer);
      active = mark;
      const rects = [...mark.getClientRects()];
      const rect = rects.find(r => event.clientY >= r.top && event.clientY <= r.bottom) || rects[0];
      if (!rect) return;
      const lines = JSON.parse(mark.dataset.highlightIds || "[]").map(id => notes.get(id)).filter(Boolean);
      if (!lines.length) return;
      timer = setTimeout(() => {
        if (!mark.isConnected || window.getSelection()?.toString().trim()) return;
        const zoom = workspaceZoom();
        const viewportWidth = innerWidth / zoom;
        const width = Math.min(268, viewportWidth - 20);
        const top = rect.top / zoom;
        show({lines, style:{width, left:Math.max(10, Math.min(rect.left / zoom, viewportWidth - width - 10)),
          ...(top > 154 ? {bottom:innerHeight / zoom - top + 5} : {top:rect.bottom / zoom + 5})}});
      }, event.type === "focusin" ? 0 : 220);
    }
    function leave(event) {
      if (!active || active.contains(event.relatedTarget) || card.current?.contains(event.relatedTarget)) return;
      clearTimeout(timer);
      timer = setTimeout(clear, 140);
    }
    function key(event) { if (event.key === "Escape") clear(); }
    function scroll(event) { if (!card.current?.contains(event.target)) clear(); }
    document.addEventListener("pointerover", enter);
    document.addEventListener("pointerout", leave);
    document.addEventListener("focusin", enter);
    document.addEventListener("focusout", leave);
    document.addEventListener("pointerdown", clear);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", clear);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerover", enter);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("focusin", enter);
      document.removeEventListener("focusout", leave);
      document.removeEventListener("pointerdown", clear);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", clear);
    };
  }, [marks]);
  return preview && <aside className="note-hover-card" ref={card} role="tooltip" style={preview.style}>
    <strong><SquarePen size={12} aria-hidden="true" />{t("Note")}</strong>
    {preview.lines.map((line,index) => <p key={index}>{line}</p>)}
  </aside>;
}
