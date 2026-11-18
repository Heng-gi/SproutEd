import React, { useState } from "react";
import { BookOpen, FileText, Folder, MessageCircle, Search } from "lucide-react";
import {useLanguage} from "./language";

export function WorkspaceSearch({ db, courseId, openCourse, openDocument, openChat, openKnowledge }) {
  const [query, setQuery] = useState("");
  const {t, display, aliases} = useLanguage();
  const term = query.trim().normalize("NFKC").toLowerCase();
  const matches = (value) => value?.normalize("NFKC").toLowerCase().includes(term);
  const available = (item) => !item.trash && !item.archived && !item.merged && (!courseId || item.course === courseId);
  const groups = [
    !courseId && { name: "Courses", icon: Folder, open: openCourse, items: db.courses
      .filter((item) => !item.trash && !item.archived)
      .map((item) => ({id: item.id, title: display(item, "name"), detail: display(item, "description"),
        keywords: [item.name, item.description, aliases(item, "name")].join(" ")})) },
    { name: "Documents", icon: FileText, open: openDocument, items: db.documents.filter(available)
      .map((item) => ({id: item.id, title: item.name, detail: ["Lectures", "Papers", "Uncategorized"].includes(item.folder) ? t(item.folder) : item.folder, keywords: item.folder})) },
    { name: "Conversations", icon: MessageCircle, open: openChat, items: db.chats.filter(available)
      .map((item) => ({id: item.id, title: display(item, "title"), keywords: [item.title, aliases(item, "title")].join(" "),
        detail: term && item.messages.find((m) => matches(m.text))?.text || ""})) },
    { name: "Knowledge", icon: BookOpen, open: openKnowledge, items: db.knowledge.filter(available)
      .map((item) => ({id: item.id, title: display(item, "name"), detail: display(item, "description"),
        keywords: [item.name, item.description, aliases(item, "name")].join(" ")})) },
  ].filter(Boolean).map((group) => ({...group, items: term
    ? group.items.filter((item) => matches(item.title) || matches(item.detail) || matches(item.keywords))
    : group.items.slice(0, 2)})).filter((group) => group.items.length);

  return <>
    <div className="search-input workspace-search-input">
      <Search size={20} aria-hidden="true" />
      <input type="search" autoFocus aria-label={t("Search workspace")}
        placeholder={t("Courses, documents, conversations, knowledge…")} value={query}
        onChange={(event) => setQuery(event.target.value)} />
    </div>
    <div className="workspace-results">
      {groups.map(({name, icon: Icon, items, open}) => <section key={name}>
        <h3>{t(name)}</h3>
        {items.map((item) => <button type="button" key={item.id} onClick={() => open(item.id)}>
          <Icon size={18} aria-hidden="true" />
          <span><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</span>
        </button>)}
      </section>)}
      {!groups.length && <p className="muted" role="status">{t("No matching results.")}</p>}
    </div>
  </>;
}
