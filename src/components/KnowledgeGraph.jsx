import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  LocateFixed,
  Maximize2,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";

const masteryLabels = {
  unassessed: "Not assessed",
  practiced: "Practiced",
  established: "Understood",
  review: "Needs review",
};

const masteryRing = {
  established: "#2f7a5c",
  practiced: "#4c6694",
  review: "#c88722",
  unassessed: "#94a3b8",
};

function hashNumber(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function truncate(text, max = 18) {
  const s = String(text || "").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function computeLayout(nodes, edges) {
  const positions = new Map();
  const count = nodes.length;
  if (!count) return positions;

  const docs = nodes.filter((n) => n.kind === "document");
  const concepts = nodes.filter((n) => n.kind === "knowledge");
  const chats = nodes.filter((n) => n.kind === "conversation");

  // Deterministic concentric/semantic initial placement
  const placeRing = (list, rx, ry, angleOffset) => {
    list.forEach((node, idx) => {
      const angle = angleOffset + (idx / Math.max(1, list.length)) * Math.PI * 2;
      const jitter = (hashNumber(node.id) - 0.5) * 28;
      positions.set(node.id, {
        x: Math.cos(angle) * rx + jitter,
        y: Math.sin(angle) * ry + jitter,
        vx: 0,
        vy: 0,
      });
    });
  };

  if (concepts.length === 1) {
    positions.set(concepts[0].id, { x: 0, y: 0, vx: 0, vy: 0 });
  } else {
    const rx = Math.min(460, 150 + concepts.length * 18);
    const ry = Math.min(240, 88 + concepts.length * 9);
    placeRing(concepts, rx, ry, -Math.PI / 2);
  }
  placeRing(docs, Math.min(340, 160 + docs.length * 24), Math.min(180, 90 + docs.length * 14), Math.PI * 0.9);
  placeRing(chats, Math.min(420, 210 + chats.length * 24), Math.min(220, 120 + chats.length * 14), -Math.PI * 0.1);

  const ids = nodes.map((n) => n.id);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const idealLink = count > 18 ? 155 : 175;
  const repulsion = count > 20 ? 18000 : 22000;

  for (let step = 0; step < 150; step++) {
    const cooling = Math.max(0.06, 1 - step / 160);
    // Pairwise repulsion + label box collision avoidance
    for (let i = 0; i < ids.length; i++) {
      const a = positions.get(ids[i]);
      const nodeA = byId.get(ids[i]);
      for (let j = i + 1; j < ids.length; j++) {
        const b = positions.get(ids[j]);
        const nodeB = byId.get(ids[j]);
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 1) {
          dx = (hashNumber(ids[i] + ids[j]) - 0.5) * 4 || 1;
          dy = (hashNumber(ids[j] + ids[i]) - 0.5) * 4 || 1;
          distSq = dx * dx + dy * dy;
        }
        const dist = Math.sqrt(distSq);
        const minDist = nodeA.kind === "knowledge" && nodeB.kind === "knowledge" ? 138 : 128;
        let force = repulsion / distSq;
        if (dist < minDist) force += (minDist - dist) * 0.9;
        const fx = (dx / dist) * force * cooling * 1.18;
        const fy = (dy / dist) * force * cooling * 0.86;
        a.vx -= fx;
        a.vy -= fy;
        b.vx += fx;
        b.vy += fy;
      }
    }

    // Spring attraction along edges
    for (const edge of edges) {
      const a = positions.get(edge.source);
      const b = positions.get(edge.target);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = edge.kind === "related" ? idealLink * 0.92 : edge.kind === "chat-tree" ? idealLink * 0.78 : idealLink;
      const strength = edge.kind === "related" ? 0.055 : edge.kind === "chat-tree" ? 0.065 : 0.045;
      const pull = (dist - targetLen) * strength * cooling;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    // Elliptical widescreen gravity so graphs naturally fill wide canvases
    for (const id of ids) {
      const p = positions.get(id);
      const n = byId.get(id);
      const gx = n.kind === "knowledge" ? 0.011 : 0.008;
      const gy = n.kind === "knowledge" ? 0.032 : 0.022;
      p.vx = (p.vx - p.x * gx * cooling) * 0.72;
      p.vy = (p.vy - p.y * gy * cooling) * 0.72;
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (speed > 26) {
        p.vx = (p.vx / speed) * 26;
        p.vy = (p.vy / speed) * 26;
      }
      p.x += p.vx;
      p.y += p.vy;
    }
  }

  // Re-center around origin
  let sumX = 0;
  let sumY = 0;
  for (const p of positions.values()) {
    sumX += p.x;
    sumY += p.y;
  }
  const cx = sumX / count;
  const cy = sumY / count;
  const finalPositions = new Map();
  for (const [id, p] of positions) {
    finalPositions.set(id, { x: Math.round(p.x - cx), y: Math.round(p.y - cy) });
  }
  return finalPositions;
}

function edgeCurve(a, b, index) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  const bend = Math.min(28, dist * 0.12) * (index % 2 === 0 ? 1 : -1);
  const mx = (a.x + b.x) / 2 - (dy / dist) * bend;
  const my = (a.y + b.y) / 2 + (dx / dist) * bend;
  return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
}

export function KnowledgeGraph({
  knowledge,
  documents,
  chats,
  masteryById,
  display,
  t,
  onOpenKnowledge,
  onOpenDocument,
  onOpenChat,
  onAskKnowledge,
}) {
  const svgRef = useRef(null);
  const [showDocs, setShowDocs] = useState(true);
  const [showChats, setShowChats] = useState(true);
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [overrides, setOverrides] = useState(() => new Map());
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef(null);

  const graph = useMemo(() => {
    const docById = new Map(documents.map((d) => [d.id, d]));
    const chatById = new Map(chats.map((c) => [c.id, c]));
    const knowledgeById = new Map(knowledge.map((k) => [k.id, k]));

    const nodes = [];
    const edges = [];
    const seenDocs = new Set();
    const seenChats = new Set();
    const seenEdges = new Set();

    const addEdge = (source, target, kind) => {
      const key = source < target ? `${source}|${target}|${kind}` : `${target}|${source}|${kind}`;
      if (seenEdges.has(key)) return;
      seenEdges.add(key);
      edges.push({ id: key, source, target, kind });
    };

    const ensureDocNode = (doc) => {
      if (!doc || !showDocs) return null;
      const dNodeId = "d:" + doc.id;
      if (!seenDocs.has(dNodeId)) {
        seenDocs.add(dNodeId);
        nodes.push({
          id: dNodeId,
          kind: "document",
          rawId: doc.id,
          item: doc,
          label: doc.name,
          docType: doc.type,
          degree: 0,
        });
      }
      return dNodeId;
    };

    const ensureChatNode = (chat) => {
      if (!chat || !showChats) return null;
      const cNodeId = "c:" + chat.id;
      if (!seenChats.has(cNodeId)) {
        seenChats.add(cNodeId);
        nodes.push({
          id: cNodeId,
          kind: "conversation",
          rawId: chat.id,
          item: chat,
          label: display(chat, "title"),
          degree: 0,
        });
      }
      return cNodeId;
    };

    const rootDocOfChat = (chat) => {
      const visited = new Set();
      let cur = chat;
      while (cur && !visited.has(cur.id)) {
        visited.add(cur.id);
        if (cur.doc && docById.has(cur.doc)) return docById.get(cur.doc);
        cur = cur.parent ? chatById.get(cur.parent) : null;
      }
      return null;
    };

    for (const k of knowledge) {
      const kNodeId = "k:" + k.id;
      nodes.push({
        id: kNodeId,
        kind: "knowledge",
        rawId: k.id,
        item: k,
        label: display(k, "name"),
        description: display(k, "description"),
        mastery: masteryById?.get(k.id)?.status || "unassessed",
        degree: 0,
      });

      if (showDocs) {
        for (const docId of k.docs || []) {
          const dNodeId = ensureDocNode(docById.get(docId));
          if (dNodeId) addEdge(kNodeId, dNodeId, "doc");
        }
      }

      if (showChats) {
        for (const chatId of k.chats || []) {
          const cNodeId = ensureChatNode(chatById.get(chatId));
          if (cNodeId) addEdge(kNodeId, cNodeId, "chat");
        }
      }

      for (const relId of k.related || []) {
        if (knowledgeById.has(relId) && relId !== k.id) {
          addEdge(kNodeId, "k:" + relId, "related");
        }
      }
    }

    // Include course conversations anchored to displayed documents and their parent/child branches,
    // and connect Document <-> Conversation (including child/grandchild chats) and Parent <-> Child conversations.
    if (showChats) {
      let expanded = true;
      while (expanded) {
        expanded = false;
        for (const chat of chats) {
          const cNodeId = "c:" + chat.id;
          const doc = rootDocOfChat(chat);
          const docVisible = doc && seenDocs.has("d:" + doc.id);
          const parentVisible = chat.parent && seenChats.has("c:" + chat.parent);
          const hasVisibleChild = !seenChats.has(cNodeId) && chats.some((child) => child.parent === chat.id && seenChats.has("c:" + child.id));
          if (!seenChats.has(cNodeId) && (docVisible || parentVisible || hasVisibleChild)) {
            ensureChatNode(chat);
            expanded = true;
          }
        }
      }

      for (const chat of chats) {
        const cNodeId = "c:" + chat.id;
        if (!seenChats.has(cNodeId)) continue;
        if (chat.parent && seenChats.has("c:" + chat.parent)) {
          addEdge("c:" + chat.parent, cNodeId, "chat-tree");
        }
        if (showDocs) {
          const doc = rootDocOfChat(chat);
          if (doc) {
            const dNodeId = ensureDocNode(doc);
            if (dNodeId) addEdge(dNodeId, cNodeId, "doc-chat");
          }
        }
      }
    }

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const neighbors = new Map(nodes.map((n) => [n.id, new Set([n.id])]));
    for (const edge of edges) {
      nodeMap.get(edge.source).degree += 1;
      nodeMap.get(edge.target).degree += 1;
      neighbors.get(edge.source).add(edge.target);
      neighbors.get(edge.target).add(edge.source);
    }

    return { nodes, edges, nodeMap, neighbors };
  }, [knowledge, documents, chats, masteryById, display, showDocs, showChats]);

  const basePositions = useMemo(() => computeLayout(graph.nodes, graph.edges), [graph]);

  const getPos = (id) => overrides.get(id) || basePositions.get(id) || { x: 0, y: 0 };

  const fitView = () => {
    const svg = svgRef.current;
    if (!svg || !graph.nodes.length) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of graph.nodes) {
      const p = overrides.get(n.id) || basePositions.get(n.id) || { x: 0, y: 0 };
      minX = Math.min(minX, p.x - 76);
      maxX = Math.max(maxX, p.x + 76);
      minY = Math.min(minY, p.y - 46);
      maxY = Math.max(maxY, p.y + 46);
    }
    const contentW = Math.max(240, maxX - minX);
    const contentH = Math.max(180, maxY - minY);
    const fitScale = Math.min((rect.width - 44) / contentW, (rect.height - 84) / contentH);
    const scale = Math.max(0.68, Math.min(1.22, fitScale));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setView({
      x: rect.width / 2 - cx * scale,
      y: rect.height / 2 - cy * scale,
      scale,
    });
  };

  useEffect(() => {
    setOverrides(new Map());
    if (selectedId && !graph.nodeMap.has(selectedId)) setSelectedId(null);
  }, [graph]);

  useEffect(() => {
    const svg = svgRef.current;
    const raf = requestAnimationFrame(fitView);
    if (!svg) return () => cancelAnimationFrame(raf);
    let timer;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(fitView, 60);
    });
    observer.observe(svg);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [graph, basePositions]);

  const activeFocus = hoveredId || selectedId;
  const activeNeighborhood = activeFocus ? graph.neighbors.get(activeFocus) : null;
  const selectedNode = selectedId ? graph.nodeMap.get(selectedId) : null;

  function startPan(event) {
    if (event.button !== 0 || event.target.closest("[data-graph-node]")) return;
    dragRef.current = {
      mode: "pan",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: view.x,
      originY: view.y,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function startNodeDrag(event, nodeId) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const pos = getPos(nodeId);
    dragRef.current = {
      mode: "node",
      nodeId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      nodeX: pos.x,
      nodeY: pos.y,
      moved: false,
    };
    svgRef.current?.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
    if (drag.mode === "pan") {
      setView((v) => ({ ...v, x: drag.originX + dx, y: drag.originY + dy }));
    } else if (drag.mode === "node" && drag.moved) {
      setOverrides((prev) => {
        const next = new Map(prev);
        next.set(drag.nodeId, {
          x: drag.nodeX + dx / view.scale,
          y: drag.nodeY + dy / view.scale,
        });
        return next;
      });
    }
  }

  function handlePointerUp(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved) {
      if (drag.mode === "node") setSelectedId(drag.nodeId);
      else if (drag.mode === "pan") setSelectedId(null);
    }
    dragRef.current = null;
  }

  function handleWheel(event) {
    event.preventDefault();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const factor = event.deltaY < 0 ? 1.1 : 0.91;
    setView((prev) => {
      const nextScale = Math.max(0.38, Math.min(2.2, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: mx - (mx - prev.x) * ratio,
        y: my - (my - prev.y) * ratio,
      };
    });
  }

  function zoomBy(factor) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setView((prev) => {
      const nextScale = Math.max(0.38, Math.min(2.2, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return { scale: nextScale, x: cx - (cx - prev.x) * ratio, y: cy - (cy - prev.y) * ratio };
    });
  }

  const docCount = graph.nodes.filter((n) => n.kind === "document").length;
  const chatCount = graph.nodes.filter((n) => n.kind === "conversation").length;

  function renderInspector() {
    if (!selectedNode) return null;
    if (selectedNode.kind === "knowledge") {
      const k = selectedNode.item;
      const linkedDocs = documents.filter((d) => k.docs?.includes(d.id));
      const linkedChats = chats.filter((c) => k.chats?.includes(c.id));
      const related = knowledge.filter((item) => k.related?.includes(item.id));
      return (
        <aside className="kg-inspector" aria-label={selectedNode.label}>
          <header className="kg-inspector-head">
            <div className="kg-inspector-eyebrow">
              <span className="kg-dot" data-kind="knowledge" />
              <span>{t("Knowledge")}</span>
              <span className="mastery-pill" data-status={selectedNode.mastery}>
                {t(masteryLabels[selectedNode.mastery])}
              </span>
            </div>
            <button type="button" className="icon-btn" aria-label={t("Close")} onClick={() => setSelectedId(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </header>
          <div className="kg-inspector-body">
            <h3>{selectedNode.label}</h3>
            {selectedNode.description && <p className="kg-inspector-desc">{selectedNode.description}</p>}
            {k.note && (
              <div className="kg-inspector-note">
                <strong>{t("Your notes")}</strong>
                <p>{k.note}</p>
              </div>
            )}
            {linkedDocs.length > 0 && (
              <div className="kg-inspector-group">
                <h4>{t("Source documents")}</h4>
                <div className="kg-inspector-links">
                  {linkedDocs.map((d) => (
                    <button key={d.id} type="button" className="kg-link-chip" data-kind="document" onClick={() => onOpenDocument(d.id)}>
                      <FileText size={14} aria-hidden="true" />
                      <span>{d.name}</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {linkedChats.length > 0 && (
              <div className="kg-inspector-group">
                <h4>{t("Conversations")}</h4>
                <div className="kg-inspector-links">
                  {linkedChats.map((c) => (
                    <button key={c.id} type="button" className="kg-link-chip" data-kind="conversation" onClick={() => onOpenChat(c.id)}>
                      <MessageCircle size={14} aria-hidden="true" />
                      <span>{display(c, "title")}</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {related.length > 0 && (
              <div className="kg-inspector-group">
                <h4>{t("Related concepts")}</h4>
                <div className="kg-inspector-tags">
                  {related.map((r) => (
                    <button key={r.id} type="button" className="kg-tag-btn" onClick={() => setSelectedId("k:" + r.id)}>
                      {display(r, "name")}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <footer className="kg-inspector-actions">
            <button type="button" className="btn" onClick={() => onOpenKnowledge(k.id)}>
              <Pencil size={15} aria-hidden="true" />
              {t("Edit")}
            </button>
            <button type="button" className="btn primary" onClick={() => onAskKnowledge(k)}>
              <Sparkles size={15} aria-hidden="true" />
              {t("Ask about this concept")}
            </button>
          </footer>
        </aside>
      );
    }

    if (selectedNode.kind === "document") {
      const d = selectedNode.item;
      const linkedConcepts = knowledge.filter((k) => k.docs?.includes(d.id));
      return (
        <aside className="kg-inspector" aria-label={selectedNode.label}>
          <header className="kg-inspector-head">
            <div className="kg-inspector-eyebrow">
              <span className="kg-dot" data-kind="document" />
              <span>{t("Source document")} · {d.type}</span>
            </div>
            <button type="button" className="icon-btn" aria-label={t("Close")} onClick={() => setSelectedId(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </header>
          <div className="kg-inspector-body">
            <h3>{d.name}</h3>
            {linkedConcepts.length > 0 && (
              <div className="kg-inspector-group">
                <h4>{t("Linked knowledge points")} ({linkedConcepts.length})</h4>
                <div className="kg-inspector-tags">
                  {linkedConcepts.map((k) => (
                    <button key={k.id} type="button" className="kg-tag-btn" onClick={() => setSelectedId("k:" + k.id)}>
                      <BookOpen size={12} aria-hidden="true" />
                      {display(k, "name")}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <footer className="kg-inspector-actions">
            <button type="button" className="btn primary" onClick={() => onOpenDocument(d.id)}>
              <FileText size={15} aria-hidden="true" />
              {t("Open source document")}
            </button>
          </footer>
        </aside>
      );
    }

    const chat = selectedNode.item;
    const linkedConcepts = knowledge.filter((k) => k.chats?.includes(chat.id));
    return (
      <aside className="kg-inspector" aria-label={selectedNode.label}>
        <header className="kg-inspector-head">
          <div className="kg-inspector-eyebrow">
            <span className="kg-dot" data-kind="conversation" />
            <span>{t("Conversations")}</span>
          </div>
          <button type="button" className="icon-btn" aria-label={t("Close")} onClick={() => setSelectedId(null)}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="kg-inspector-body">
          <h3>{selectedNode.label}</h3>
          {linkedConcepts.length > 0 && (
            <div className="kg-inspector-group">
              <h4>{t("Linked knowledge points")} ({linkedConcepts.length})</h4>
              <div className="kg-inspector-tags">
                {linkedConcepts.map((k) => (
                  <button key={k.id} type="button" className="kg-tag-btn" onClick={() => setSelectedId("k:" + k.id)}>
                    <BookOpen size={12} aria-hidden="true" />
                    {display(k, "name")}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <footer className="kg-inspector-actions">
          <button type="button" className="btn primary" onClick={() => onOpenChat(chat.id)}>
            <MessageCircle size={15} aria-hidden="true" />
            {t("Open conversation")}
          </button>
        </footer>
      </aside>
    );
  }

  return (
    <section className="kg-stage" aria-label={t("Knowledge graph")}>
      <div className="kg-legend">
        <span className="kg-legend-item is-active">
          <span className="kg-dot" data-kind="knowledge" />
          {t("Knowledge")} <b>{knowledge.length}</b>
        </span>
        <button
          type="button"
          className={"kg-legend-item" + (showDocs ? " is-active" : "")}
          aria-pressed={showDocs}
          onClick={() => setShowDocs((v) => !v)}
        >
          <span className="kg-dot" data-kind="document" />
          {t("Documents")} <b>{docCount}</b>
        </button>
        <button
          type="button"
          className={"kg-legend-item" + (showChats ? " is-active" : "")}
          aria-pressed={showChats}
          onClick={() => setShowChats((v) => !v)}
        >
          <span className="kg-dot" data-kind="conversation" />
          {t("Conversations")} <b>{chatCount}</b>
        </button>
      </div>

      <svg
        ref={svgRef}
        className="kg-canvas"
        onPointerDown={startPan}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          {/* Curved Bezier Edges */}
          <g className="kg-edges">
            {graph.edges.map((edge, index) => {
              const a = getPos(edge.source);
              const b = getPos(edge.target);
              const highlighted =
                activeNeighborhood &&
                activeNeighborhood.has(edge.source) &&
                activeNeighborhood.has(edge.target) &&
                (edge.source === activeFocus || edge.target === activeFocus);
              const dimmed = activeNeighborhood && !highlighted;
              return (
                <path
                  key={edge.id}
                  d={edgeCurve(a, b, index)}
                  className={
                    "kg-edge kg-edge-" +
                    edge.kind +
                    (highlighted ? " is-highlighted" : "") +
                    (dimmed ? " is-dimmed" : "")
                  }
                />
              );
            })}
          </g>

          {/* Interactive Nodes */}
          <g className="kg-nodes">
            {graph.nodes.map((node) => {
              const pos = getPos(node.id);
              const isSelected = selectedId === node.id;
              const isHovered = hoveredId === node.id;
              const isDimmed = activeNeighborhood && !activeNeighborhood.has(node.id);
              const radius = node.kind === "knowledge" ? Math.min(28, 19 + node.degree * 2.2) : 15;
              const label = truncate(node.label, node.kind === "knowledge" ? 16 : 18);

              return (
                <g
                  key={node.id}
                  data-graph-node="true"
                  className={
                    "kg-node kg-node-" +
                    node.kind +
                    (isSelected ? " is-selected" : "") +
                    (isHovered ? " is-hovered" : "") +
                    (isDimmed ? " is-dimmed" : "")
                  }
                  transform={`translate(${pos.x} ${pos.y})`}
                  tabIndex={0}
                  role="button"
                  aria-label={node.label}
                  onPointerEnter={() => setHoveredId(node.id)}
                  onPointerLeave={() => setHoveredId((curr) => (curr === node.id ? null : curr))}
                  onPointerDown={(event) => startNodeDrag(event, node.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(node.id);
                    }
                  }}
                >
                  {node.kind === "knowledge" && (
                    <>
                      <circle className="kg-node-halo" r={radius + 7} />
                      <circle
                        className="kg-node-circle"
                        r={radius}
                        style={{ stroke: masteryRing[node.mastery] || masteryRing.unassessed }}
                      />
                      <circle className="kg-node-core" r={Math.max(5, radius * 0.32)} />
                      <text className="kg-label kg-label-knowledge" y={radius + 20} textAnchor="middle">
                        {label}
                      </text>
                    </>
                  )}
                  {node.kind === "document" && (
                    <>
                      <rect className="kg-doc-box" x={-64} y={-18} width={128} height={36} rx={11} />
                      <rect className="kg-doc-accent" x={-56} y={-9} width={18} height={18} rx={5} />
                      <text className="kg-doc-glyph" x={-47} y={4} textAnchor="middle">
                        {String(node.docType || "D").slice(0, 1)}
                      </text>
                      <text className="kg-label kg-label-doc" x={-30} y={4.5} textAnchor="start">
                        {truncate(node.label, 11)}
                      </text>
                    </>
                  )}
                  {node.kind === "conversation" && (
                    <>
                      <rect className="kg-chat-pill" x={-66} y={-16} width={132} height={32} rx={16} />
                      <circle className="kg-chat-dot" cx={-50} cy={0} r={4} />
                      <text className="kg-label kg-label-chat" x={-40} y={4.5} textAnchor="start">
                        {truncate(node.label, 12)}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {renderInspector()}

      <div className="kg-controls" role="group" aria-label={t("Graph controls")}>
        <button type="button" className="icon-btn" title={t("Zoom out")} aria-label={t("Zoom out")} onClick={() => zoomBy(0.84)}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <span className="kg-zoom-value">{Math.round(view.scale * 100)}%</span>
        <button type="button" className="icon-btn" title={t("Zoom in")} aria-label={t("Zoom in")} onClick={() => zoomBy(1.18)}>
          <Plus size={16} aria-hidden="true" />
        </button>
        <span className="control-divider" />
        <button type="button" className="icon-btn" title={t("Fit view")} aria-label={t("Fit view")} onClick={fitView}>
          <LocateFixed size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={t("Reset layout")}
          aria-label={t("Reset layout")}
          onClick={() => {
            setOverrides(new Map());
            requestAnimationFrame(fitView);
          }}
        >
          <RotateCcw size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
