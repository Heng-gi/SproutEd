import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, MessageCircle, SquarePen } from "lucide-react";
import { useLanguage } from "../language";
import { workspaceZoom } from "../theme";

function previewText(text, max = 92) {
  const clean = String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > max ? clean.slice(0, max - 1) + "…" : clean;
}

export function MarginAnnotations({
  containerRef,
  marks,
  choicesById,
  onOpenChat,
  onOpenHighlight,
  visible,
}) {
  const { t, display } = useLanguage();
  const railRef = useRef(null);
  const cardRefs = useRef(new Map());
  const [positions, setPositions] = useState({});
  const [hoveredIds, setHoveredIds] = useState(null);

  // Build ordered margin items (each mark with at least one conversation or note)
  const items = useMemo(() => {
    if (!visible || !marks?.length) return [];
    const list = [];
    for (const mark of marks) {
      const choices = (choicesById?.get(mark.id) || []).filter((c) => c.chat);
      const hasNote = Boolean(mark.note?.trim());
      if (!choices.length && !hasNote) continue;
      list.push({
        id: mark.id,
        mark,
        chats: choices.map((c) => c.chat),
        hasNote,
        kind: choices.length && hasNote ? "combined" : hasNote ? "note" : "chat",
      });
    }
    return list;
  }, [visible, marks, choicesById]);

  // Sync hover state back onto <mark> elements in the document/conversation
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;
    const allMarks = container.querySelectorAll("mark.is-margin-hover");
    for (const el of allMarks) el.classList.remove("is-margin-hover");
    if (!hoveredIds) return;
    for (const el of container.querySelectorAll("mark[data-highlight-ids]")) {
      try {
        const ids = JSON.parse(el.dataset.highlightIds || "[]");
        if (ids.includes(hoveredIds)) el.classList.add("is-margin-hover");
      } catch {}
    }
    return () => {
      for (const el of container.querySelectorAll("mark.is-margin-hover")) {
        el.classList.remove("is-margin-hover");
      }
    };
  }, [hoveredIds, containerRef]);

  // Measure <mark> vertical positions inside container & resolve overlaps
  useLayoutEffect(() => {
    const container = containerRef?.current;
    const rail = railRef.current;
    if (!visible || !container || !rail || !items.length) return;

    let raf = 0;
    const compute = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!container.isConnected || !rail.isConnected) return;
        const zoom = workspaceZoom();
        const railRect = rail.getBoundingClientRect();
        const markTopById = new Map();

        for (const el of container.querySelectorAll("mark[data-highlight-ids]")) {
          try {
            const ids = JSON.parse(el.dataset.highlightIds || "[]");
            const top = Math.max(0, (el.getBoundingClientRect().top - railRect.top) / zoom);
            for (const id of ids) {
              if (!markTopById.has(id) || top < markTopById.get(id)) {
                markTopById.set(id, top);
              }
            }
          } catch {}
        }

        const measured = items.map((item, idx) => ({
          id: item.id,
          desired: markTopById.has(item.id) ? markTopById.get(item.id) : idx * 140,
          height: cardRefs.current.get(item.id)?.offsetHeight || 110,
        }));
        measured.sort((a, b) => a.desired - b.desired);

        const next = {};
        let cursor = 0;
        for (const entry of measured) {
          const top = Math.max(cursor, entry.desired);
          next[entry.id] = Math.round(top);
          cursor = top + entry.height + 14;
        }
        setPositions(next);
      });
    };

    compute();
    const resizeObserver = new ResizeObserver(compute);
    resizeObserver.observe(container);
    const mutationObserver = new MutationObserver(compute);
    mutationObserver.observe(container, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [visible, items, containerRef]);

  if (!visible || !items.length) return null;

  const totalHeight = items.reduce((max, item) => {
    const top = positions[item.id] ?? 0;
    const h = cardRefs.current.get(item.id)?.offsetHeight || 110;
    return Math.max(max, top + h + 24);
  }, 200);

  return (
    <aside
      ref={railRef}
      className="margin-notes-rail"
      aria-label={t("Margin notes")}
      style={{ minHeight: totalHeight + "px" }}
    >
      {items.map((item) => {
        const hasPosition = Object.hasOwn(positions, item.id);
        return (
          <article
            key={item.id}
            ref={(el) => {
              if (el) cardRefs.current.set(item.id, el);
              else cardRefs.current.delete(item.id);
            }}
            className={"margin-card margin-card-" + item.kind}
            style={hasPosition ? { top: positions[item.id] + "px" } : undefined}
            onPointerEnter={() => setHoveredIds(item.id)}
            onPointerLeave={() => setHoveredIds((curr) => (curr === item.id ? null : curr))}
          >
            <header className="margin-card-head">
              {item.chats.length > 0 ? (
                <>
                  <MessageCircle size={13} aria-hidden="true" />
                  <span>{t("Follow-ups on this passage")}</span>
                  {item.chats.length > 1 && <b>{item.chats.length}</b>}
                </>
              ) : (
                <>
                  <SquarePen size={13} aria-hidden="true" />
                  <span>{t("Note")}</span>
                </>
              )}
            </header>

            {item.hasNote && (
              <button
                type="button"
                className="margin-note-box"
                onClick={() => onOpenHighlight([item.id])}
              >
                <p>{item.mark.note}</p>
              </button>
            )}

            {item.chats.length > 0 && (
              <div className="margin-chat-list">
                {item.chats.map((chat) => {
                  const firstReply = chat.messages?.find((m) => m.role === "assistant")?.text;
                  return (
                    <button
                      key={chat.id}
                      type="button"
                      className="margin-chat-entry"
                      onClick={() => onOpenChat(chat, item.mark)}
                    >
                      <div className="margin-chat-title">
                        <strong>{display(chat, "title")}</strong>
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </div>
                      <span className="margin-chat-quote">「{previewText(item.mark.text, 56)}」</span>
                      {firstReply && <p className="margin-chat-reply">{previewText(firstReply, 88)}</p>}
                    </button>
                  );
                })}
              </div>
            )}
          </article>
        );
      })}
    </aside>
  );
}
