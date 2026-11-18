import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Combine,
  Copy,
  Database,
  Download,
  Ellipsis,
  FileText,
  Files,
  Folder,
  FolderInput,
  FolderPlus,
  GitBranch,
  GraduationCap,
  History,
  House,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  List,
  ListTree,
  LockKeyhole,
  Maximize2,
  MessageCircle,
  MessagesSquare,
  Minimize2,
  Minus,
  Network,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Play,
  Plus,
  Presentation,
  Quote,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  SquarePen,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  X,
} from "lucide-react";
const Icons = {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Combine,
  Copy,
  Database,
  Download,
  Ellipsis,
  FileText,
  Files,
  Folder,
  FolderInput,
  FolderPlus,
  GitBranch,
  GraduationCap,
  History,
  House,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  List,
  ListTree,
  LockKeyhole,
  Maximize2,
  MessageCircle,
  MessagesSquare,
  Minimize2,
  Minus,
  Network,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Play,
  Plus,
  Presentation,
  Quote,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  SquarePen,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  X,
};
import JSZip from "jszip";
import "@fontsource/geist/latin-400.css";
import "@fontsource/geist/latin-500.css";
import "@fontsource/geist/latin-600.css";
import { seed, uid, questions } from "./data";
import { HighlightedDocument } from "./HighlightedDocument";
import { captureTextAnchor, sameAnchor, highlightChoicesById, conversationSubtree } from "./highlights";
import { HighlightDetails } from "./HighlightDetails";
import { WorkspaceSearch } from "./WorkspaceSearch";
import { PdfReader } from "./PdfReader";
import { useLanguage } from "./language";
import brandLogo from "./assets/logo.svg?inline";
import {defaultThemeColor} from "./theme";
function I({ name = "Circle", size = 20 }) {
  const C = Icons[name] || Icons.Circle;
  return <C size={size} strokeWidth={1.7} aria-hidden="true" />;
}
function B({ children, icon, onClick, primary = false, ...p }) {
  return (
    <button
      className={"btn " + (primary ? "primary" : "")}
      onClick={onClick}
      {...p}
    >
      {icon && <I name={icon} size={18} />} {children}
    </button>
  );
}
function IB({ name, label, onClick, ...p }) {
  return (
    <button
      className="icon-btn"
      title={label}
      aria-label={label}
      onClick={onClick}
      {...p}
    >
      <I name={name} />
    </button>
  );
}
function Empty({ title, children }) {
  return (
    <div className="empty">
      <I name="BookOpen" size={32} />
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  );
}
function Dialog({ title, children, close }) {
  const {t: tr} = useLanguage();
  const r = useRef();
  useEffect(() => {
    const last = document.activeElement;
    const dialog = r.current;
    dialog.showModal();
    dialog.querySelector('input[type="search"]')?.focus();
    return () => { dialog.close(); last?.focus(); };
  }, []);
  return (
    <dialog
      ref={r}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === r.current && close()}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <IB name="X" label={tr("Close dialog")} onClick={close} />
      </div>
      {children}
    </dialog>
  );
}
function stored() {
  try {
    return (
      JSON.parse(localStorage.getItem("learning-v1")) || structuredClone(seed)
    );
  } catch {
    return structuredClone(seed);
  }
}
export function App() {
  const { t: tr, display, aliases, language, toggleLanguage } = useLanguage();
  const [db, setDb] = useState(stored),
    [route, setRoute] = useState(location.hash.slice(1) || "home"),
    [course, setCourse] = useState("parallel");
  const [expanded, setExpanded] = useState(false),
    [modal, M] = useState(null),
    [toast, T] = useState(""),
    [query, Q] = useState(""),
    [filter, F] = useState("All"),
    [folder, SFolder] = useState("All folders"),
    [grid, G] = useState(false);
  const [docId, D] = useState("mpi"),
    [chatId, rawC] = useState("chat-mpi"),
    [draft, SD] = useState(""),
    [refs, SR] = useState([]),
    [selection, SS] = useState(null),
    [history, H] = useState(false),
    [zoom, Z] = useState(100),
    [focus, SFocus] = useState("split"),
    [mobile, SM] = useState("document"),
    [busy, Busy] = useState(false);
  const [quick, SQuick] = useState([]),
    [quickDraft, SQD] = useState(""),
    [tab, ST] = useState("Find questions"),
    [session, PS] = useState(null),
    [answer, A] = useState(null),
    [checked, Check] = useState(false),
    [version, V] = useState(0),
    [undo, U] = useState(null),
    [uploadedFiles, setUploadedFiles] = useState({});
  const [sourceView, setSourceView] = useState(null);
  const [pendingChat, setPendingChat] = useState(null);
  const [motion, setMotion] = useState("");
  function C(id) {
    if (id !== chatId) {
      const target = db.chats.find((item) => item.id === id);
      const currentDepth = path(chat).length;
      const targetDepth = path(target).length;
      setMotion(targetDepth > currentDepth ? "deeper" : targetDepth < currentDepth ? "back" : "");
      setPendingChat(null);
      SD("");
      SR([]);
      SS(null);
    }
    rawC(id);
    setSourceView(null);
  }
  const timer = useRef(),
    split = useRef(),
    file = useRef(),
    mainRef = useRef();
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [route]);
  const c = db.courses.find((x) => x.id === course) || db.courses[0],
    docs = db.documents.filter(
      (x) => x.course === c.id && !x.trash && !x.archived,
    ),
    chats = db.chats.filter(
      (x) => x.course === c.id && !x.trash && !x.archived,
    ),
    ks = db.knowledge.filter((x) => x.course === c.id && !x.merged);
  const doc = db.documents.find((x) => x.id === docId),
    chat = (pendingChat && pendingChat.id === chatId ? pendingChat : null) ||
      db.chats.find((x) => x.id === chatId && !x.trash),
    parent = sourceView?.doc ? null : db.chats.find((x) => x.id === (sourceView?.chat || chat?.parent)),
    versions = db.summaries[c.id] || [],
    summary = versions[Math.min(version, versions.length - 1)];
  const documentMarks = useMemo(() => db.highlights.filter((h) =>
    h.doc === doc?.id && h.page === doc?.page && !h.chat), [db.highlights, doc?.id, doc?.page]);
  const highlightChoices = useMemo(() => highlightChoicesById(db.highlights, db.chats), [db.highlights, db.chats]);
  const themeColor = /^#[\da-f]{6}$/i.test(db.settings.accent) ? db.settings.accent : defaultThemeColor;
  const nav = [
    ["overview", "LayoutDashboard", "Overview"],
    ["documents", "Files", "Documents"],
    ["conversations", "MessagesSquare", "Conversations"],
    ["knowledge", "BookOpen", "Knowledge"],
    ["practice", "GraduationCap", "Practice"],
  ];
  function update(fn) {
    setDb((old) => {
      const n = structuredClone(old);
      fn(n);
      return n;
    });
  }
  function notify(s) {
    T(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => T(""), 4000);
  }
  function go(r) {
    if (r !== "workspace" && pendingChat) {
      C(pendingChat.parent || null);
    }
    location.hash = r;
    setRoute(r);
    Q("");
    F("All");
    SS(null);
    H(false);
  }
  useEffect(() => {
    const f = () => setRoute(location.hash.slice(1) || "home");
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    if (route !== "workspace" && pendingChat) {
      rawC(pendingChat.parent || null);
      setPendingChat(null);
      SD("");
      SR([]);
      SS(null);
    }
  }, [route, pendingChat]);
  useEffect(() => {
    try {
      localStorage.setItem("learning-v1", JSON.stringify(db));
    } catch {
      notify("Storage is full. Export your workspace to keep a backup.");
    }
  }, [db]);
  useEffect(() => {
    const m = matchMedia("(prefers-color-scheme: dark)");
    const f = () => {
      document.documentElement.dataset.theme =
        db.settings.theme === "system"
          ? m.matches
            ? "dark"
            : "light"
          : db.settings.theme;
      document.documentElement.style.setProperty(
        "--body-size",
        db.settings.fontSize + "px",
      );
      document.documentElement.style.setProperty("--accent", themeColor);
    };
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [db.settings.theme, db.settings.fontSize, themeColor]);
  useEffect(() => {
    const f = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        M({ type: "search" });
      }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  function switchCourse(id) {
    setCourse(id);
    V(0);
    SR([]);
    SD("");
    go("overview");
  }
  function openDoc(id, page) {
    M(null);
    const d = db.documents.find((x) => x.id === id && !x.trash);
    if (!d) {
      notify("Source unavailable. Restore it from Trash.");
      return;
    }
    D(id);
    setCourse(d.course);
    C(db.chats.find((x) => x.doc === id && !x.parent && !x.trash)?.id || null);
    if (page) update((s) => (s.documents.find((x) => x.id === id).page = page));
    SR([]);
    SD("");
    SFocus("split");
    SM("document");
    go("workspace");
  }
  function source(id, page) {
    const d = db.documents.find((x) => x.id === id && !x.trash);
    if (!d) return notify("Source unavailable");
    setSourceView({doc: id});
    D(id);
    update((s) => (s.documents.find((x) => x.id === id).page = page));
    SFocus("split");
    SM("document");
    notify(tr("Opened {name}, page {page}", {name: d.name, page}));
  }
  function openChat(id, t = db.chats.find((x) => x.id === id)) {
    if (!t) return;
    M(null);
    C(id);
    setCourse(t.course);
    D(t.doc);
    SD("");
    SR([]);
    SM("chat");
    SFocus("split");
    go("workspace");
  }
  function openHighlight(ids) {
    SS(null);
    M({type: "highlight", ids});
  }
  function openCitedChat(target, passage) {
    openChat(target.id, target);
    if (passage.chat && passage.chat !== target.id) setSourceView({chat: passage.chat});
    if (passage.doc) {
      D(passage.doc);
      if (!passage.chat) {
        setSourceView({doc: passage.doc});
        update((s) => {
          const record = s.documents.find((d) => d.id === passage.doc);
          if (record) record.page = passage.page || 1;
        });
      }
    }
  }
  function newChat(
    document = docId,
    parentId = null,
    title = tr("New conversation"),
  ) {
    D(document);
    const id = uid();
    update((s) =>
      s.chats.push({
        id,
        course: c.id,
        doc: document,
        parent: parentId,
        title,
        messages: [],
      }),
    );
    C(id);
    SD("");
    SR([]);
    SM("chat");
    go("workspace");
    return id;
  }
  function path(t) {
    const l = [],
      seen = new Set();
    while (t && !seen.has(t.id)) {
      l.unshift(t);
      seen.add(t.id);
      t = db.chats.find((x) => x.id === t.parent);
    }
    return l;
  }
  function select(e, origin, messageIndex, root = e.currentTarget) {
    if (e.target.closest("button,input,textarea")) return;
    const selection = window.getSelection();
    const anchor = captureTextAnchor(root, selection);
    if (!anchor) return SS(null);
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    const sourceChat = origin === "doc" ? null : db.chats.find((item) => item.id === origin);
    SS({
      ...anchor,
      doc: sourceChat ? sourceChat.doc : docId,
      page: doc?.page || 1,
      chat: origin === "doc" ? null : origin,
      messageIndex,
      left: Math.max(8, Math.min(rect.left, innerWidth - 330)),
      top: Math.max(90, rect.top - 55),
    });
  }
  function useSelection(action, sel = selection) {
    if (!sel) return;
    const old = db.highlights.find((h) => sameAnchor(h, sel));
    const id = old?.id || refs.find((r) => sameAnchor(r, sel))?.id || uid();
    const {left, top, chats: linkedChats, ...anchor} = sel;
    const ref = {...anchor, id};
    if (action === "highlight") {
      if (!old) update((s) => s.highlights.push({ ...ref, chats: [] }));
      SS(null);
      window.getSelection()?.removeAllRanges();
      return notify("Highlight saved");
    }
    if (action === "branch" || !chat) {
      const next = {
        id: uid(), course: c.id, doc: sel.doc,
        parent: action === "branch" ? sel.chat : null,
        title: sel.text.slice(0, 44), messages: [],
      };
      C(next.id);
      setPendingChat(next);
      setMotion(next.parent ? "deeper" : "");
      SR([ref]);
      SM("chat");
      SFocus("split");
      go("workspace");
    } else {
      SR((p) => p.some((r) => r.id === id) ? p : [...p, ref]);
      SM("chat");
    }
    SS(null);
    window.getSelection()?.removeAllRanges();
  }
  function send() {
    if (busy || (!draft.trim() && !refs.length)) return;
    const text = draft.trim() || tr("Explain the selected passages."),
      id = chat?.id || uid();
    const newConversation = pendingChat?.id === id ? pendingChat : {
      id, course: c.id, doc: docId, parent: null, title: text.slice(0, 48), messages: [],
    };
    if (!chat) C(id);
    update((s) => {
      let t = s.chats.find((x) => x.id === id);
      if (!t) {
        t = {...newConversation, messages: []};
        s.chats.push(t);
      }
      for (const ref of refs) {
        let h = s.highlights.find((item) => item.id === ref.id);
        if (!h) {
          h = {...ref, chats: []};
          s.highlights.push(h);
        }
        if (!h.chats.includes(id)) h.chats.push(id);
      }
      if (!t.messages.length) t.title = text.slice(0, 48);
      t.messages.push({ role: "user", text, refs });
    });
    setPendingChat(null);
    SD("");
    SR([]);
    Busy(true);
    setTimeout(() => {
      update((s) => {
        const t = s.chats.find((x) => x.id === id);
        if (t)
          t.messages.push({
            role: "assistant",
            text: "Let’s connect the idea to a concrete example.\n\nMPI_Alltoall sends a uniform number of elements to every destination. MPI_Alltoallv allows a different number for each destination.\n\nCounts describe the size of each block; displacements describe where the block begins. Try tracing four processes to see how the data moves.\n\nThis is a prepared prototype response, not a live AI answer.",
            sources: docId ? [{ doc: docId, page: doc?.page || 1 }] : [],
          });
      });
      Busy(false);
    }, 600);
  }
  function page(n) {
    update(
      (s) =>
        (s.documents.find((x) => x.id === docId).page = Math.min(
          doc.pages,
          Math.max(1, n),
        )),
    );
  }
  function upload(files) {
    const fs = [...files].filter((f) => /\.(pdf|ppt|pptx)$/i.test(f.name));
    if (!fs.length) return notify("Choose PDF, PPT, or PPTX files.");
    fs.forEach((f) => {
      const id = uid();
      if (/\.pdf$/i.test(f.name)) setUploadedFiles((files) => ({ ...files, [id]: f }));
      update((s) =>
        s.documents.unshift({
          id,
          course: c.id,
          name: f.name,
          originalName: f.name,
          bytes: f.size,
          type: f.name.split(".").pop().toUpperCase(),
          pages: null,
          page: 1,
          folder: "Uncategorized",
          opened: "Today",
          demo: false,
        }),
      );
    });
    M(null);
    notify("Files added to this course.");
  }
  function archive(kind, id) {
    update((s) => {
      s[kind].find((x) => x.id === id).archived = true;
      if (kind === "chats") {
        const ids = conversationSubtree(s.chats, [id]);
        s.chats.forEach((chat) => {if (ids.has(chat.id)) chat.archived = true;});
      }
    });
    M(null);
    notify("Archived. You can restore it in Archive & Trash.");
  }
  function remove(kind, id) {
    M({ type: "delete", kind, id });
  }
  function confirmRemove(include) {
    update((s) => {
      const { kind, id } = modal;
      s[kind].find((x) => x.id === id).trash = true;
      if (kind === "courses") {
        s.documents
          .filter((x) => x.course === id)
          .forEach((x) => (x.trash = true));
        s.chats.filter((x) => x.course === id).forEach((x) => (x.trash = true));
      }
      const roots = kind === "chats" ? [id] : kind === "documents" && include
        ? s.chats.filter((chat) => chat.doc === id).map((chat) => chat.id) : [];
      const ids = conversationSubtree(s.chats, roots);
      s.chats.forEach((x) => {
        if (ids.has(x.id)) x.trash = true;
      });
    });
    M(null);
    notify("Moved to Trash. Restore within 30 days.");
    if (route === "workspace") go("documents");
  }
  async function exportData() {
    const zip = new JSZip();
    zip.file("workspace.json", JSON.stringify(db, null, 2));
    zip.file(
      "README.txt",
      "Prototype export. Uploaded document binaries are not included.",
    );
    const blob = await zip.generateAsync({ type: "blob" }),
      a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "learning-workspace.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    notify("Workspace exported as ZIP + JSON");
  }
  const heading = (label, title, desc, action) => (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{label}</div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      {action}
    </div>
  );
  function folderName(name) {
    return ["All", "All folders", "Uncategorized", ...seed.folders].includes(name) ? tr(name) : name;
  }
  function docRows(items) {
    return items.length ? (
      <div className={grid ? "document-grid" : "document-list"}>
        {items.map((d) => (
          <div className="doc-row" key={d.id}>
            <button className="row-main" onClick={() => openDoc(d.id)}>
              <span className="file-icon">
                <I
                  name={d.type === "PDF" ? "FileText" : "Presentation"}
                  size={24}
                />
              </span>
              <div>
                <strong>{d.name}</strong>
                <span>
                  {d.type} · {d.pages ? d.pages + " " + tr(d.type === "PDF" ? "pages" : "slides") + " · " : ""}
                  {folderName(d.folder)}
                </span>
              </div>
            </button>
            <span className="doc-time">{tr(d.opened)}</span>
            <B
              icon="MessageCircle"
              aria-label={tr("Show related conversations") + " · " + d.name}
              onClick={() => M({ type: "doc-chats", id: d.id })}
            >
              {chats.filter((t) => t.doc === d.id).length}
            </B>
            <IB
              name="Ellipsis"
              label={tr("Options for {name}", {name: d.name})}
              onClick={() => M({ type: "doc-menu", id: d.id })}
            />
          </div>
        ))}
      </div>
    ) : (
      <Empty title={tr("No documents here")}>
        {tr("Try another filter, or add a document.")}
      </Empty>
    );
  }
  function chatRows(items, hierarchical = false) {
    function row(t) {
      return (
          <div className="list-row" key={t.id}>
            <button className="row-main" aria-current={hierarchical && chatId === t.id ? "page" : undefined} onClick={() => openChat(t.id)}>
              <I name={t.parent ? "GitBranch" : "MessageCircle"} />
              <div>
                <strong>{display(t, "title")}</strong>
                <span>
                  {db.documents.find((d) => d.id === t.doc)?.name ||
                    tr("Course Assistant")}
                  {t.parent ? tr(" · Branch") : ""}
                </span>
              </div>
            </button>
            <IB
              name="Ellipsis"
              label={tr("Options for {name}", {name: display(t, "title")})}
              onClick={() => M({ type: "chat-menu", id: t.id })}
            />
          </div>
      );
    }
    if (!hierarchical) return <div className="list">{items.map(row)}</div>;
    const children = new Map();
    const ids = new Set(items.map((t) => t.id));
    for (const t of items) {
      const parentId = ids.has(t.parent) ? t.parent : null;
      if (!children.has(parentId)) children.set(parentId, []);
      children.get(parentId).push(t);
    }
    function branch(t) {
      const sub = children.get(t.id);
      return <li key={t.id}>{row(t)}{sub && <ul>{sub.map(branch)}</ul>}</li>;
    }
    return <ul className="conversation-tree">{(children.get(null) || []).map(branch)}</ul>;
  }
  function messages(t) {
    return (
      <div className="messages">
        {!t.messages.length && (
          <Empty title={tr("Where would you like to begin?")}>
            {tr("Ask a question, or select a passage in your document.")}
          </Empty>
        )}
        {t.messages.map((m, i) => (
          <div className={"message " + m.role} key={i}>
            <div className="message-copy">
              {m.refs?.map((r, j) => (
                <blockquote key={j}>{r.text}</blockquote>
              ))}
              <HighlightedDocument as="div" className="message-body" choicesById={highlightChoices}
                highlights={db.highlights.filter((h) => h.chat === t.id &&
                  (h.messageIndex === i || (h.messageIndex == null &&
                    t.messages.findIndex((item) => item.text.includes(h.text)) === i)))}
                onOpenHighlight={openHighlight}
                onMouseUp={(e) => select(e, t.id, i)}
                onKeyUp={(e) => {if (e.key.startsWith("Arrow") || e.key === "Shift") select(e, t.id, i);}}>
              {m.text
                .split("\n\n")
                .map((p, j) =>
                  j === 0 && m.role === "assistant" ? (
                    <h3 key={j}>{p}</h3>
                  ) : (
                    <p key={j}>{p}</p>
                  ),
                )}
              </HighlightedDocument>
              {m.role === "assistant" && (
                <>
                  <div className="sources">
                    {m.sources?.map((s, j) => (
                      <button key={j} onClick={() => source(s.doc, s.page)}>
                        <I name="FileText" size={15} />
                        {db.documents.find((d) => d.id === s.doc)?.name ||
                          tr("Source unavailable")}{" "}
                        {tr("· page {page}", {page: s.page})}
                      </button>
                    ))}
                  </div>
                  <div className="message-tools">
                    <IB
                      name="Copy"
                      label={tr("Copy response")}
                      onClick={() =>
                        navigator.clipboard
                          ?.writeText(m.text)
                          .then(() => notify("Copied"))
                          .catch(() => notify("Copy unavailable"))
                      }
                    />
                    <button
                      className="quiet"
                      onClick={() =>
                        useSelection("branch", {
                          text: m.text.split("\n\n")[0].slice(0, 220),
                          start: 0,
                          end: Math.min(m.text.split("\n\n")[0].length, 220),
                          messageIndex: i,
                          doc: t.doc,
                          page: doc?.page || 1,
                          chat: t.id,
                        })
                      }
                    >
                      <I name="GitBranch" size={16} />
                      {tr("Explore a branch")}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }
  function paper() {
    if (!doc)
      return (
        <Empty title={tr("Sources alongside your thinking")}>
          {tr("Open a reference to read the document here.")}
        </Empty>
      );
    if (!doc.demo)
      return doc.type === "PDF" && uploadedFiles[doc.id] ? (
        <PdfReader key={doc.id} file={uploadedFiles[doc.id]} page={doc.page}
          zoom={zoom} highlights={documentMarks} choicesById={highlightChoices} t={tr}
          onPages={(count) => {
            if (doc.pages !== count) update((s) => {
              const record = s.documents.find((d) => d.id === doc.id);
              if (record) { record.pages = count; record.page = Math.min(record.page, count); }
            });
          }}
          onSelect={(e, layer) => select(e, "doc", undefined, layer)}
          onHighlight={openHighlight} />
      ) : (
        <Empty title={doc.name}>
          {doc.type === "PDF"
            ? tr("Reselect your file to preview it after a refresh.")
            : tr("PPT/PPTX rendering needs a conversion service. The file has been added to your document list.")}
          {doc.type === "PDF" && <label className="btn pdf-reselect">
            {tr("Choose the original PDF")}
            <input type="file" accept="application/pdf,.pdf" onChange={(e) => {
              const selected = e.target.files[0];
              if (!selected) return;
              if (selected.name !== (doc.originalName || doc.name) || (doc.bytes && selected.size !== doc.bytes)) {
                notify("Choose the same PDF to restore its annotations.");
                e.target.value = "";
                return;
              }
              setUploadedFiles((files) => ({...files, [doc.id]: selected}));
            }} />
          </label>}
        </Empty>
      );
    const mpi = ["mpi", "mpi2"].includes(doc.id);
    return (
      <HighlightedDocument
        highlights={documentMarks}
        choicesById={highlightChoices}
        onOpenHighlight={openHighlight}
        className="paper"
        style={{ fontSize: zoom / 100 + "em" }}
        onMouseUp={(e) => select(e, "doc")}
        onKeyUp={(e) => { if (e.key.startsWith("Arrow") || e.key === "Shift") select(e, "doc"); }}
      >
        <div className="paper-eyebrow">
          PARALLEL PROGRAMMING<span>{String(doc.page).padStart(2, "0")}</span>
        </div>
        <h1>
          {mpi
            ? "MPI collective communication"
            : doc.id === "sql"
              ? "Relational algebra"
              : doc.id === "slides"
                ? "Shared-memory programming"
                : "Threads and synchronization"}
        </h1>
        <p className="paper-subtitle">
          {mpi
            ? "All-to-all communication"
            : "Building a reliable mental model"}
        </p>
        <div className="paper-rule" />
        <p>
          {mpi
            ? "MPI provides collective communication operations that involve all processes in a communicator. These operations allow processes to coordinate their work and exchange data efficiently."
            : "Concurrent programs divide work into independent units. Correctness depends on how these units communicate, share state, and coordinate execution."}
        </p>
        <h2>
          {mpi
            ? "One pattern, two operations"
            : "Start with the execution model"}
        </h2>
        <p>
          {mpi
            ? "In an all-to-all exchange, each process sends data to every other process. The distinction is how much data each destination receives."
            : "First identify the shared state. Then consider which operations must be coordinated and which can proceed independently."}
        </p>
        <p>
          {mpi
            ? "Each process can send a different number of elements to each destination."
            : "Synchronization establishes the ordering that a correct program requires."}
        </p>
        {mpi && (
          <table>
            <thead>
              <tr>
                <th>Operation</th>
                <th>Data per destination</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>MPI_Alltoall</td>
                <td>The same count</td>
              </tr>
              <tr>
                <td>MPI_Alltoallv</td>
                <td>Variable counts</td>
              </tr>
            </tbody>
          </table>
        )}
        <div className="code-title">{mpi ? "C / MPI" : "PSEUDOCODE"}</div>
        <pre>
          <code>
            {mpi
              ? "MPI_Alltoallv(\n  sendbuf, sendcounts, sdispls, sendtype,\n  recvbuf, recvcounts, rdispls, recvtype,\n  comm\n);"
              : "lock(mutex);\nupdate_shared_state();\nunlock(mutex);"}
          </code>
        </pre>
        <p className="paper-note">
          {mpi
            ? "Counts describe the size of each block. Displacements describe where each block begins."
            : "Consider possible execution orders before choosing a synchronization mechanism."}
        </p>
        <div className="paper-footer">
          {doc.name}
          <span>
            {doc.page} / {doc.pages}
          </span>
        </div>
      </HighlightedDocument>
    );
  }
  function home() {
    return (
      <div className="page home-page">
        {heading(
          tr("YOUR LEARNING SPACE"),
          tr("A little more understanding, every day."),
          tr("Pick up where you left off, or start something new."),
          <B primary icon="Plus" onClick={() => M({ type: "new-course" })}>
            {tr("New course")}
          </B>,
        )}
        <div className="section-title">
          <h2>{tr("My courses")}</h2>
          <span>
            {db.courses.filter((x) => !x.trash && !x.archived).length} {tr("courses")}
          </span>
        </div>
        <div className="course-grid">
          {db.courses
            .filter((x) => !x.trash && !x.archived)
            .map((x) => (
              <div className="course-card" key={x.id}>
                <div className="section-title">
                  <span className="course-icon">
                    <I name={x.icon || "BookOpen"} size={26} />
                  </span>
                  <IB
                    name="Ellipsis"
                    label={tr("Options for {name}", {name: display(x, "name")})}
                    onClick={() => M({ type: "course-menu", id: x.id })}
                  />
                </div>
                <button
                  className="course-card-body"
                  onClick={() => switchCourse(x.id)}
                >
                  <h2>{display(x, "name")}</h2>
                  <p>{display(x, "description")}</p>
                  <div>
                    {
                      db.documents.filter((d) => d.course === x.id && !d.trash)
                        .length
                    }{" "}
                    {tr("documents")}
                    <I name="ArrowUpRight" size={19} />
                  </div>
                </button>
              </div>
            ))}
        </div>
        <section className="section">
          <div className="section-title">
            <h2>{tr("Continue learning")}</h2>
            <span>{tr("Recently opened")}</span>
          </div>
          <button className="continue-row" onClick={() => openDoc("mpi")}>
            <span className="file-icon">
              <I name="FileText" size={26} />
            </span>
            <div>
              <h3>{tr("MPI collective communication")}</h3>
              <p>{tr("Parallel Programming · 6_MPI.pdf, page 32")}</p>
            </div>
            <span className="resume">
              {tr("Continue")}
              <I name="ArrowRight" size={18} />
            </span>
          </button>
        </section>
        <section className="section">
          <h2>{tr("Recent activity")}</h2>
          {[
            "Explored uneven message sizes",
            "Opened 7_pthreads.pdf",
            "Reviewed collective communication",
          ].map((t, i) => (
            <button
              className="activity-row"
              key={t}
              onClick={() =>
                i === 1 ? openDoc("threads") : openChat("child-mpi")
              }
            >
              <I name={i === 1 ? "FileText" : "MessageCircle"} />
              <span>{tr(t)}</span>
              <span className="muted">{i ? tr("Yesterday") : tr("Today")}</span>
              <I name="ArrowUpRight" size={18} />
            </button>
          ))}
        </section>
      </div>
    );
  }
  function overview() {
    return (
      <div className="page">
        {heading(
          tr("COURSE OVERVIEW"),
          display(c, "name"),
          display(c, "description"),
          <IB
            name="Ellipsis"
            label={tr("Course options")}
            onClick={() => M({ type: "course-menu", id: c.id })}
          />,
        )}
        <div className="overview-line">
          <span>
            <strong>{docs.length}</strong> {tr("documents")}
          </span>
          <span>
            <strong>{ks.length}</strong> {tr("knowledge points")}
          </span>
          <span>
            {db.practice.filter((p) => p.course === c.id).length} {tr("practice sessions")}
          </span>
        </div>
        <section className="summary-preview">
          <div className="section-title">
            <h2>{tr("Everything starts to connect.")}</h2>
            <I name="Sparkles" size={22} />
          </div>
          <p>
            {display(summary, "text") ||
              tr("Add course materials to begin building your course summary.")}
          </p>
          <div className="summary-topics">
            {ks.slice(0, 3).map((k) => (
              <button
                key={k.id}
                onClick={() => M({ type: "knowledge", id: k.id })}
              >
                {display(k, "name")}
                <I name="ArrowUpRight" size={15} />
              </button>
            ))}
          </div>
          <div className="summary-bottom">
            <button className="link" onClick={() => go("summary")}>
              {tr("View full summary")} <I name="ArrowRight" size={17} />
            </button>
            <span>{versions.length} {tr("saved versions")}</span>
          </div>
        </section>
        <section className="section">
          <h2>{tr("Continue learning")}</h2>
          {docs[0] ? (
            <button
              className="continue-row"
              onClick={() => openDoc(docs[0].id)}
            >
              <span className="file-icon">
                <I name="FileText" size={24} />
              </span>
              <div>
                <h3>{docs[0].name}</h3>
                <p>{language === "zh" ? "第 " + docs[0].page + " 页，共 " + docs[0].pages + " 页" : "Page " + docs[0].page + " of " + docs[0].pages}</p>
              </div>
              <span className="resume">
                {tr("Continue")}
                <I name="ArrowRight" size={18} />
              </span>
            </button>
          ) : (
            <Empty title={tr("Make room for a new idea")}>
              {tr("Add your first document.")}
            </Empty>
          )}
        </section>
        <section className="section">
          <h2>{tr("A good place to start")}</h2>
          <div className="quick-actions">
            {[
              ["Upload", "Add documents", () => M({ type: "upload" })],
              [
                "Sparkles",
                "Course Assistant",
                () => {
                  D(null);
                  newChat(null);
                },
              ],
              [
                "Search",
                "Search course",
                () => M({ type: "search", scope: true }),
              ],
              ["GraduationCap", "Practice", () => go("practice")],
            ].map(([icon, label, fn]) => (
              <button key={label} onClick={fn}>
                <I name={icon} />
                {tr(label)}
                <I name="ArrowUpRight" size={17} />
              </button>
            ))}
          </div>
        </section>
        <section className="section">
          <div className="section-title">
            <h2>{tr("Recent conversations")}</h2>
            <button className="link" onClick={() => go("conversations")}>
              {tr("View all")}
            </button>
          </div>
          {chatRows(chats.filter((t) => !t.parent).slice(0, 3))}
        </section>
      </div>
    );
  }
  function documents() {
    return (
      <div
        className="page"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files);
        }}
      >
        {heading(
          display(c, "name"),
          tr("Your course, in documents."),
          tr("A home for the material you’re making sense of."),
          <B primary icon="Plus" onClick={() => M({ type: "upload" })}>
            {tr("Add documents")}
          </B>,
        )}
        <div className="toolbar">
          <label className="search-input">
            <I name="Search" />
            <input
              aria-label={tr("Search documents")}
              placeholder={tr("Search documents")}
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
          </label>
          <select
            aria-label={tr("Folder filter")}
            value={folder}
            onChange={(e) => SFolder(e.target.value)}
          >
            {["All folders", "Uncategorized", ...db.folders].map((f) => (
              <option key={f} value={f}>{folderName(f)}</option>
            ))}
          </select>
          <IB
            name="FolderPlus"
            label={tr("New folder")}
            onClick={() => M({ type: "new-folder" })}
          />
          <div className="view-switch">
            <IB
              name="List"
              label={tr("List view")}
              aria-pressed={!grid}
              onClick={() => G(false)}
            />
            <IB
              name="LayoutGrid"
              label={tr("Grid view")}
              aria-pressed={grid}
              onClick={() => G(true)}
            />
          </div>
        </div>
        <div className="tabs">
          {["All", "PDF", "PPT"].map((f) => (
            <button
              className={filter === f ? "active" : ""}
              key={f}
              onClick={() => F(f)}
            >
              {tr(f)}
            </button>
          ))}
        </div>
        {docRows(
          docs.filter(
            (d) =>
              d.name.toLowerCase().includes(query.toLowerCase()) &&
              (folder === "All folders" || d.folder === folder) &&
              (filter === "All" ||
                (filter === "PPT"
                  ? d.type.startsWith("PPT")
                  : d.type === filter)),
          ),
        )}
        <p className="page-footnote">
          {tr("Drop PDF, PPT, or PPTX files anywhere here.")}
        </p>
      </div>
    );
  }
  function conversations() {
    return (
      <div className="page">
        {heading(
          display(c, "name"),
          tr("Follow your curiosity."),
          tr("Every question has a place. Every branch keeps its context."),
          <B
            primary
            icon="Plus"
            onClick={() => {
              D(null);
              newChat(null);
            }}
          >
            {tr("New conversation")}
          </B>,
        )}
        <label className="search-input standalone">
          <I name="Search" />
          <input
            aria-label={tr("Search conversations")}
            placeholder={tr("Search titles, questions, and answers")}
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <div className="tabs">
          {["All", "Course", "Documents"].map((f) => (
            <button
              key={f}
              className={filter === f ? "active" : ""}
              onClick={() => F(f)}
            >
              {tr(f)}
            </button>
          ))}
        </div>
        {["Course conversations", ...docs.map((d) => d.name)]
          .filter(
            (g, i) =>
              filter === "All" || (filter === "Course" ? i === 0 : i > 0),
          )
          .map((g) => {
            const ts = chats
              .filter((t) =>
                g === "Course conversations"
                  ? !t.doc
                  : db.documents.find((d) => d.id === t.doc)?.name === g,
              )
              .filter((t) =>
                (t.title + " " + aliases(t, "title") + " " + t.messages.map((m) => m.text).join(" "))
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              );
            return (
              ts.length > 0 && (
                <section className="section" key={g}>
                  <h2>{g === "Course conversations" ? tr(g) : g}</h2>
                  {chatRows(ts, !query.trim())}
                </section>
              )
            );
          })}
        {!chats.length && (
          <Empty title={tr("Start with a question")}>
            {tr("Conversations will be saved here.")}
          </Empty>
        )}
      </div>
    );
  }
  function knowledge() {
    return (
      <div className="page">
        {heading(
          display(c, "name"),
          tr("Ideas that stay with you."),
          tr("Knowledge connected to the places you learned it."),
          <B icon="Combine" onClick={() => M({ type: "merge" })}>
            {tr("Organize knowledge")}
          </B>,
        )}
        <label className="search-input standalone">
          <I name="Search" />
          <input
            aria-label={tr("Search knowledge")}
            placeholder={tr("Find a concept")}
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <div className="knowledge-list">
          {ks
            .filter((k) => (k.name + " " + aliases(k, "name")).toLowerCase().includes(query.toLowerCase()))
            .map((k, i) => (
              <button
                key={k.id}
                onClick={() => M({ type: "knowledge", id: k.id })}
              >
                <span className="index">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h2>{display(k, "name")}</h2>
                  <p>{display(k, "description")}</p>
                  <span>
                    {k.docs.length} {tr("sources ·")} {k.related.length} {tr("related concepts")}
                  </span>
                </div>
                <I name="ArrowUpRight" />
              </button>
            ))}
        </div>
        {!ks.length && (
          <Empty title={tr("Let ideas grow")}>
            {tr("Your course concepts will appear here as you learn.")}
          </Empty>
        )}
        {undo && (
          <div className="inline-notice">
            {tr("Knowledge points merged.")}
            <button
              onClick={() => {
                update((s) => (s.knowledge = undo));
                U(null);
                notify("Merge undone");
              }}
            >
              {tr("Undo merge")}
            </button>
          </div>
        )}
      </div>
    );
  }
  function startPractice(list = questions) {
    PS({ list, index: 0, results: [] });
    A(null);
    Check(false);
  }
  function finishQuestion() {
    const q = session.list[session.index],
      score = q.options ? (answer === q.answer ? 100 : 0) : null,
      results = [...session.results, { id: q.id, answer, score }];
    if (session.index < session.list.length - 1) {
      PS({ ...session, index: session.index + 1, results });
      A(null);
      Check(false);
    } else {
      const scored = results.filter((r) => r.score !== null);
      update((s) =>
        s.practice.unshift({
          id: uid(),
          course: c.id,
          date: "Nov 17, 2026",
          results,
          score: scored.length
            ? Math.round(
                scored.reduce((n, r) => n + r.score, 0) / scored.length,
              )
            : null,
        }),
      );
      PS(null);
      ST("History");
      notify("Practice complete. Results saved.");
    }
  }
  function practice() {
    if (c.id !== "parallel")
      return (
        <div className="page">
          {heading(
            display(c, "name"),
            tr("Make understanding stick."),
            tr("Practice stays within this course."),
          )}
          <Empty title={tr("A fresh question bank")}>
            {tr("Add course questions to start practicing. The included examples belong to Parallel Programming.")}
          </Empty>
        </div>
      );
    if (session) {
      const q = session.list[session.index];
      return (
        <div className="page practice-session">
          <div className="section-title">
            <button className="link" onClick={() => PS(null)}>
              <I name="ArrowLeft" size={18} />
              {tr("Leave practice")}
            </button>
            <span>
              {session.index + 1} / {session.list.length}
            </span>
          </div>
          <div className="progress-track">
            <span
              style={{
                width: ((session.index + 1) / session.list.length) * 100 + "%",
              }}
            />
          </div>
          <div className="eyebrow">
            {tr(q.topic)} · {tr(q.kind)}
          </div>
          <h1>{tr(q.prompt)}</h1>
          {q.options ? (
            <div className="answers">
              {q.options.map((o, i) => (
                <button
                  key={o}
                  disabled={checked}
                  className={`${answer === i ? "selected" : ""} ${checked && q.answer === i ? "correct" : ""}`}
                  onClick={() => A(i)}
                >
                  <span>{"ABCD"[i]}</span>
                  {tr(o)}
                  {checked && q.answer === i && <I name="Check" />}
                </button>
              ))}
            </div>
          ) : (
            <textarea
              className="written-answer"
              aria-label={tr("Your answer")}
              placeholder={tr("Write your reasoning…")}
              value={answer ?? ""}
              onChange={(e) => A(e.target.value)}
              disabled={checked}
            />
          )}
          <p className="muted">{tr("Practice example based on")} {q.source}</p>
          {checked && (
            <div className="answer-feedback">
              <h2>
                {q.options
                  ? answer === q.answer
                    ? tr("That’s right.")
                    : tr("Let’s look at the reasoning.")
                  : tr("Compare your reasoning")}
              </h2>
              <p>{tr(q.explanation)}</p>
              {!q.options && (
                <p className="muted">
                  {tr("Reference feedback only. Live AI grading is not connected.")}
                </p>
              )}
            </div>
          )}
          <B
            primary
            disabled={answer === null || answer === ""}
            onClick={() => (checked ? finishQuestion() : Check(true))}
          >
            {checked
              ? session.index === session.list.length - 1
                ? tr("Finish practice")
                : tr("Next question")
              : tr("Check answer")}
            <I name="ArrowRight" size={18} />
          </B>
        </div>
      );
    }
    return (
      <div className="page">
        {heading(
          display(c, "name"),
          tr("Make understanding stick."),
          tr("Find a question. Test an idea. Learn from the answer."),
          <B primary icon="Play" onClick={() => startPractice()}>
            {tr("Start practice")}
          </B>,
        )}
        <div className="tabs">
          {[
            "Find questions",
            "My question bank",
            "Personalized",
            "History",
            "Mistakes",
          ].map((t) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => ST(t)}
            >
              {tr(t)}
            </button>
          ))}
        </div>
        {tab === "History" ? (
          <>
            {db.practice
              .filter((p) => p.course === c.id)
              .map((p) => (
                <div className="list-row" key={p.id}>
                  <I name="CheckCheck" />
                  <div className="grow">
                    <h3>{tr("Course practice")}</h3>
                    <p>
                      {p.date} · {p.results.length} {tr("questions")}
                    </p>
                  </div>
                  <strong>
                    {p.score === null ? tr("Unscored") : p.score + "%"}
                  </strong>
                </div>
              ))}
            {!db.practice.some((p) => p.course === c.id) && (
              <Empty title={tr("Your progress starts here")}>
                {tr("Complete a session to see your history.")}
              </Empty>
            )}
          </>
        ) : tab === "Personalized" ? (
          <div className="summary-preview">
            <h2>{tr("A little practice, where it matters.")}</h2>
            <p>{tr("Choose a focus for your next session.")}</p>
            <select id="practice-topic" aria-label={tr("Practice topic")}>
              {["All topics", ...ks.map((k) => k.name)].map((t) => (
                <option key={t} value={t}>{tr(t)}</option>
              ))}
            </select>
            <div className="section">
              <B
                primary
                onClick={() => {
                  const value = document.querySelector("#practice-topic").value,
                    list = questions.filter(
                      (q) => value === "All topics" || q.topic === value,
                    );
                  list.length
                    ? startPractice(list)
                    : notify("No example questions for this topic yet.");
                }}
              >
                {tr("Build a session")}
              </B>
            </div>
          </div>
        ) : (
          <>
            <label className="search-input standalone">
              <I name="Search" />
              <input
                aria-label={tr("Search questions")}
                placeholder={tr("Search example questions")}
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
            </label>
            <p className="muted">
              {tr("Course-based examples · Live question search is not connected.")}
            </p>
            {questions
              .filter((q) =>
                tab === "My question bank"
                  ? db.questions.includes(q.id)
                  : tab === "Mistakes"
                    ? db.practice.some(
                        (p) =>
                          p.course === c.id &&
                          p.results.some((r) => r.id === q.id && r.score === 0),
                      )
                    : true,
              )
              .filter((q) =>
                [q.title, q.topic, q.prompt, tr(q.title), tr(q.topic), tr(q.prompt)]
                  .join(" ").toLowerCase().includes(query.trim().toLowerCase()),
              )
              .map((q) => (
                <div className="question-row" key={q.id}>
                  <div className="grow">
                    <div className="eyebrow">{tr(q.topic)}</div>
                    <h2>{tr(q.title)}</h2>
                    <p>{tr(q.prompt)}</p>
                    <span className="muted">
                      {tr(q.kind)} · {q.source}
                    </span>
                  </div>
                  <div className="question-actions">
                    <IB
                      name={
                        db.questions.includes(q.id)
                          ? "BookmarkCheck"
                          : "Bookmark"
                      }
                      label={
                        db.questions.includes(q.id)
                          ? tr("Remove from bank")
                          : tr("Save to bank")
                      }
                      onClick={() =>
                        update(
                          (s) =>
                            (s.questions = s.questions.includes(q.id)
                              ? s.questions.filter((x) => x !== q.id)
                              : [...s.questions, q.id]),
                        )
                      }
                    />
                    <B onClick={() => startPractice([q])}>{tr("Try question")}</B>
                  </div>
                </div>
              ))}
            {tab === "My question bank" && !db.questions.length && (
              <Empty title={tr("Keep a good question close")}>
                {tr("Save examples to build your question bank.")}
              </Empty>
            )}
          </>
        )}
      </div>
    );
  }
  function workspace() {
    const ancestors = path(chat),
      siblings = parent ? chats.filter((t) => t.parent === parent.id) : [];
    return (
      <div className={"workspace focus-" + focus + " mobile-" + mobile} data-motion={motion}>
        <div className="workspace-path">
          <button
            onClick={() => {
              C(chats.find((t) => t.doc === docId && !t.parent)?.id);
              SFocus("split");
            }}
          >
            {doc?.name || tr("Course Assistant")}
          </button>
          {ancestors.map((t, i) => (
            <React.Fragment key={t.id}>
              <I name="ChevronRight" size={15} />
              <button
                className={i === ancestors.length - 1 ? "current" : ""}
                onClick={() => C(t.id)}
              >
                {display(t, "title")}
              </button>
            </React.Fragment>
          ))}
          <span className="grow" />
          <span className="demo-label">{tr("Demo workspace")}</span>
        </div>
        <div className="mobile-switch">
          <button
            className={mobile === "document" ? "active" : ""}
            onClick={() => SM("document")}
          >
            {tr("Source")}
          </button>
          <button
            className={mobile === "chat" ? "active" : ""}
            onClick={() => SM("chat")}
          >
            {tr("Conversation")}
          </button>
        </div>
        <div className="split-workspace" ref={split}>
          {parent && <div className="ancestor-stack">
            {ancestors.slice(0, -1).map((t) => (
              <button
                className="ancestor-strip"
                key={t.id}
                title={display(t, "title")}
                aria-label={display(t, "title")}
                onClick={() => C(t.id)}
              >
                <I name="ChevronRight" size={13} />
                <span>{display(t, "title")}</span>
              </button>
            ))}</div>}
          <section className="reader-panel">
            <div className="panel-head">
              <span>{parent ? display(parent, "title") : doc?.name || tr("Sources")}</span>
              <div>
                {parent && (
                  <IB
                    name="FileText"
                    label={tr("Return to document")}
                    onClick={() => C(ancestors[0]?.id)}
                  />
                )}
                <IB
                  name="ListTree"
                  label={tr("Document outline")}
                  onClick={() => M({ type: "outline" })}
                />
                <IB
                  name={focus === "document" ? "Minimize2" : "Maximize2"}
                  label={tr("Maximize source panel")}
                  onClick={() =>
                    SFocus(focus === "document" ? "split" : "document")
                  }
                />
              </div>
            </div>
            <div
              className="reader-scroll"
              key={`${docId}-${doc?.demo ? doc.page : "pdf"}-${parent?.id || "doc"}`}
            >
              {parent ? messages(parent) : paper()}
            </div>
            {!parent && doc && (doc.demo || uploadedFiles[doc.id]) && (
              <div className="reader-controls">
                <IB
                  name="ChevronLeft"
                  label={tr("Previous page")}
                  disabled={!doc.pages || doc.page <= 1}
                  onClick={() => page(doc.page - 1)}
                />
                <label>
                  <input
                    aria-label={tr("Page number")}
                    type="number"
                    min="1"
                    max={doc.pages}
                    disabled={!doc.pages}
                    value={doc.page}
                    onChange={(e) => page(Number(e.target.value) || 1)}
                  />{" "}
                  / {doc.pages || "…"}
                </label>
                <IB
                  name="ChevronRight"
                  label={tr("Next page")}
                  disabled={!doc.pages || doc.page >= doc.pages}
                  onClick={() => page(doc.page + 1)}
                />
                <span className="control-divider" />
                <IB
                  name="Minus"
                  label={tr("Zoom out")}
                  onClick={() => Z(Math.max(70, zoom - 10))}
                />
                <span>{zoom}%</span>
                <IB
                  name="Plus"
                  label={tr("Zoom in")}
                  onClick={() => Z(Math.min(150, zoom + 10))}
                />
              </div>
            )}
          </section>
          <div
            className="splitter"
            role="separator"
            aria-label={tr("Resize panels")}
            aria-orientation="vertical"
            tabIndex="0"
            onKeyDown={(e) => {
              if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                e.preventDefault();
                const n =
                  parseInt(
                    split.current.style.getPropertyValue("--split") || "50",
                  ) + (e.key === "ArrowLeft" ? -5 : 5);
                split.current.style.setProperty(
                  "--split",
                  Math.max(30, Math.min(70, n)) + "%",
                );
              }
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const target = e.currentTarget;
              const move = (ev) => {
                const r = split.current.getBoundingClientRect();
                split.current.style.setProperty(
                  "--split",
                  Math.max(
                    30,
                    Math.min(70, ((ev.clientX - r.left) / r.width) * 100),
                  ) + "%",
                );
              };
              const end = () => {
                target.removeEventListener("pointermove", move);
                target.removeEventListener("pointerup", end);
              };
              target.addEventListener("pointermove", move);
              target.addEventListener("pointerup", end);
            }}
          >
            <span />
          </div>
          <section className="chat-panel">
            <div className="panel-head">
              <span>{display(chat, "title") || tr("New conversation")}</span>
              <div>
                <IB
                  name="History"
                  label={tr("All conversations")}
                  onClick={() => H(!history)}
                />
                <IB
                  name="SquarePen"
                  label={tr("New document conversation")}
                  onClick={() => newChat()}
                />
                <IB
                  name={focus === "chat" ? "Minimize2" : "Maximize2"}
                  label={tr("Maximize conversation")}
                  onClick={() => SFocus(focus === "chat" ? "split" : "chat")}
                />
              </div>
            </div>
            {siblings.length > 1 &&
              (siblings.length < 5 ? (
                <div className="branch-tabs">
                  {siblings.map((t) => (
                    <button
                      className={t.id === chatId ? "active" : ""}
                      key={t.id}
                      onClick={() => C(t.id)}
                    >
                      {display(t, "title")}
                    </button>
                  ))}
                </div>
              ) : (
                <select
                  aria-label={tr("Switch branch")}
                  value={chatId}
                  onChange={(e) => C(e.target.value)}
                >
                  {siblings.map((t) => (
                    <option key={t.id} value={t.id}>
                      {display(t, "title")}
                    </option>
                  ))}
                </select>
              ))}
            <div className="chat-scroll" key={chatId}>
              {chat ? (
                messages(chat)
              ) : (
                <Empty title={tr("A question is a good beginning.")}>
                  {tr("Ask about this document, or highlight a passage.")}
                </Empty>
              )}
              {busy && (
                <p className="thinking">{tr("Preparing an example response…")}</p>
              )}
            </div>
            <div className="composer-wrap">
              <div className="composer">
                {refs.map((r) => (
                  <div className="composer-quote" key={r.id}>
                    <I name="Quote" size={16} />
                    <span>{r.text}</span>
                    <IB
                      name="X"
                      label={tr("Remove quote")}
                      onClick={() => SR(refs.filter((x) => x.id !== r.id))}
                    />
                  </div>
                ))}
                <textarea
                  aria-label={tr("Message")}
                  placeholder={
                    parent ? tr("Explore this idea…") : tr("Ask about this document…")
                  }
                  value={draft}
                  onChange={(e) => SD(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      if (!busy) send();
                    }
                  }}
                />
                <div className="composer-actions">
                  <IB
                    name="Plus"
                    label={tr("Add reference")}
                    onClick={() =>
                      notify(
                        "Select text in a document or conversation, then choose Quote.",
                      )
                    }
                  />
                  <span>{tr("Course context")}</span>
                  <button
                    className="send-button"
                    aria-label={tr("Send message")}
                    disabled={busy || (!draft.trim() && !refs.length)}
                    onClick={send}
                  >
                    <I name="ArrowUp" size={20} />
                  </button>
                </div>
              </div>
              <div className="composer-note">
                {tr("Demo responses · Always check the original source")}
              </div>
            </div>
          </section>
        </div>
        {history && (
          <aside className="history-drawer">
            <div className="modal-head">
              <h2>{tr("Conversations")}</h2>
              <IB name="X" label={tr("Close history")} onClick={() => H(false)} />
            </div>
            <B
              icon="Plus"
              onClick={() => {
                newChat();
                H(false);
              }}
            >
              {tr("New conversation")}
            </B>
            {chatRows(chats.filter((t) => t.doc === docId), true)}
          </aside>
        )}
      </div>
    );
  }
  function summaryPage() {
    return (
      <div className="page summary-page">
        {heading(
          display(c, "name"),
          tr("The bigger picture."),
          tr("Your course, connected and always yours to refine."),
          <select
            aria-label={tr("Summary version")}
            value={version}
            onChange={(e) => V(Number(e.target.value))}
          >
            {versions.map((v, i) => (
              <option key={v.id} value={i}>
                {tr("Version")} {versions.length - i} · {v.date}
              </option>
            ))}
          </select>,
        )}
        <div className="summary-actions">
          <B icon="MessageCircle" onClick={() => M({ type: "quick" })}>
            {tr("Ask AI")}
          </B>
          <B icon="Pencil" onClick={() => M({ type: "edit-summary" })}>
            {tr("Edit")}
          </B>
          <B
            icon={summary?.locked ? "LockKeyhole" : tr("Unlock")}
            onClick={() => {
              if (!summary) return;
              update(
                (s) => (s.summaries[c.id][version].locked = !summary.locked),
              );
            }}
          >
            {summary?.locked ? tr("Locked") : tr("Lock summary")}
          </B>
          <B
            primary
            icon="RefreshCw"
            disabled={summary?.locked}
            onClick={() => {
              update((s) => {
                s.summaries[c.id] ||= [];
                s.summaries[c.id].unshift({
                  id: uid(),
                  date: "Nov 17, 2026",
                  text:
                    summary?.text ||
                    "This course brings together your documents, conversations, and key concepts. Add materials to develop the course outline.",
                  locked: false,
                });
              });
              V(0);
              notify(
                "A new example version was saved. Live summary generation is not connected.",
              );
            }}
          >
            {tr("Update summary")}
          </B>
        </div>
        <section className="summary-body">
          <h2>{tr("Course introduction")}</h2>
          <p>
            {display(summary, "text") ||
              tr("No summary yet. Add your materials and create a first version.")}
          </p>
          <h2>{tr("Chapter structure")}</h2>
          {(c.id === "parallel"
            ? [
                "Shared-memory models",
                "Threads and synchronization",
                "Distributed-memory programming",
                "Collective communication",
              ]
            : docs.map((d) => d.name)
          ).map((t, i) => (
            <button
              className="chapter-row"
              key={t}
              onClick={() =>
                docs[i]
                  ? openDoc(docs[i].id)
                  : notify("Add a document for this chapter.")
              }
            >
              <span>0{i + 1}</span>
              {tr(t)}
              <I name="ArrowUpRight" size={18} />
            </button>
          ))}
          <h2>{tr("Core knowledge")}</h2>
          <div className="summary-topics">
            {ks.map((k) => (
              <button
                key={k.id}
                onClick={() => M({ type: "knowledge", id: k.id })}
              >
                {display(k, "name")}
                <I name="ArrowUpRight" size={16} />
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }
  function settings() {
    return (
      <div className="page">
        {heading(
          tr("YOUR WORKSPACE"),
          tr("Make yourself at home."),
          tr("Small adjustments for the way you like to learn."),
        )}
        <div className="settings-layout">
          <nav>
            {[
              "Appearance",
              "AI models",
              "Retrieval",
              "Personalization",
              "Privacy & data",
              "About",
            ].map((t) => (
              <a
                key={t}
                href={"#settings-" + t.split(" ")[0]}
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById("setting-" + t)
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                {tr(t)}
              </a>
            ))}
          </nav>
          <div className="settings-content">
            <section id="setting-Appearance">
              <h2>{tr("Appearance")}</h2>
              <div className="setting-row">
                <div>
                  <h3>{tr("Theme")}</h3>
                  <p>{tr("A quieter place to focus.")}</p>
                </div>
                <select
                  aria-label={tr("Theme")}
                  value={db.settings.theme}
                  onChange={(e) =>
                    update((s) => (s.settings.theme = e.target.value))
                  }
                >
                  <option value="light">{tr("Light")}</option>
                  <option value="dark">{tr("Dark")}</option>
                  <option value="system">{tr("System")}</option>
                </select>
              </div>
              <div className="setting-row">
                <label htmlFor="theme-color">{tr("Theme color")}</label>
                <div className="theme-color-controls">
                  <input id="theme-color" type="color" value={themeColor}
                    onInput={(e) => {
                      const color = e.currentTarget.value;
                      update((s) => {s.settings.accent = color;});
                    }} />
                  <button type="button" className="link" disabled={!db.settings.accent}
                    onClick={() => update((s) => {delete s.settings.accent;})}>{tr("Reset to default")}</button>
                </div>
              </div>
              <div className="setting-row">
                <div>
                  <h3>{tr("Text size")}</h3>
                  <p>{tr("Comfortable, readable, yours.")}</p>
                </div>
                <select
                  aria-label={tr("Text size")}
                  value={db.settings.fontSize}
                  onChange={(e) =>
                    update(
                      (s) => (s.settings.fontSize = Number(e.target.value)),
                    )
                  }
                >
                  {[16, 17, 18, 20].map((n) => (
                    <option key={n} value={n}>
                      {n}px
                    </option>
                  ))}
                </select>
              </div>
              <div className="type-preview">
                {tr("A little more understanding, every day.")}
              </div>
            </section>
            <section id="setting-AI models">
              <h2>{tr("AI models")}</h2>
              <div className="setting-row">
                <div>
                  <h3>{tr("Assistant")}</h3>
                  <p>{tr("Prepared responses for this prototype.")}</p>
                </div>
                <span>{tr("Demo assistant")}</span>
              </div>
              <B
                icon="Settings2"
                onClick={() =>
                  notify(
                    "Live model configuration will be added when the backend is connected.",
                  )
                }
              >
                {tr("Model configuration")}
              </B>
            </section>
            <section id="setting-Retrieval">
              <h2>{tr("Retrieval")}</h2>
              <p>
                {tr("Answers use the current course as their context. Source references stay connected to documents and page numbers.")}
              </p>
              <div className="setting-row">
                <h3>{tr("Search scope")}</h3>
                <span>{tr("Current course")}</span>
              </div>
            </section>
            <section id="setting-Personalization">
              <h2>{tr("Personalization")}</h2>
              <p>
                {tr("Use the language button in the top bar. Knowledge is organized by course.")}
              </p>
            </section>
            <section id="setting-Privacy & data">
              <h2>{tr("Privacy & data")}</h2>
              <p>
                {tr("Prototype changes are stored in this browser. Uploaded file previews last until the page is closed. No live AI requests are sent.")}
              </p>
              <div className="setting-row">
                <h3>{tr("Workspace export")}</h3>
                <B icon="Download" onClick={exportData}>
                  {tr("Export ZIP + JSON")}
                </B>
              </div>
              <div className="setting-row">
                <h3>{tr("Recovery period")}</h3>
                <span>{tr("30 days")}</span>
              </div>
              <B icon="Trash2" onClick={() => go("trash")}>
                {tr("Open Archive & Trash")}
              </B>
            </section>
            <section id="setting-About">
              <h2>{tr("About")}</h2>
              <p>{tr("Personal Learning Assistant · Frontend prototype")}</p>
              <p>
                {tr("Typography and neutral surfaces informed by the open-source DeepTutor project.")}
              </p>
              <a
                className="link"
                href="https://github.com/HKUDS/DeepTutor"
                target="_blank"
                rel="noreferrer"
              >
                {tr("Explore DeepTutor")} <I name="ArrowUpRight" size={16} />
              </a>
            </section>
          </div>
        </div>
      </div>
    );
  }
  function trash() {
    return (
      <div className="page">
        {heading(
          tr("WORKSPACE"),
          tr("Room to change your mind."),
          tr("Deleted items can be restored for 30 days."),
        )}
        <div className="tabs">
          {["All", "Trash", "Archive"].map((t) => (
            <button
              key={t}
              className={filter === t ? "active" : ""}
              onClick={() => F(t)}
            >
              {tr(t)}
            </button>
          ))}
        </div>
        {["courses", "documents", "chats"].flatMap((kind) =>
          db[kind]
            .filter(
              (x) =>
                (x.trash || x.archived) &&
                (filter === "All" ||
                  (filter === "Trash" ? x.trash : x.archived)),
            )
            .map((x) => (
              <div className="list-row" key={x.id}>
                <I
                  name={
                    kind === "documents"
                      ? "FileText"
                      : kind === "courses"
                        ? tr("Folder")
                        : "MessageCircle"
                  }
                />
                <div className="grow">
                  <h3>{display(x, "name") || display(x, "title")}</h3>
                  <p>
                    {tr({courses: "Course", documents: "Documents", chats: "Conversations"}[kind])} · {x.trash ? tr("In Trash") : tr("Archived")}
                  </p>
                </div>
                <B
                  icon="Undo2"
                  onClick={() => {
                    update((s) => {
                      const item = s[kind].find((t) => t.id === x.id);
                      item.trash = false;
                      item.archived = false;
                    });
                    notify("Restored");
                  }}
                >
                  {tr("Restore")}
                </B>
              </div>
            )),
        )}
        {!["courses", "documents", "chats"].some((k) =>
          db[k].some((x) => x.trash || x.archived),
        ) && (
          <Empty title={tr("Everything is where you left it")}>
            {tr("Archived and deleted items will appear here.")}
          </Empty>
        )}
      </div>
    );
  }
  function form(e, callback) {
    e.preventDefault();
    callback(Object.fromEntries(new FormData(e.currentTarget)));
  }
  function modalBody() {
    const type = modal?.type;
    if (!type) return null;
    const close = () => {
      if (type === "quick" && quickDraft.trim()) {
        M({ type: "close-quick" });
        return;
      }
      M(null);
      if (type === "quick") {
        SQuick([]);
        SQD("");
      }
    };
    let title = "",
      body;
    if (["new-course", "new-folder", "rename"].includes(type)) {
      title =
        type === "new-course"
          ? tr("Create a course")
          : type === "new-folder"
            ? tr("Create a folder")
            : tr("Rename");
      body = (
        <form
          onSubmit={(e) =>
            form(e, (values) => {
              if (!values.name.trim()) return;
              if (type === "new-course") {
                const id = uid();
                update((s) =>
                  s.courses.push({
                    id,
                    name: values.name.trim(),
                    description: values.description,
                    icon: "BookOpen",
                  }),
                );
                switchCourse(id);
              } else if (type === "new-folder") {
                if (db.folders.includes(values.name.trim()))
                  return notify("A folder with this name already exists.");
                update((s) => s.folders.push(values.name.trim()));
              } else
                update((s) => {
                  const item = s[modal.kind].find((x) => x.id === modal.id);
                  if (modal.kind === "chats") item.title = values.name.trim();
                  else item.name = values.name.trim();
                });
              M(null);
            })
          }
        >
          <label>
            {tr("Name")}
            <input
              name="name"
              autoFocus
              required
              maxLength="100"
              defaultValue={modal.value || ""}
            />
          </label>
          {type === "new-course" && (
            <label>
              {tr("Description")}
              <textarea
                name="description"
                placeholder={tr("What are you learning?")}
              />
            </label>
          )}
          <div className="modal-footer">
            <B onClick={close} type="button">
              {tr("Cancel")}
            </B>
            <B primary type="submit">
              {type === "rename" ? tr("Save") : tr("Create")}
            </B>
          </div>
        </form>
      );
    } else if (type === "upload") {
      title = tr("Add course documents");
      body = (
        <>
          <div
            className="dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              upload(e.dataTransfer.files);
            }}
          >
            <I name="Upload" size={34} />
            <h2>{tr("A new starting point.")}</h2>
            <p>{tr("Drop PDF, PPT, or PPTX files here.")}</p>
            <B primary onClick={() => file.current.click()}>
              {tr("Choose files")}
            </B>
          </div>
          <p className="muted">
            {tr("Text PDFs support quoting and highlighting. Files stay in this browser session.")}
          </p>
        </>
      );
    } else if (["doc-menu", "chat-menu", "course-menu"].includes(type)) {
      const kind =
          type === "doc-menu"
            ? "documents"
            : type === "chat-menu"
              ? "chats"
              : "courses",
        item = db[kind].find((x) => x.id === modal.id);
      title = display(item, "name") || display(item, "title");
      body = (
        <div className="menu-list">
          <button
            onClick={() =>
              M({
                type: "rename",
                kind,
                id: item.id,
                value: item.name || item.title,
              })
            }
          >
            <I name="Pencil" />
            {tr("Rename")}
          </button>
          {kind === "documents" && (
            <button onClick={() => M({ type: "move", id: item.id })}>
              <I name="FolderInput" />
              {tr("Move to folder")}
            </button>
          )}
          {kind === "courses" && (
            <button
              onClick={() => {
                switchCourse(item.id);
                M(null);
              }}
            >
              <I name="BookOpen" />
              {tr("Open course")}
            </button>
          )}
          <button onClick={() => archive(kind, item.id)}>
            <I name="Archive" />
            {tr("Archive")}
          </button>
          <button onClick={() => remove(kind, item.id)}>
            <I name="Trash2" />
            {tr("Move to Trash")}
          </button>
        </div>
      );
    } else if (type === "move") {
      title = tr("Move to folder");
      body = (
        <div className="menu-list">
          {["Uncategorized", ...db.folders].map((f) => (
            <button
              key={f}
              onClick={() => {
                update(
                  (s) =>
                    (s.documents.find((x) => x.id === modal.id).folder = f),
                );
                M(null);
                notify("Document moved");
              }}
            >
              <I name="Folder" />
              {folderName(f)}
            </button>
          ))}
        </div>
      );
    } else if (type === "delete") {
      title = tr("Move to Trash?");
      body = (
        <>
          <p>
            {tr("You can restore this item within 30 days.")}
            {modal.kind === "chats"
              ? tr(" Its child conversations will also move to Trash.")
              : ""}
          </p>
          {modal.kind === "documents" && (
            <label className="check-label">
              <input type="checkbox" id="delete-associated" />
              {tr("Also delete associated conversations")}
            </label>
          )}
          <div className="modal-footer">
            <B onClick={close}>{tr("Cancel")}</B>
            <B
              primary
              onClick={() =>
                confirmRemove(
                  document.querySelector("#delete-associated")?.checked,
                )
              }
            >
              {tr("Move to Trash")}
            </B>
          </div>
        </>
      );
    } else if (type === "doc-chats") {
      title = tr("Document conversations");
      body = (
        <>
          <h3>{tr("Created from this document")}</h3>
          {chatRows(chats.filter((x) => x.doc === modal.id), true)}
          <h3>{tr("Also referenced in")}</h3>
          {chatRows(
            chats.filter(
              (x) =>
                x.doc !== modal.id &&
                x.messages.some((m) =>
                  m.sources?.some((s) => s.doc === modal.id),
                ),
            ), true
          )}
        </>
      );
    } else if (type === "search") {
      title = modal.scope ? tr("Search this course") : tr("Search your workspace");
      body = <WorkspaceSearch db={db} courseId={modal.scope ? c.id : null}
        openCourse={(id) => {switchCourse(id); M(null);}}
        openDocument={openDoc} openChat={openChat}
        openKnowledge={(id) => {
          const item = db.knowledge.find((k) => k.id === id);
          if (item.course !== c.id) switchCourse(item.course);
          M({type: "knowledge", id});
        }} />;
    } else if (type === "knowledge") {
      const k = db.knowledge.find((x) => x.id === modal.id);
      title = display(k, "name");
      body = (
        <>
          <p className="lead">{display(k, "description")}</p>
          <h3>{tr("Source documents")}</h3>
          {docRows(
            db.documents.filter((d) => k.docs.includes(d.id) && !d.trash),
          )}
          <h3>{tr("Related concepts")}</h3>
          <div className="summary-topics">
            {db.knowledge
              .filter((x) => k.related.includes(x.id))
              .map((x) => (
                <button
                  key={x.id}
                  onClick={() => M({ type: "knowledge", id: x.id })}
                >
                  {display(x, "name")}
                </button>
              ))}
          </div>
          <label>
            {tr("Your notes")}
            <textarea
              aria-label={tr("Knowledge notes")}
              value={k.note}
              onChange={(e) =>
                update(
                  (s) =>
                    (s.knowledge.find((x) => x.id === k.id).note =
                      e.target.value),
                )
              }
              placeholder={tr("Make this idea your own…")}
            />
          </label>
          <B
            primary
            onClick={() => {
              D(k.docs[0]);
              newChat(k.docs[0], null, k.name);
              SD(language === "zh" ? "请解释" + display(k, "name") : "Explain " + k.name);
              M(null);
            }}
          >
            {tr("Ask about this concept")}
          </B>
        </>
      );
    } else if (type === "merge") {
      title = tr("Organize knowledge");
      body = (
        <form
          onSubmit={(e) =>
            form(e, (v) => {
              if (v.from === v.into)
                return notify("Choose two different concepts.");
              U(structuredClone(db.knowledge));
              update((s) => {
                const from = s.knowledge.find((k) => k.id === v.from),
                  into = s.knowledge.find((k) => k.id === v.into);
                from.merged = into.id;
                into.docs = [...new Set([...into.docs, ...from.docs])];
                into.related = [
                  ...new Set([...into.related, ...from.related]),
                ].filter((id) => id !== into.id && id !== from.id);
              });
              M(null);
              notify("Concepts merged. Undo is available below the list.");
            })
          }
        >
          <p>
            {tr("Review related concepts before combining them. In the full app, high-confidence synonym matches can merge automatically, with undo.")}
          </p>
          {["from", "into"].map((n) => (
            <label key={n}>
              {n === "from" ? tr("Merge this concept") : tr("Into this concept")}
              <select name={n}>
                {ks.map((k) => (
                  <option value={k.id} key={k.id}>
                    {display(k, "name")}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div className="modal-footer">
            <B primary type="submit" disabled={ks.length < 2}>
              {tr("Merge concepts")}
            </B>
          </div>
        </form>
      );
    } else if (type === "edit-summary") {
      title = tr("Edit course summary");
      body = (
        <form
          onSubmit={(e) =>
            form(e, (v) => {
              update((s) => {
                s.summaries[c.id] ||= [];
                s.summaries[c.id].unshift({
                  id: uid(),
                  date: "Nov 17, 2026",
                  text: v.text,
                  locked: summary?.locked || false,
                });
              });
              V(0);
              M(null);
              notify("New summary version saved");
            })
          }
        >
          <textarea
            className="summary-editor"
            name="text"
            aria-label={tr("Summary text")}
            defaultValue={display(summary, "text") || ""}
            required
          />
          <div className="modal-footer">
            <B primary type="submit">
              {tr("Save as new version")}
            </B>
          </div>
        </form>
      );
    } else if (type === "outline") {
      title = tr("Document outline");
      body = (
        <div className="menu-list">
          {[
            ["Introduction", 1],
            ["Point-to-point communication", 12],
            ["Collective communication", 32],
            ["Performance considerations", 40],
          ].map(([name, n]) => (
            <button
              key={name}
              onClick={() => {
                if (doc) page(Math.min(n, doc.pages));
                M(null);
              }}
            >
              <I name="ListTree" />
              {tr(name)}
              <span className="muted">{n}</span>
            </button>
          ))}
        </div>
      );
    } else if (type === "highlight") {
      const marks = db.highlights.filter((h) => modal.ids.includes(h.id));
      title = tr("Related conversations");
      body = <HighlightDetails key={modal.ids.join(",")} marks={marks} choicesById={highlightChoices}
        onOpenChat={openCitedChat}
        onQuote={(h) => {useSelection("quote", h); M(null);}}
        onBranch={(h) => {useSelection("branch", h); M(null);}}
        onRemove={(h) => M({type: "delete-highlight", id: h.id})} />;
    } else if (type === "delete-highlight") {
      const mark = db.highlights.find((h) => h.id === modal.id);
      if (!mark) return null;
      title = tr("Remove highlight?");
      const roots = highlightChoices.get(mark.id).filter((choice) => choice.chat).map((choice) => choice.chat.id);
      const ids = conversationSubtree(db.chats, roots);
      const affected = db.chats.filter((item) => ids.has(item.id) && !item.trash);
      function removeMark(withChats) {
        update((s) => {
          s.highlights = s.highlights.filter((h) => h.id !== mark.id);
          if (withChats) s.chats.forEach((item) => {if (ids.has(item.id)) item.trash = true;});
        });
        if (withChats && (ids.has(chatId) || ids.has(pendingChat?.parent))) {
          const ancestor = path(chat).reverse().find((item) => !ids.has(item.id) && !item.trash && item.id !== pendingChat?.id);
          C(ancestor?.id || null);
          H(false);
        }
        M(null);
        notify(withChats ? "Linked conversations moved to Trash." : "Highlight removed.");
      }
      body = <>
        <blockquote>{mark.text}</blockquote>
        {affected.length > 0 && <>
          <p>{tr("These conversations and replies will move to Trash if you remove them too.")}</p>
          <ul className="affected-conversations">
            {affected.map((item) => <li key={item.id}>{display(item, "title")}</li>)}
          </ul>
        </>}
        <div className="highlight-actions">
          <B onClick={() => M(null)}>{tr("Cancel")}</B>
          <B onClick={() => removeMark(false)}>{tr("Remove highlight only")}</B>
          {affected.length > 0 && <B primary onClick={() => removeMark(true)}>{tr("Also move conversations to Trash")}</B>}
        </div>
      </>;
    } else if (type === "quick") {
      title = tr("Quick Ask");
      body = (
        <>
          <p className="muted">
            {tr("A space for a passing question. Close to end this temporary session.")}
          </p>
          <div className="quick-messages">
            {quick.length ? (
              quick.map((m, i) => (
                <div key={i} className={"quick-message " + m.role}>
                  {m.text}
                </div>
              ))
            ) : (
              <Empty title={tr("What’s on your mind?")}>
                {tr("Explore a quick question without adding to your history.")}
              </Empty>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickDraft.trim()) return;
              SQuick([
                ...quick,
                { role: "user", text: quickDraft },
                {
                  role: "assistant",
                  text: tr("Start with one concrete example, then test the idea against your course materials. This is a prepared prototype response."),
                },
              ]);
              SQD("");
            }}
          >
            <label className="search-input">
              <input
                aria-label={tr("Quick question")}
                placeholder={tr("Ask a quick question…")}
                value={quickDraft}
                onChange={(e) => SQD(e.target.value)}
              />
              <button className="send-button" aria-label={tr("Send quick question")}>
                <I name="ArrowUp" />
              </button>
            </label>
          </form>
          <div className="modal-footer">
            <B
              onClick={() => {
                const id = uid();
                const saved = {id, course: c.id, doc: null, parent: null,
                  title: quick[0]?.text.slice(0, 45) || "Quick question", messages: quick};
                update((s) => s.chats.push(saved));
                openChat(id, saved);
                SQuick([]);
                M(null);
              }}
              disabled={!quick.length}
            >
              {tr("Open full chat")}
              <I name="ArrowUpRight" size={16} />
            </B>
          </div>
        </>
      );
    } else if (type === "close-quick") {
      title = tr("End this temporary session?");
      body = (
        <>
          <p>{tr("Your unsent question will be discarded.")}</p>
          <div className="modal-footer">
            <B onClick={() => M({ type: "quick" })}>{tr("Keep asking")}</B>
            <B
              primary
              onClick={() => {
                SQD("");
                SQuick([]);
                M(null);
              }}
            >
              {tr("End session")}
            </B>
          </div>
        </>
      );
    }
    return (
      <Dialog key={type} title={title} close={close}>
        {body}
      </Dialog>
    );
  }
  const title =
    route === "home"
      ? "My workspace"
      : route === "workspace"
        ? "Reading workspace"
        : route === "summary"
          ? "Course summary"
          : nav.find((n) => n[0] === route)?.[2] ||
            { settings: "Settings", trash: "Archive & Trash" }[route] ||
            "My workspace";
  const currentNav = route === "workspace" ? "documents" : route === "summary" ? "overview" : route;
  function railLabel(key) {
    const label = tr(key);
    return {"aria-label": label, "data-rail-tip": expanded ? undefined : label, title: undefined};
  }
  return (
    <div className={"app " + (expanded ? "nav-expanded" : "")}>
      <aside className="sidebar">
        <button
          className="brand"
          {...railLabel("My workspace")}
          onClick={() => go("home")}
        >
          <span role="img" aria-label="AILearner" className="brand-mark" style={{"--brand-image": `url("${brandLogo}")`}} />
          {expanded && <strong>AILearner</strong>}
        </button>
        <IB
          name={expanded ? "PanelLeftClose" : "PanelLeftOpen"}
          label={tr("Toggle navigation")}
          {...railLabel(expanded ? "Collapse sidebar" : "Expand sidebar")}
          onClick={() => setExpanded(!expanded)}
        />
        <nav>
          <button
            className={route === "home" ? "active" : ""}
            onClick={() => go("home")}
            {...railLabel("My courses")}
            aria-current={route === "home" ? "page" : undefined}
          >
            <I name="House" />
            <span>{tr("My courses")}</span>
          </button>
          <div className="nav-divider" />
          {nav.map(([r, icon, label]) => (
            <button
              key={r}
              {...railLabel(label)}
              className={currentNav === r ? "active" : ""}
              aria-current={currentNav === r ? "page" : undefined}
              onClick={() => go(r)}
            >
              <I name={icon} />
              <span>{tr(label)}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            {...railLabel("Archive & Trash")}
            aria-current={route === "trash" ? "page" : undefined}
            onClick={() => go("trash")}
            className={route === "trash" ? "active" : ""}
          >
            <I name="Archive" />
            <span>{tr("Archive & Trash")}</span>
          </button>
          <button
            {...railLabel("Settings")}
            aria-current={route === "settings" ? "page" : undefined}
            onClick={() => go("settings")}
            className={route === "settings" ? "active" : ""}
          >
            <I name="Settings2" />
            <span>{tr("Settings")}</span>
          </button>
          <div className="avatar">W</div>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="top-context">
            {route !== "home" && route !== "settings" && route !== "trash" ? (
              <>
                <button
                  className="course-switch"
                  onClick={() => M({ type: "course-switch" })}
                >
                  {display(c, "name")}
                  <I name="ChevronDown" size={16} />
                </button>
                <I name="ChevronRight" size={16} />
              </>
            ) : (
              <I name="BookOpen" size={20} />
            )}
            <span>{route === "home" ? "AILearner" : tr(title)}</span>
          </div>
          <div className="top-actions">
            <button className="language-toggle" onClick={toggleLanguage}
              aria-label={language === "zh" ? "Switch to English" : "切换到中文"}
              title={language === "zh" ? "Switch to English" : "切换到中文"}>
              <I name="Languages" size={17} /><span>{language === "zh" ? "EN" : "中文"}</span>
            </button>
            <button
              aria-label={tr("Search workspace")}
              className="search-launch"
              onClick={() => {
                M({ type: "search" });
              }}
            >
              <I name="Search" size={19} />
              <span>{tr("Search anything")}</span>
              <kbd>{/Mac|iPad|iPhone/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
            </button>
            <IB
              name="Sparkles"
              label={tr("Quick Ask")}
              onClick={() => M({ type: "quick" })}
            />
          </div>
        </header>
        <main
          ref={mainRef}
          className={route === "workspace" ? "main-workspace" : ""}
        >
          {(
            {
              home,
              overview,
              documents,
              conversations,
              knowledge,
              practice,
              workspace,
              summary: summaryPage,
              settings,
              trash,
            }[route] || home
          )()}
        </main>
      </div>
      <input
        ref={file}
        hidden
        type="file"
        multiple
        accept=".pdf,.ppt,.pptx"
        onChange={(e) => {
          upload(e.target.files);
          e.target.value = "";
        }}
      />
      {modal?.type === "course-switch" ? (
        <Dialog title={tr("Switch course")} close={() => M(null)}>
          <div className="menu-list">
            {db.courses
              .filter((x) => !x.trash && !x.archived)
              .map((x) => (
                <button
                  key={x.id}
                  onClick={() => {
                    switchCourse(x.id);
                    M(null);
                  }}
                >
                  <I name={x.icon || "BookOpen"} />
                  {display(x, "name")}
                </button>
              ))}
          </div>
        </Dialog>
      ) : (
        modalBody()
      )}
      {selection && (
        <div
          className="selection-menu"
          style={{ left: selection.left, top: selection.top }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {![...db.highlights, ...refs].some((h) => sameAnchor(h, selection)) &&
            <button onClick={() => useSelection("highlight")}>{tr("Highlight")}</button>}
          <button onClick={() => useSelection("quote")}>
            {tr("Quote")}
          </button>
          <button onClick={() => useSelection("branch")}>{tr("New follow-up")}</button>
          <IB name="X" label={tr("Dismiss selection")} onClick={() => SS(null)} />
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <I name="Check" size={18} />
          {tr(toast)}
          <IB name="X" label={tr("Dismiss notification")} onClick={() => T("")} />
        </div>
      )}
    </div>
  );
}
