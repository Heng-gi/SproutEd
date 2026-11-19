import React, {useRef} from "react";
import {useLanguage} from "./language";

const minimum = 200;
const maximum = 380;
const defaultWidth = 232;
const storageKey = "ailearner-sidebar-width";

const clampWidth = width => Math.max(minimum, Math.min(maximum, Math.round(width)));

export function readSidebarWidth() {
  try {
    const saved = Number(localStorage.getItem(storageKey));
    return saved > 0 ? clampWidth(saved) : defaultWidth;
  } catch {
    return defaultWidth;
  }
}

export function SidebarResizeHandle({width, setWidth}) {
  const {t} = useLanguage();
  const drag = useRef(null);

  function finish(nextWidth) {
    setWidth(nextWidth);
    try { localStorage.setItem(storageKey, String(nextWidth)); } catch {}
  }

  return <div className="sidebar-resize" role="separator" tabIndex={0} aria-orientation="vertical"
    aria-label={t("Resize sidebar")} aria-valuemin={minimum} aria-valuemax={maximum}
    aria-valuenow={width} title={t("Drag to resize sidebar")}
    onDoubleClick={() => finish(defaultWidth)}
    onPointerDown={event => {
      if (event.button !== 0) return;
      drag.current = {start: event.clientX, width, current: width};
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      drag.current.current = clampWidth(drag.current.width + event.clientX - drag.current.start);
      setWidth(drag.current.current);
    }}
    onLostPointerCapture={() => {
      if (drag.current) finish(drag.current.current);
      drag.current = null;
    }}
    onKeyDown={event => {
      const target = {ArrowLeft: width - 16, ArrowRight: width + 16, Home: minimum, End: maximum}[event.key];
      if (target === undefined) return;
      event.preventDefault();
      finish(clampWidth(target));
    }}
  />;
}
