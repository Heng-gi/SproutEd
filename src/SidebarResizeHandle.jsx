import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {useLanguage} from "./language";
import {workspaceZoom} from "./theme";

const defaultWidth = 232;
const widthKey = "ailearner-sidebar-width";
const treeHeightKey = "ailearner-reading-tree-height";
const recentHeightKey = "ailearner-recent-height";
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
    return () => { for (const query of breaks) query.removeEventListener("change", resized); };
  }, []);
  return layout === "drawer" ? [drawerOpen, setDrawerOpen] : [desktopOpen ?? (layout === "wide"), setDesktopOpen];
}

function ResizeHandle({orientation, value, min, max, onChange, onSave, onReset, ...props}) {
  const drag = useRef(null);
  const horizontal = orientation === "horizontal";
  const position = event => horizontal ? -event.clientY : event.clientX;

  function move(event) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const next = clamp(active.value + (position(event) - active.start) / active.zoom, min, max);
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

  return <div {...props} role="separator" tabIndex={0} aria-orientation={orientation}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
    onDoubleClick={onReset}
    onPointerDown={event => {
      if (event.button !== 0 || drag.current) return;
      drag.current = {pointer: event.pointerId, start: position(event), value, current: value, zoom: workspaceZoom()};
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={move} onPointerUp={event => { move(event); finish(event); }} onLostPointerCapture={finish}
    onKeyDown={event => {
      const target = {
        [horizontal ? "ArrowDown" : "ArrowLeft"]: value - 16,
        [horizontal ? "ArrowUp" : "ArrowRight"]: value + 16,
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
  return <ResizeHandle className="sidebar-resize" orientation="vertical" value={width} min={200} max={380}
    aria-label={t("Resize sidebar")} title={t("Drag to resize sidebar")} onChange={setWidth}
    onSave={size => saveSize(widthKey, size)} onReset={() => { setWidth(defaultWidth); saveSize(widthKey, null); }}/>;
}

export function SidebarSections({recent, folded, children}) {
  if (!recent) return children;
  return <SplitSidebar panel={recent} folded={folded}>{children}</SplitSidebar>;
}

function SplitSidebar({panel, folded, children}) {
  const {t} = useLanguage();
  const [preferred, setPreferred] = useState(() => readSize(recentHeightKey) ?? readSize(treeHeightKey));
  const [space, setSpace] = useState({available: 0, navigation: 0});
  const sections = useRef(null);
  const links = useRef(null);

  useLayoutEffect(() => {
    const container = sections.current;
    const navigation = links.current.firstElementChild;
    function measure() {
      const available = container.clientHeight - links.current.nextElementSibling.offsetHeight;
      const naturalHeight = navigation.offsetHeight;
      setSpace(previous => previous.available === available && previous.navigation === naturalHeight
        ? previous : {available, navigation: naturalHeight});
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(navigation);
    return () => observer.disconnect();
  }, []);

  const max = Math.max(0, space.available - 80);
  const min = Math.min(folded ? 46 : 96, max);
  const automatic = space.available - space.navigation;
  const height = clamp(folded ? automatic : preferred ?? automatic, min, max);
  return <div className="sidebar-sections" ref={sections} data-auto={preferred == null || undefined} style={{"--panel-height": height + "px"}}>
    <div className="sidebar-links" ref={links}>{children}</div>
    {folded ? <div className="tree-resize folded" /> : <ResizeHandle className="tree-resize" orientation="horizontal" value={height} min={min} max={max}
      aria-controls="rail-recent"
      aria-label={t("Resize recently opened")}
      title={t("Drag to resize recently opened. Double-click to reset.")}
      onChange={setPreferred} onSave={size => saveSize(recentHeightKey, size)}
      onReset={() => { setPreferred(null); saveSize(recentHeightKey, null); saveSize(treeHeightKey, null); }}/>}
    {panel}
  </div>;
}
