import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {useLanguage} from "./language";
import {workspaceZoom} from "./theme";

const defaultWidth = 232;
const widthKey = "ailearner-sidebar-width";
const heightKey = "ailearner-reading-tree-height";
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

export function SidebarSections({tree, children}) {
  const {t} = useLanguage();
  const [preferred, setPreferred] = useState(() => readSize(heightKey));
  const [space, setSpace] = useState({available: 0, navigation: 0});
  const sections = useRef(null);
  const links = useRef(null);
  const hasTree = Boolean(tree);

  useLayoutEffect(() => {
    if (!hasTree) return;
    const container = sections.current;
    const navigation = links.current.firstElementChild;
    const separator = links.current.nextElementSibling;
    function measure() {
      const available = container.clientHeight - separator.offsetHeight;
      const naturalHeight = navigation.offsetHeight;
      setSpace(previous => previous.available === available && previous.navigation === naturalHeight
        ? previous : {available, navigation: naturalHeight});
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(navigation);
    return () => observer.disconnect();
  }, [hasTree]);

  if (!hasTree) return children;
  const max = Math.max(0, space.available - 80);
  const min = Math.min(96, max);
  const height = clamp(preferred ?? space.available - space.navigation, min, max);
  return <div className="sidebar-sections" ref={sections} style={{"--tree-height": height + "px"}}>
    <div className="sidebar-links" ref={links}>{children}</div>
    <ResizeHandle className="tree-resize" orientation="horizontal" value={height} min={min} max={max}
      aria-controls="reading-tree" aria-label={t("Resize conversation tree")} title={t("Drag to resize conversation tree. Double-click to reset.")}
      onChange={setPreferred} onSave={size => saveSize(heightKey, size)}
      onReset={() => { setPreferred(null); saveSize(heightKey, null); }}/>
    {tree}
  </div>;
}
