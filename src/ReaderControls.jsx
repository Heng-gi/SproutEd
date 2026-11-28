import React from "react";
import {ChevronLeft, ChevronRight, Minus, Plus} from "lucide-react";
import {useLanguage} from "./language";

export function ReaderControls({page, pages, onPage, zoom, onZoom, minZoom = 70, compact, children}) {
  const {t} = useLanguage();
  function button(Icon, label, action, disabled) {
    return <button type="button" className="icon-btn" disabled={disabled} onClick={action}
      aria-label={t(label)} title={t(label)}><Icon size={19} strokeWidth={1.7} aria-hidden="true"/></button>;
  }
  return <div className={"reader-controls" + (compact ? " reader-controls-inline" : "")}
    role="group" aria-label={t("Reading controls")}>
    {pages > 1 && <>
      {button(ChevronLeft, "Previous page", () => onPage(page - 1), page <= 1)}
      <label><input aria-label={t("Page number")} type="number" min={1} max={pages} value={page}
        onChange={event => onPage(Math.max(1, Math.min(pages, Number(event.target.value) || 1)))}/> / {pages}</label>
      {button(ChevronRight, "Next page", () => onPage(page + 1), page >= pages)}
      <span className="control-divider"/>
    </>}
    {button(Minus, "Zoom out", () => onZoom(Math.max(minZoom, zoom - 10)), zoom <= minZoom)}
    <span>{zoom}%</span>
    {button(Plus, "Zoom in", () => onZoom(Math.min(150, zoom + 10)), zoom >= 150)}
    {children}
  </div>;
}
