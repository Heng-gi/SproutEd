import React, {useEffect, useRef, useState} from "react";
import {useLanguage} from "./language";
import {workspaceZoom} from "./theme";

const defaultWidth = 216;
const widthKey = "ailearner-sidebar-width";
const clamp = (value, min, max) => Math.max(min, Math.min(max, Math.round(value)));

function readSize(key) {
  try {
    const size = Number(localStorage.getItem(key));
    return Number.isFinite(size) && size > 0 ? size : null;
  } catch { return null; }
}

function saveSize(key, size) {
  try {
    if (size == null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(size));
  } catch {}
}

export function readSidebarWidth() {
  return clamp(readSize(widthKey) ?? defaultWidth, 200, 380);
}

function sidebarLayout() {
  if (matchMedia("(max-width: 760px)").matches) return "drawer";
  return matchMedia("(min-width: 1100px)").matches ? "wide" : "compact";
}

export function useSidebarExpansion() {
  const [layout, setLayout] = useState(sidebarLayout);
  const [desktopOpen, setDesktopOpen] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    const breaks = [matchMedia("(max-width: 760px)"), matchMedia("(min-width: 1100px)")];
    function resized() {
      setLayout(sidebarLayout());
      setDrawerOpen(false);
    }
    for (const query of breaks) query.addEventListener("change", resized);
    setLayout(sidebarLayout());
    return () => { for (const query of breaks) query.removeEventListener("change", resized); };
  }, []);
  return layout === "drawer" ? [drawerOpen, setDrawerOpen, true] : [desktopOpen ?? (layout === "wide"), setDesktopOpen, false];
}

function ResizeHandle({value, min, max, onChange, onSave, onReset, ...props}) {
  const drag = useRef(null);

  function move(event) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const next = clamp(active.value + (event.clientX - active.start) / active.zoom, min, max);
    if (next !== active.current) {
      active.current = next;
      onChange(next);
    }
  }
  function finish(event) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    if (active.current !== active.value) onSave(active.current);
    drag.current = null;
  }

  return <div {...props} role="separator" tabIndex={0} aria-orientation="vertical"
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
    onDoubleClick={onReset}
    onPointerDown={event => {
      if (event.button !== 0 || drag.current) return;
      drag.current = {pointer: event.pointerId, start: event.clientX, value, current: value, zoom: workspaceZoom()};
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={move} onPointerUp={event => { move(event); finish(event); }} onLostPointerCapture={finish}
    onKeyDown={event => {
      const target = {
        ArrowLeft: value - 16,
        ArrowRight: value + 16,
        Home: min, End: max,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      const next = clamp(target, min, max);
      onChange(next);
      onSave(next);
    }}
  />;
}

export function SidebarResizeHandle({width, setWidth}) {
  const {t} = useLanguage();
  return <ResizeHandle className="sidebar-resize" value={width} min={200} max={380}
    aria-label={t("Resize sidebar")} title={t("Drag to resize sidebar")} onChange={setWidth}
    onSave={size => saveSize(widthKey, size)} onReset={() => { setWidth(defaultWidth); saveSize(widthKey, null); }}/>;
}
