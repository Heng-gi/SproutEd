import React, { useState, useEffect, useRef } from "react";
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
  Orbit,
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
  Orbit,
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
import { captureTextAnchor } from "./highlights";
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
  const r = useRef();
  useEffect(() => {
    const last = document.activeElement;
    r.current.showModal();
    return () => last?.focus();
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
        <IB name="X" label="Close dialog" onClick={close} />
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
    [urls, URLs] = useState({});
  const [sourceMode, ShowSource] = useState(false);
  function C(id) {
    rawC(id);
    ShowSource(false);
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
    chat = db.chats.find((x) => x.id === chatId && !x.trash),
    parent = sourceMode ? null : db.chats.find((x) => x.id === chat?.parent),
    versions = db.summaries[c.id] || [],
    summary = versions[Math.min(version, versions.length - 1)];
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
    };
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [db.settings]);
  useEffect(() => {
    const f = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        Q("");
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
    ShowSource(true);
    const d = db.documents.find((x) => x.id === id && !x.trash);
    if (!d) return notify("Source unavailable");
    D(id);
    update((s) => (s.documents.find((x) => x.id === id).page = page));
    SFocus("split");
    SM("document");
    notify(`Opened ${d.name}, page ${page}`);
  }
  function openChat(id) {
    M(null);
    const t = db.chats.find((x) => x.id === id);
    C(id);
    setCourse(t.course);
    D(t.doc);
    SD("");
    SR([]);
    SM("chat");
    SFocus("split");
    go("workspace");
  }
  function newChat(
    document = docId,
    parentId = null,
    title = "New conversation",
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
  function select(e, origin) {
    if (e.target.closest("button,input,textarea")) return;
    const selection = window.getSelection();
    const anchor = captureTextAnchor(e.currentTarget, selection);
    if (!anchor || anchor.text.length < 3) return;
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    SS({
      ...anchor,
      doc: docId,
      page: doc?.page || 1,
      chat: origin === "doc" ? null : origin,
      left: Math.max(72, Math.min(rect.left, innerWidth - 330)),
      top: Math.max(90, rect.top - 55),
    });
  }
  function useSelection(action, sel = selection) {
    if (!sel) return;
    const old = db.highlights.find(
        (h) => h.text === sel.text && h.doc === sel.doc && h.page === sel.page
          && (h.chat || null) === (sel.chat || null)
          && (h.start === undefined || sel.start === undefined || h.start === sel.start),
      ),
      id = old?.id || uid();
    if (!old) update((s) => s.highlights.push({ id, ...sel, chats: [] }));
    if (action === "highlight") {
      SS(null);
      window.getSelection()?.removeAllRanges();
      return notify("Highlight saved");
    }
    let target = chatId;
    if (action === "branch")
      target = newChat(sel.doc, sel.chat, sel.text.slice(0, 44));
    else if (!chat) target = newChat(sel.doc);
    SR((p) => (p.some((r) => r.id === id) ? p : [...p, { id, ...sel }]));
    update((s) => {
      const h = s.highlights.find((h) => h.id === id);
      if (h && !h.chats.includes(target)) h.chats.push(target);
    });
    SS(null);
    window.getSelection()?.removeAllRanges();
  }
  function send() {
    if (!draft.trim() && !refs.length) return;
    const text = draft.trim() || "Explain the selected passages.",
      id = chat?.id || newChat();
    update((s) => {
      const t = s.chats.find((x) => x.id === id);
      if (!t.messages.length) t.title = text.slice(0, 48);
      t.messages.push({ role: "user", text, refs });
    });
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
      URLs((o) => ({ ...o, [id]: URL.createObjectURL(f) }));
      update((s) =>
        s.documents.unshift({
          id,
          course: c.id,
          name: f.name,
          type: f.name.split(".").pop().toUpperCase(),
          pages: 1,
          page: 1,
          folder: "Uncategorized",
          opened: "Today",
          demo: false,
        }),
      );
    });
    M(null);
    notify("Files added for local preview. Parsing is not connected.");
  }
  function archive(kind, id) {
    update((s) => {
      s[kind].find((x) => x.id === id).archived = true;
      if (kind === "chats") {
        const ids = new Set([id]);
        let changed = true;
        while (changed) {
          changed = false;
          s.chats.forEach((t) => {
            if (ids.has(t.parent) && !ids.has(t.id)) {
              ids.add(t.id);
              changed = true;
            }
          });
        }
        s.chats.forEach((t) => {
          if (ids.has(t.id)) t.archived = true;
        });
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
      const ids = new Set(
        kind === "chats"
          ? [id]
          : kind === "documents" && include
            ? s.chats.filter((x) => x.doc === id).map((x) => x.id)
            : [],
      );
      let change = true;
      while (change) {
        change = false;
        s.chats.forEach((x) => {
          if (ids.has(x.parent) && !ids.has(x.id)) {
            ids.add(x.id);
            change = true;
          }
        });
      }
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
                  {d.type} · {d.pages} {d.type === "PDF" ? "pages" : "slides"} ·{" "}
                  {d.folder}
                </span>
              </div>
            </button>
            <span className="doc-time">{d.opened}</span>
            <B
              icon="MessageCircle"
              onClick={() => M({ type: "doc-chats", id: d.id })}
            >
              {chats.filter((t) => t.doc === d.id && !t.parent).length}
            </B>
            <IB
              name="Ellipsis"
              label={`Options for ${d.name}`}
              onClick={() => M({ type: "doc-menu", id: d.id })}
            />
          </div>
        ))}
      </div>
    ) : (
      <Empty title="No documents here">
        Try another filter, or add a document.
      </Empty>
    );
  }
  function chatRows(items) {
    return (
      <div className="list">
        {items.map((t) => (
          <div className="list-row" key={t.id}>
            <button className="row-main" onClick={() => openChat(t.id)}>
              <I name={t.parent ? "GitBranch" : "MessageCircle"} />
              <div>
                <strong>{t.title}</strong>
                <span>
                  {db.documents.find((d) => d.id === t.doc)?.name ||
                    "Course Assistant"}
                  {t.parent ? " · Branch" : ""}
                </span>
              </div>
            </button>
            <IB
              name="Ellipsis"
              label={`Options for ${t.title}`}
              onClick={() => M({ type: "chat-menu", id: t.id })}
            />
          </div>
        ))}
      </div>
    );
  }
  function messages(t) {
    return (
      <div className="messages" onMouseUp={(e) => select(e, t.id)}>
        {!t.messages.length && (
          <Empty title="Where would you like to begin?">
            Ask a question, or select a passage in your document.
          </Empty>
        )}
        {t.messages.map((m, i) => (
          <div className={"message " + m.role} key={i}>
            <div className="message-copy">
              {m.refs?.map((r, j) => (
                <blockquote key={j}>{r.text}</blockquote>
              ))}
              {m.text
                .split("\n\n")
                .map((p, j) =>
                  j === 0 && m.role === "assistant" ? (
                    <h3 key={j}>{p}</h3>
                  ) : (
                    <p key={j}>{p}</p>
                  ),
                )}
              {m.role === "assistant" && (
                <>
                  <div className="sources">
                    {m.sources?.map((s, j) => (
                      <button key={j} onClick={() => source(s.doc, s.page)}>
                        <I name="FileText" size={15} />
                        {db.documents.find((d) => d.id === s.doc)?.name ||
                          "Source unavailable"}{" "}
                        · p.{s.page}
                      </button>
                    ))}
                  </div>
                  <div className="message-tools">
                    <IB
                      name="Copy"
                      label="Copy response"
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
                          text: m.text.slice(0, 220),
                          doc: t.doc,
                          page: doc?.page || 1,
                          chat: t.id,
                        })
                      }
                    >
                      <I name="GitBranch" size={16} />
                      Explore a branch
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
        <Empty title="Sources alongside your thinking">
          Open a reference to read the document here.
        </Empty>
      );
    if (!doc.demo)
      return doc.type === "PDF" && urls[doc.id] ? (
        <iframe className="pdf-frame" title={doc.name} src={urls[doc.id]} />
      ) : (
        <Empty title={doc.name}>
          {doc.type === "PDF"
            ? "Reselect your file to preview it after a refresh."
            : "PPT/PPTX rendering needs a conversion service. The file has been added to your document list."}
          <B onClick={() => file.current.click()}>Choose a file</B>
        </Empty>
      );
    const mpi = ["mpi", "mpi2"].includes(doc.id);
    return (
      <HighlightedDocument
        highlights={db.highlights.filter(h => h.doc === doc.id && h.page === doc.page && !h.chat)}
        onOpenHighlight={id => M({type: "highlight", id})}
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
          "YOUR LEARNING SPACE",
          "A little more understanding, every day.",
          "Pick up where you left off, or start something new.",
          <B primary icon="Plus" onClick={() => M({ type: "new-course" })}>
            New course
          </B>,
        )}
        <div className="section-title">
          <h2>My courses</h2>
          <span>
            {db.courses.filter((x) => !x.trash && !x.archived).length} courses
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
                    label={`Options for ${x.name}`}
                    onClick={() => M({ type: "course-menu", id: x.id })}
                  />
                </div>
                <button
                  className="course-card-body"
                  onClick={() => switchCourse(x.id)}
                >
                  <h2>{x.name}</h2>
                  <p>{x.description}</p>
                  <div>
                    {
                      db.documents.filter((d) => d.course === x.id && !d.trash)
                        .length
                    }{" "}
                    documents
                    <I name="ArrowUpRight" size={19} />
                  </div>
                </button>
              </div>
            ))}
        </div>
        <section className="section">
          <div className="section-title">
            <h2>Continue learning</h2>
            <span>Recently opened</span>
          </div>
          <button className="continue-row" onClick={() => openDoc("mpi")}>
            <span className="file-icon">
              <I name="FileText" size={26} />
            </span>
            <div>
              <h3>MPI collective communication</h3>
              <p>Parallel Programming · 6_MPI.pdf, page 32</p>
            </div>
            <span className="resume">
              Continue
              <I name="ArrowRight" size={18} />
            </span>
          </button>
        </section>
        <section className="section">
          <h2>Recent activity</h2>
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
              <span>{t}</span>
              <span className="muted">{i ? "Yesterday" : "Today"}</span>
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
          "COURSE OVERVIEW",
          c.name,
          c.description,
          <IB
            name="Ellipsis"
            label="Course options"
            onClick={() => M({ type: "course-menu", id: c.id })}
          />,
        )}
        <div className="overview-line">
          <span>
            <strong>{docs.length}</strong> documents
          </span>
          <span>
            <strong>{ks.length}</strong> knowledge points
          </span>
          <span>
            {db.practice.filter((p) => p.course === c.id).length} practice
            sessions
          </span>
        </div>
        <section className="summary-preview">
          <div className="section-title">
            <h2>Everything starts to connect.</h2>
            <I name="Sparkles" size={22} />
          </div>
          <p>
            {summary?.text ||
              "Add course materials to begin building your course summary."}
          </p>
          <div className="summary-topics">
            {ks.slice(0, 3).map((k) => (
              <button
                key={k.id}
                onClick={() => M({ type: "knowledge", id: k.id })}
              >
                {k.name}
                <I name="ArrowUpRight" size={15} />
              </button>
            ))}
          </div>
          <div className="summary-bottom">
            <button className="link" onClick={() => go("summary")}>
              View full summary <I name="ArrowRight" size={17} />
            </button>
            <span>{versions.length} saved versions</span>
          </div>
        </section>
        <section className="section">
          <h2>Continue learning</h2>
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
                <p>
                  Page {docs[0].page} of {docs[0].pages}
                </p>
              </div>
              <span className="resume">
                Continue
                <I name="ArrowRight" size={18} />
              </span>
            </button>
          ) : (
            <Empty title="Make room for a new idea">
              Add your first document.
            </Empty>
          )}
        </section>
        <section className="section">
          <h2>A good place to start</h2>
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
                {label}
                <I name="ArrowUpRight" size={17} />
              </button>
            ))}
          </div>
        </section>
        <section className="section">
          <div className="section-title">
            <h2>Recent conversations</h2>
            <button className="link" onClick={() => go("conversations")}>
              View all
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
          c.name,
          "Your course, in documents.",
          "A home for the material you’re making sense of.",
          <B primary icon="Plus" onClick={() => M({ type: "upload" })}>
            Add documents
          </B>,
        )}
        <div className="toolbar">
          <label className="search-input">
            <I name="Search" />
            <input
              aria-label="Search documents"
              placeholder="Search documents"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
          </label>
          <select
            aria-label="Folder filter"
            value={folder}
            onChange={(e) => SFolder(e.target.value)}
          >
            {["All folders", "Uncategorized", ...db.folders].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <IB
            name="FolderPlus"
            label="New folder"
            onClick={() => M({ type: "new-folder" })}
          />
          <div className="view-switch">
            <IB
              name="List"
              label="List view"
              aria-pressed={!grid}
              onClick={() => G(false)}
            />
            <IB
              name="LayoutGrid"
              label="Grid view"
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
              {f}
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
          Drop PDF, PPT, or PPTX files anywhere here.
        </p>
      </div>
    );
  }
  function conversations() {
    return (
      <div className="page">
        {heading(
          c.name,
          "Follow your curiosity.",
          "Every question has a place. Every branch keeps its context.",
          <B
            primary
            icon="Plus"
            onClick={() => {
              D(null);
              newChat(null);
            }}
          >
            New conversation
          </B>,
        )}
        <label className="search-input standalone">
          <I name="Search" />
          <input
            aria-label="Search conversations"
            placeholder="Search titles, questions, and answers"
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
              {f}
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
                (t.title + " " + t.messages.map((m) => m.text).join(" "))
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              );
            return (
              ts.length > 0 && (
                <section className="section" key={g}>
                  <h2>{g}</h2>
                  {chatRows(ts.filter((t) => !t.parent || query))}
                  {!query &&
                    ts
                      .filter(
                        (t) =>
                          !t.parent && chats.some((x) => x.parent === t.id),
                      )
                      .map((t) => (
                        <details className="branch-details" key={t.id}>
                          <summary>Explore branches in “{t.title}”</summary>
                          {chatRows(chats.filter((x) => x.parent === t.id))}
                        </details>
                      ))}
                </section>
              )
            );
          })}
        {!chats.length && (
          <Empty title="Start with a question">
            Conversations will be saved here.
          </Empty>
        )}
      </div>
    );
  }
  function knowledge() {
    return (
      <div className="page">
        {heading(
          c.name,
          "Ideas that stay with you.",
          "Knowledge connected to the places you learned it.",
          <B icon="Combine" onClick={() => M({ type: "merge" })}>
            Organize knowledge
          </B>,
        )}
        <label className="search-input standalone">
          <I name="Search" />
          <input
            aria-label="Search knowledge"
            placeholder="Find a concept"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <div className="knowledge-list">
          {ks
            .filter((k) => k.name.toLowerCase().includes(query.toLowerCase()))
            .map((k, i) => (
              <button
                key={k.id}
                onClick={() => M({ type: "knowledge", id: k.id })}
              >
                <span className="index">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h2>{k.name}</h2>
                  <p>{k.description}</p>
                  <span>
                    {k.docs.length} sources · {k.related.length} related
                    concepts
                  </span>
                </div>
                <I name="ArrowUpRight" />
              </button>
            ))}
        </div>
        {!ks.length && (
          <Empty title="Let ideas grow">
            Your course concepts will appear here as you learn.
          </Empty>
        )}
        {undo && (
          <div className="inline-notice">
            Knowledge points merged.
            <button
              onClick={() => {
                update((s) => (s.knowledge = undo));
                U(null);
                notify("Merge undone");
              }}
            >
              Undo merge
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
            c.name,
            "Make understanding stick.",
            "Practice stays within this course.",
          )}
          <Empty title="A fresh question bank">
            Add course questions to start practicing. The included examples
            belong to Parallel Programming.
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
              Leave practice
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
            {q.topic} · {q.kind}
          </div>
          <h1>{q.prompt}</h1>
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
                  {o}
                  {checked && q.answer === i && <I name="Check" />}
                </button>
              ))}
            </div>
          ) : (
            <textarea
              className="written-answer"
              aria-label="Your answer"
              placeholder="Write your reasoning…"
              value={answer ?? ""}
              onChange={(e) => A(e.target.value)}
              disabled={checked}
            />
          )}
          <p className="muted">Practice example based on {q.source}</p>
          {checked && (
            <div className="answer-feedback">
              <h2>
                {q.options
                  ? answer === q.answer
                    ? "That’s right."
                    : "Let’s look at the reasoning."
                  : "Compare your reasoning"}
              </h2>
              <p>{q.explanation}</p>
              {!q.options && (
                <p className="muted">
                  Reference feedback only. Live AI grading is not connected.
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
                ? "Finish practice"
                : "Next question"
              : "Check answer"}
            <I name="ArrowRight" size={18} />
          </B>
        </div>
      );
    }
    return (
      <div className="page">
        {heading(
          c.name,
          "Make understanding stick.",
          "Find a question. Test an idea. Learn from the answer.",
          <B primary icon="Play" onClick={() => startPractice()}>
            Start practice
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
              {t}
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
                    <h3>Course practice</h3>
                    <p>
                      {p.date} · {p.results.length} questions
                    </p>
                  </div>
                  <strong>
                    {p.score === null ? "Unscored" : p.score + "%"}
                  </strong>
                </div>
              ))}
            {!db.practice.some((p) => p.course === c.id) && (
              <Empty title="Your progress starts here">
                Complete a session to see your history.
              </Empty>
            )}
          </>
        ) : tab === "Personalized" ? (
          <div className="summary-preview">
            <h2>A little practice, where it matters.</h2>
            <p>Choose a focus for your next session.</p>
            <select id="practice-topic" aria-label="Practice topic">
              {["All topics", ...ks.map((k) => k.name)].map((t) => (
                <option key={t}>{t}</option>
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
                Build a session
              </B>
            </div>
          </div>
        ) : (
          <>
            <label className="search-input standalone">
              <I name="Search" />
              <input
                aria-label="Search questions"
                placeholder="Search example questions"
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
            </label>
            <p className="muted">
              Course-based examples · Live question search is not connected.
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
                (q.title + q.topic).toLowerCase().includes(query.toLowerCase()),
              )
              .map((q) => (
                <div className="question-row" key={q.id}>
                  <div className="grow">
                    <div className="eyebrow">{q.topic}</div>
                    <h2>{q.title}</h2>
                    <p>{q.prompt}</p>
                    <span className="muted">
                      {q.kind} · {q.source}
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
                          ? "Remove from bank"
                          : "Save to bank"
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
                    <B onClick={() => startPractice([q])}>Try question</B>
                  </div>
                </div>
              ))}
            {tab === "My question bank" && !db.questions.length && (
              <Empty title="Keep a good question close">
                Save examples to build your question bank.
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
      <div className={"workspace focus-" + focus + " mobile-" + mobile}>
        <div className="workspace-path">
          <button
            onClick={() => {
              C(chats.find((t) => t.doc === docId && !t.parent)?.id);
              SFocus("split");
            }}
          >
            {doc?.name || "Course Assistant"}
          </button>
          {ancestors.map((t, i) => (
            <React.Fragment key={t.id}>
              <I name="ChevronRight" size={15} />
              <button
                className={i === ancestors.length - 1 ? "current" : ""}
                onClick={() => C(t.id)}
              >
                {t.title}
              </button>
            </React.Fragment>
          ))}
          <span className="grow" />
          <span className="demo-label">Demo workspace</span>
        </div>
        <div className="mobile-switch">
          <button
            className={mobile === "document" ? "active" : ""}
            onClick={() => SM("document")}
          >
            Source
          </button>
          <button
            className={mobile === "chat" ? "active" : ""}
            onClick={() => SM("chat")}
          >
            Conversation
          </button>
        </div>
        <div className="split-workspace" ref={split}>
          {parent &&
            ancestors.slice(0, -1).map((t) => (
              <button
                className="ancestor-strip"
                key={t.id}
                title={t.title}
                onClick={() => C(t.id)}
              >
                <I name="ChevronRight" size={13} />
              </button>
            ))}
          <section className="reader-panel">
            <div className="panel-head">
              <span>{parent ? parent.title : doc?.name || "Sources"}</span>
              <div>
                {parent && (
                  <IB
                    name="FileText"
                    label="Return to document"
                    onClick={() => C(ancestors[0]?.id)}
                  />
                )}
                <IB
                  name="ListTree"
                  label="Document outline"
                  onClick={() => M({ type: "outline" })}
                />
                <IB
                  name={focus === "document" ? "Minimize2" : "Maximize2"}
                  label="Maximize source panel"
                  onClick={() =>
                    SFocus(focus === "document" ? "split" : "document")
                  }
                />
              </div>
            </div>
            <div
              className="reader-scroll"
              key={`${docId}-${doc?.page}-${parent?.id || "doc"}`}
            >
              {parent ? messages(parent) : paper()}
            </div>
            {!parent && doc?.demo && (
              <div className="reader-controls">
                <IB
                  name="ChevronLeft"
                  label="Previous page"
                  onClick={() => page(doc.page - 1)}
                />
                <label>
                  <input
                    aria-label="Page number"
                    type="number"
                    min="1"
                    max={doc.pages}
                    value={doc.page}
                    onChange={(e) => page(Number(e.target.value) || 1)}
                  />{" "}
                  / {doc.pages}
                </label>
                <IB
                  name="ChevronRight"
                  label="Next page"
                  onClick={() => page(doc.page + 1)}
                />
                <span className="control-divider" />
                <IB
                  name="Minus"
                  label="Zoom out"
                  onClick={() => Z(Math.max(70, zoom - 10))}
                />
                <span>{zoom}%</span>
                <IB
                  name="Plus"
                  label="Zoom in"
                  onClick={() => Z(Math.min(150, zoom + 10))}
                />
              </div>
            )}
          </section>
          <div
            className="splitter"
            role="separator"
            aria-label="Resize panels"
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
              <span>{chat?.title || "New conversation"}</span>
              <div>
                <IB
                  name="History"
                  label="All conversations"
                  onClick={() => H(!history)}
                />
                <IB
                  name="SquarePen"
                  label="New document conversation"
                  onClick={() => newChat()}
                />
                <IB
                  name={focus === "chat" ? "Minimize2" : "Maximize2"}
                  label="Maximize conversation"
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
                      {t.title}
                    </button>
                  ))}
                </div>
              ) : (
                <select
                  aria-label="Switch branch"
                  value={chatId}
                  onChange={(e) => C(e.target.value)}
                >
                  {siblings.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              ))}
            <div className="chat-scroll" key={chatId}>
              {chat ? (
                messages(chat)
              ) : (
                <Empty title="A question is a good beginning.">
                  Ask about this document, or highlight a passage.
                </Empty>
              )}
              {busy && (
                <p className="thinking">Preparing an example response…</p>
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
                      label="Remove quote"
                      onClick={() => SR(refs.filter((x) => x.id !== r.id))}
                    />
                  </div>
                ))}
                <textarea
                  aria-label="Message"
                  placeholder={
                    parent ? "Explore this idea…" : "Ask about this document…"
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
                    label="Add reference"
                    onClick={() =>
                      notify(
                        "Select text in a document or conversation, then choose Ask AI.",
                      )
                    }
                  />
                  <span>Course context</span>
                  <button
                    className="send-button"
                    aria-label="Send message"
                    disabled={busy || (!draft.trim() && !refs.length)}
                    onClick={send}
                  >
                    <I name="ArrowUp" size={20} />
                  </button>
                </div>
              </div>
              <div className="composer-note">
                Demo responses · Always check the original source
              </div>
            </div>
          </section>
        </div>
        {history && (
          <aside className="history-drawer">
            <div className="modal-head">
              <h2>Conversations</h2>
              <IB name="X" label="Close history" onClick={() => H(false)} />
            </div>
            <B
              icon="Plus"
              onClick={() => {
                newChat();
                H(false);
              }}
            >
              New conversation
            </B>
            {chatRows(chats.filter((t) => t.doc === docId))}
          </aside>
        )}
      </div>
    );
  }
  function summaryPage() {
    return (
      <div className="page summary-page">
        {heading(
          c.name,
          "The bigger picture.",
          "Your course, connected and always yours to refine.",
          <select
            aria-label="Summary version"
            value={version}
            onChange={(e) => V(Number(e.target.value))}
          >
            {versions.map((v, i) => (
              <option key={v.id} value={i}>
                Version {versions.length - i} · {v.date}
              </option>
            ))}
          </select>,
        )}
        <div className="summary-actions">
          <B icon="MessageCircle" onClick={() => M({ type: "quick" })}>
            Ask AI
          </B>
          <B icon="Pencil" onClick={() => M({ type: "edit-summary" })}>
            Edit
          </B>
          <B
            icon={summary?.locked ? "LockKeyhole" : "Unlock"}
            onClick={() => {
              if (!summary) return;
              update(
                (s) => (s.summaries[c.id][version].locked = !summary.locked),
              );
            }}
          >
            {summary?.locked ? "Locked" : "Lock summary"}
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
            Update summary
          </B>
        </div>
        <section className="summary-body">
          <h2>Course introduction</h2>
          <p>
            {summary?.text ||
              "No summary yet. Add your materials and create a first version."}
          </p>
          <h2>Chapter structure</h2>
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
              {t}
              <I name="ArrowUpRight" size={18} />
            </button>
          ))}
          <h2>Core knowledge</h2>
          <div className="summary-topics">
            {ks.map((k) => (
              <button
                key={k.id}
                onClick={() => M({ type: "knowledge", id: k.id })}
              >
                {k.name}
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
          "YOUR WORKSPACE",
          "Make yourself at home.",
          "Small adjustments for the way you like to learn.",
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
                {t}
              </a>
            ))}
          </nav>
          <div className="settings-content">
            <section id="setting-Appearance">
              <h2>Appearance</h2>
              <div className="setting-row">
                <div>
                  <h3>Theme</h3>
                  <p>A quieter place to focus.</p>
                </div>
                <select
                  aria-label="Theme"
                  value={db.settings.theme}
                  onChange={(e) =>
                    update((s) => (s.settings.theme = e.target.value))
                  }
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </select>
              </div>
              <div className="setting-row">
                <div>
                  <h3>Text size</h3>
                  <p>Comfortable, readable, yours.</p>
                </div>
                <select
                  aria-label="Text size"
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
                A little more understanding, every day.
              </div>
            </section>
            <section id="setting-AI models">
              <h2>AI models</h2>
              <div className="setting-row">
                <div>
                  <h3>Assistant</h3>
                  <p>Prepared responses for this prototype.</p>
                </div>
                <span>Demo assistant</span>
              </div>
              <B
                icon="Settings2"
                onClick={() =>
                  notify(
                    "Live model configuration will be added when the backend is connected.",
                  )
                }
              >
                Model configuration
              </B>
            </section>
            <section id="setting-Retrieval">
              <h2>Retrieval</h2>
              <p>
                Answers use the current course as their context. Source
                references stay connected to documents and page numbers.
              </p>
              <div className="setting-row">
                <h3>Search scope</h3>
                <span>Current course</span>
              </div>
            </section>
            <section id="setting-Personalization">
              <h2>Personalization</h2>
              <p>
                Desktop-first workspace. English interface. Course-level
                knowledge stays independent.
              </p>
            </section>
            <section id="setting-Privacy & data">
              <h2>Privacy & data</h2>
              <p>
                Prototype changes are stored in this browser. Uploaded file
                previews last until the page is closed. No live AI requests are
                sent.
              </p>
              <div className="setting-row">
                <h3>Workspace export</h3>
                <B icon="Download" onClick={exportData}>
                  Export ZIP + JSON
                </B>
              </div>
              <div className="setting-row">
                <h3>Recovery period</h3>
                <span>30 days</span>
              </div>
              <B icon="Trash2" onClick={() => go("trash")}>
                Open Archive & Trash
              </B>
            </section>
            <section id="setting-About">
              <h2>About</h2>
              <p>Personal Learning Assistant · Frontend prototype</p>
              <p>
                Typography and neutral surfaces informed by the open-source
                DeepTutor project.
              </p>
              <a
                className="link"
                href="https://github.com/HKUDS/DeepTutor"
                target="_blank"
                rel="noreferrer"
              >
                Explore DeepTutor <I name="ArrowUpRight" size={16} />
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
          "WORKSPACE",
          "Room to change your mind.",
          "Deleted items can be restored for 30 days.",
        )}
        <div className="tabs">
          {["All", "Trash", "Archive"].map((t) => (
            <button
              key={t}
              className={filter === t ? "active" : ""}
              onClick={() => F(t)}
            >
              {t}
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
                        ? "Folder"
                        : "MessageCircle"
                  }
                />
                <div className="grow">
                  <h3>{x.name || x.title}</h3>
                  <p>
                    {kind} · {x.trash ? "In Trash" : "Archived"}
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
                  Restore
                </B>
              </div>
            )),
        )}
        {!["courses", "documents", "chats"].some((k) =>
          db[k].some((x) => x.trash || x.archived),
        ) && (
          <Empty title="Everything is where you left it">
            Archived and deleted items will appear here.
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
          ? "Create a course"
          : type === "new-folder"
            ? "Create a folder"
            : "Rename";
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
            Name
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
              Description
              <textarea
                name="description"
                placeholder="What are you learning?"
              />
            </label>
          )}
          <div className="modal-footer">
            <B onClick={close} type="button">
              Cancel
            </B>
            <B primary type="submit">
              {type === "rename" ? "Save" : "Create"}
            </B>
          </div>
        </form>
      );
    } else if (type === "upload") {
      title = "Add course documents";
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
            <h2>A new starting point.</h2>
            <p>Drop PDF, PPT, or PPTX files here.</p>
            <B primary onClick={() => file.current.click()}>
              Choose files
            </B>
          </div>
          <p className="muted">
            Files are kept in this browser session for preview. Parsing and AI
            indexing will be connected later.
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
      title = item?.name || item?.title;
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
            Rename
          </button>
          {kind === "documents" && (
            <button onClick={() => M({ type: "move", id: item.id })}>
              <I name="FolderInput" />
              Move to folder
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
              Open course
            </button>
          )}
          <button onClick={() => archive(kind, item.id)}>
            <I name="Archive" />
            Archive
          </button>
          <button onClick={() => remove(kind, item.id)}>
            <I name="Trash2" />
            Move to Trash
          </button>
        </div>
      );
    } else if (type === "move") {
      title = "Move to folder";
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
              {f}
            </button>
          ))}
        </div>
      );
    } else if (type === "delete") {
      title = "Move to Trash?";
      body = (
        <>
          <p>
            You can restore this item within 30 days.
            {modal.kind === "chats"
              ? " Its child conversations will also move to Trash."
              : ""}
          </p>
          {modal.kind === "documents" && (
            <label className="check-label">
              <input type="checkbox" id="delete-associated" />
              Also delete associated conversations
            </label>
          )}
          <div className="modal-footer">
            <B onClick={close}>Cancel</B>
            <B
              primary
              onClick={() =>
                confirmRemove(
                  document.querySelector("#delete-associated")?.checked,
                )
              }
            >
              Move to Trash
            </B>
          </div>
        </>
      );
    } else if (type === "doc-chats") {
      title = "Document conversations";
      body = (
        <>
          <h3>Created from this document</h3>
          {chatRows(chats.filter((x) => x.doc === modal.id && !x.parent))}
          <h3>Also referenced in</h3>
          {chatRows(
            chats.filter(
              (x) =>
                x.doc !== modal.id &&
                x.messages.some((m) =>
                  m.sources?.some((s) => s.doc === modal.id),
                ),
            ),
          )}
        </>
      );
    } else if (type === "search") {
      title = modal.scope ? "Search this course" : "Search your workspace";
      const needle = query.toLowerCase(),
        match = (s) => s.toLowerCase().includes(needle);
      body = (
        <>
          <label className="search-input">
            <I name="Search" />
            <input
              autoFocus
              aria-label="Search workspace"
              placeholder="Courses, documents, conversations, knowledge…"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            <kbd>Ctrl K</kbd>
          </label>
          <div className="search-results">
            {query ? (
              <>
                {" "}
                {!modal.scope &&
                  db.courses
                    .filter((x) => !x.trash && match(x.name))
                    .map((x) => (
                      <button
                        key={x.id}
                        onClick={() => {
                          switchCourse(x.id);
                          M(null);
                        }}
                      >
                        <I name="Folder" />
                        <span>
                          {x.name}
                          <small>Course</small>
                        </span>
                      </button>
                    ))}
                {db.documents
                  .filter(
                    (x) =>
                      !x.trash &&
                      (!modal.scope || x.course === c.id) &&
                      match(x.name),
                  )
                  .map((x) => (
                    <button
                      key={x.id}
                      onClick={() => {
                        openDoc(x.id);
                        M(null);
                      }}
                    >
                      <I name="FileText" />
                      <span>
                        {x.name}
                        <small>Document</small>
                      </span>
                    </button>
                  ))}
                {db.chats
                  .filter(
                    (x) =>
                      !x.trash &&
                      (!modal.scope || x.course === c.id) &&
                      match(
                        x.title + " " + x.messages.map((m) => m.text).join(" "),
                      ),
                  )
                  .map((x) => (
                    <button
                      key={x.id}
                      onClick={() => {
                        openChat(x.id);
                        M(null);
                      }}
                    >
                      <I name="MessageCircle" />
                      <span>
                        {x.title}
                        <small>
                          {x.messages
                            .find((m) => match(m.text))
                            ?.text.slice(0, 100) || "Conversation"}
                        </small>
                      </span>
                    </button>
                  ))}
                {db.knowledge
                  .filter(
                    (x) => (!modal.scope || x.course === c.id) && match(x.name),
                  )
                  .map((x) => (
                    <button
                      key={x.id}
                      onClick={() => M({ type: "knowledge", id: x.id })}
                    >
                      <I name="BookOpen" />
                      <span>
                        {x.name}
                        <small>Knowledge</small>
                      </span>
                    </button>
                  ))}
              </>
            ) : (
              <p className="muted">
                Your next connection might be a search away.
              </p>
            )}
          </div>
        </>
      );
    } else if (type === "knowledge") {
      const k = db.knowledge.find((x) => x.id === modal.id);
      title = k.name;
      body = (
        <>
          <p className="lead">{k.description}</p>
          <h3>Source documents</h3>
          {docRows(
            db.documents.filter((d) => k.docs.includes(d.id) && !d.trash),
          )}
          <h3>Related concepts</h3>
          <div className="summary-topics">
            {db.knowledge
              .filter((x) => k.related.includes(x.id))
              .map((x) => (
                <button
                  key={x.id}
                  onClick={() => M({ type: "knowledge", id: x.id })}
                >
                  {x.name}
                </button>
              ))}
          </div>
          <label>
            Your notes
            <textarea
              aria-label="Knowledge notes"
              value={k.note}
              onChange={(e) =>
                update(
                  (s) =>
                    (s.knowledge.find((x) => x.id === k.id).note =
                      e.target.value),
                )
              }
              placeholder="Make this idea your own…"
            />
          </label>
          <B
            primary
            onClick={() => {
              D(k.docs[0]);
              newChat(k.docs[0], null, k.name);
              SD("Explain " + k.name);
              M(null);
            }}
          >
            Ask about this concept
          </B>
        </>
      );
    } else if (type === "merge") {
      title = "Organize knowledge";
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
            Review related concepts before combining them. In the full app,
            high-confidence synonym matches can merge automatically, with undo.
          </p>
          {["from", "into"].map((n) => (
            <label key={n}>
              {n === "from" ? "Merge this concept" : "Into this concept"}
              <select name={n}>
                {ks.map((k) => (
                  <option value={k.id} key={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div className="modal-footer">
            <B primary type="submit" disabled={ks.length < 2}>
              Merge concepts
            </B>
          </div>
        </form>
      );
    } else if (type === "edit-summary") {
      title = "Edit course summary";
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
            aria-label="Summary text"
            defaultValue={summary?.text || ""}
            required
          />
          <div className="modal-footer">
            <B primary type="submit">
              Save as new version
            </B>
          </div>
        </form>
      );
    } else if (type === "outline") {
      title = "Document outline";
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
              {name}
              <span className="muted">{n}</span>
            </button>
          ))}
        </div>
      );
    } else if (type === "highlight") {
      const h = db.highlights.find((x) => x.id === modal.id);
      title = "Explore this passage";
      body = h ? (
        <>
          <blockquote>{h.text}</blockquote>
          <h3>Related conversations</h3>
          {chatRows(db.chats.filter((t) => h.chats.includes(t.id) && !t.trash))}
          <div className="modal-footer">
            <B
              onClick={() => {
                useSelection("quote", h);
                M(null);
              }}
            >
              Ask AI
            </B>
            <B
              primary
              onClick={() => {
                useSelection("branch", { ...h, chat: null });
                M(null);
              }}
            >
              Ask New AI
            </B>
          </div>
          <B
            icon="Trash2"
            onClick={() => M({ type: "delete-highlight", id: h.id })}
          >
            Remove highlight
          </B>
        </>
      ) : (
        <p>This example highlight has no saved associations.</p>
      );
    } else if (type === "delete-highlight") {
      const h = db.highlights.find((x) => x.id === modal.id);
      title = "Remove highlight?";
      const anchored = db.chats.filter(
        (t) =>
          h.chats.includes(t.id) &&
          t.parent &&
          !db.highlights.some((x) => x.id !== h.id && x.chats.includes(t.id)),
      );
      body = (
        <>
          <p>
            {anchored.length
              ? "This is the last anchor for a branch. Choose whether to keep its conversation or move it and its descendants to Trash."
              : "The linked conversations will remain available."}
          </p>
          <B
            onClick={() => {
              update(
                (s) =>
                  (s.highlights = s.highlights.filter((x) => x.id !== h.id)),
              );
              M(null);
            }}
          >
            Remove highlight only
          </B>
          {anchored.length > 0 && (
            <B
              primary
              onClick={() => {
                update((s) => {
                  s.highlights = s.highlights.filter((x) => x.id !== h.id);
                  const ids = new Set(anchored.map((t) => t.id));
                  let changed = true;
                  while (changed) {
                    changed = false;
                    s.chats.forEach((t) => {
                      if (ids.has(t.parent) && !ids.has(t.id)) {
                        ids.add(t.id);
                        changed = true;
                      }
                    });
                  }
                  s.chats.forEach((t) => {
                    if (ids.has(t.id)) t.trash = true;
                  });
                });
                M(null);
                notify("Branch moved to Trash");
              }}
            >
              Also delete anchored branches
            </B>
          )}
        </>
      );
    } else if (type === "quick") {
      title = "Quick Ask";
      body = (
        <>
          <p className="muted">
            A space for a passing question. Close to end this temporary session.
          </p>
          <div className="quick-messages">
            {quick.length ? (
              quick.map((m, i) => (
                <div key={i} className={"quick-message " + m.role}>
                  {m.text}
                </div>
              ))
            ) : (
              <Empty title="What’s on your mind?">
                Explore a quick question without adding to your history.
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
                  text: "Start with one concrete example, then test the idea against your course materials. This is a prepared prototype response.",
                },
              ]);
              SQD("");
            }}
          >
            <label className="search-input">
              <input
                aria-label="Quick question"
                placeholder="Ask a quick question…"
                value={quickDraft}
                onChange={(e) => SQD(e.target.value)}
              />
              <button className="send-button" aria-label="Send quick question">
                <I name="ArrowUp" />
              </button>
            </label>
          </form>
          <div className="modal-footer">
            <B
              onClick={() => {
                const id = uid();
                update((s) =>
                  s.chats.push({
                    id,
                    course: c.id,
                    doc: null,
                    parent: null,
                    title: quick[0]?.text.slice(0, 45) || "Quick question",
                    messages: quick,
                  }),
                );
                openChat(id);
                SQuick([]);
                M(null);
              }}
              disabled={!quick.length}
            >
              Open full chat
              <I name="ArrowUpRight" size={16} />
            </B>
          </div>
        </>
      );
    } else if (type === "close-quick") {
      title = "End this temporary session?";
      body = (
        <>
          <p>Your unsent question will be discarded.</p>
          <div className="modal-footer">
            <B onClick={() => M({ type: "quick" })}>Keep asking</B>
            <B
              primary
              onClick={() => {
                SQD("");
                SQuick([]);
                M(null);
              }}
            >
              End session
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
  return (
    <div className={"app " + (expanded ? "nav-expanded" : "")}>
      <aside className="sidebar">
        <button
          className="brand"
          title="My workspace"
          onClick={() => go("home")}
        >
          <I name="Orbit" size={29} />
          {expanded && <strong>Learning space</strong>}
        </button>
        <IB
          name={expanded ? "PanelLeftClose" : "PanelLeftOpen"}
          label="Toggle navigation"
          onClick={() => setExpanded(!expanded)}
        />
        <nav>
          <button
            className={route === "home" ? "active" : ""}
            onClick={() => go("home")}
            title="My courses"
          >
            <I name="House" />
            <span>My courses</span>
          </button>
          <div className="nav-divider" />
          {nav.map(([r, icon, label]) => (
            <button
              key={r}
              title={label}
              className={
                route === r || (r === "documents" && route === "workspace")
                  ? "active"
                  : ""
              }
              onClick={() => go(r)}
            >
              <I name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button title="Quick Ask" onClick={() => M({ type: "quick" })}>
            <I name="Sparkles" />
            <span>Quick Ask</span>
          </button>
          <button
            title="Archive & Trash"
            onClick={() => go("trash")}
            className={route === "trash" ? "active" : ""}
          >
            <I name="Archive" />
            <span>Archive & Trash</span>
          </button>
          <button
            title="Settings"
            onClick={() => go("settings")}
            className={route === "settings" ? "active" : ""}
          >
            <I name="Settings2" />
            <span>Settings</span>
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
                  {c.name}
                  <I name="ChevronDown" size={16} />
                </button>
                <I name="ChevronRight" size={16} />
              </>
            ) : (
              <I name="BookOpen" size={20} />
            )}
            <span>{title}</span>
          </div>
          <div className="top-actions">
            <button
              aria-label="Search workspace"
              className="search-launch"
              onClick={() => {
                Q("");
                M({ type: "search" });
              }}
            >
              <I name="Search" size={19} />
              <span>Search anything</span>
              <kbd>Ctrl K</kbd>
            </button>
            <IB
              name="Sparkles"
              label="Quick Ask"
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
        <Dialog title="Switch course" close={() => M(null)}>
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
                  {x.name}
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
          <button onClick={() => useSelection("highlight")}>Highlight</button>
          <button onClick={() => useSelection("quote")}>
            {selection.chat === chatId ? "Quote" : "Ask AI"}
          </button>
          <button onClick={() => useSelection("branch")}>Ask New AI</button>
          <IB name="X" label="Dismiss selection" onClick={() => SS(null)} />
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <I name="Check" size={18} />
          {toast}
          <IB name="X" label="Dismiss notification" onClick={() => T("")} />
        </div>
      )}
    </div>
  );
}
