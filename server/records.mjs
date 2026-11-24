import { derived, mapById, requireValue, time } from "./values.mjs";
import { seed } from "../src/data.js";
import { importLegacyPractice } from "../src/legacyPractice.js";
import { projectPractice } from "./practice.mjs";

export const keys = {
  courses: "course_id",
  folders: "folder_id",
  folder_hierarchy: "folder_id",
  documents: "document_id",
  document_chunks: "chunk_id",
  conversations: "conversation_id",
  conversation_hierarchy: "conversation_id",
  messages: "message_id",
  message_parts: "part_id",
  highlights: "highlight_id",
  message_references: "reference_id",
  conversation_documents: "conversation_id document_id",
  conversation_highlights: "conversation_id highlight_id",
  knowledge_points: "knowledge_id",
  knowledge_relations: "source_knowledge_id target_knowledge_id relation_type",
  conversation_knowledge: "conversation_id knowledge_id",
  knowledge_documents: "knowledge_id document_id",
  notes: "note_id",
  note_documents: "note_id document_id",
  note_highlights: "note_id highlight_id",
  note_conversations: "note_id conversation_id",
  questions: "question_id",
  question_sources: "source_id",
  question_answers: "answer_id",
  answer_sources: "answer_id source_id",
  question_knowledge: "question_id knowledge_id",
  question_collections: "collection_id",
  collection_memberships: "collection_id question_id",
  practice_sessions: "session_id",
  question_attempts: "attempt_id",
  mistake_records: "mistake_id",
  document_read_progress: "user_id document_id",
  user_recent_state: "user_id",
};
export const tableNames = Object.keys(keys);
const rowKey = (table, row) => JSON.stringify(keys[table].split(" ").map((key) => row[key]));
const jsonMeta = (item, fields) =>
  Object.fromEntries(fields.filter((key) => item[key] != null).map((key) => [key, item[key]]));
const batches = ["trashBatch", "archivedBatch"];
export function prepareSeed(input = seed, now = Date.now()) {
  const s = structuredClone(input);
  requireValue(
    s &&
      Array.isArray(s.courses) &&
      s.courses.length &&
      ["documents", "chats", "highlights", "knowledge"].every((key) => Array.isArray(s[key])),
    "旧工作区缺少课程或学习记录",
  );
  s.settings = { ...seed.settings, ...s.settings };
  const empty = new Map(
    s.chats.filter((c) => Array.isArray(c.messages) && c.messages.length === 0).map((c) => [c.id, c.parent]),
  );
  if (empty.size) {
    s.chats = s.chats.filter((c) => !empty.has(c.id));
    for (const chat of s.chats) {
      const visited = new Set();
      while (empty.has(chat.parent) && !visited.has(chat.parent)) {
        visited.add(chat.parent);
        chat.parent = empty.get(chat.parent) || null;
      }
    }
    s.highlights = s.highlights.filter((h) => !empty.has(h.chat));
    for (const h of s.highlights) h.chats = (h.chats || []).filter((id) => !empty.has(id));
    for (const k of s.knowledge) k.chats = (k.chats || []).filter((id) => !empty.has(id));
    for (const v of s.recent || []) if (empty.has(v.chat)) v.chat = null;
    if (empty.has(s.lastOpened?.conversation?.id)) delete s.lastOpened.conversation;
  }
  s.folderNames ||= {};
  for (const c of s.courses)
    s.folderNames[c.id] ||= [
      ...new Set(
        [...(s.folders || []), ...s.documents.filter((d) => d.course === c.id).map((d) => d.folder)].filter(
          (n) => n && n !== "Uncategorized",
        ),
      ),
    ];
  s.drafts ||= {};
  s.exercises ||= [];
  s.summaries ||= {};
  s.questions ||= [];
  s.practice ||= [];
  if (!Array.isArray(input.exercises)) importLegacyPractice(s);
  for (const field of ["courses", "documents", "chats", "knowledge", "exercises"]) {
    for (const item of s[field]) {
      item.createdAt ??= item.updatedAt || now;
      item.updatedAt ??= item.createdAt;
    }
  }
  for (const c of s.chats) {
    c.messages.forEach((m, i) => {
      m.id ||= derived("message", c.id, i);
      m.createdAt ??= c.createdAt;
    });
  }
  for (const h of s.highlights) h.createdAt ??= now;
  for (const d of s.documents) {
    if (d.demo) d.initialPage ??= d.page || 1;
    else if (d.page > 1 && !d.lastReadAt) {
      d.lastReadAt = d.updatedAt || now;
      d.position = { ...d.position, page: d.page, visited: true };
    }
  }
  for (const v of [...(s.recent || [])].reverse()) {
    const d = s.documents.find((d) => d.id === v.doc),
      c = s.chats.find((c) => c.id === v.chat);
    if (d) d.lastReadAt = Math.max(d.lastReadAt || 0, v.time || now);
    if (c) c.lastOpenedAt = Math.max(c.lastOpenedAt || 0, v.time || now);
  }
  if (!s.lastOpened) {
    const d = s.recent?.find((r) => r.doc),
      c = s.recent?.find((r) => r.chat);
    s.lastOpened = {
      document: d && { id: d.doc, at: d.time || now },
      conversation: c && { id: c.chat, at: c.time || now },
    };
  }
  return s;
}

export function project(s, user, now) {
  const rows = Object.fromEntries(tableNames.map((name) => [name, new Map()]));
  function add(table, row) {
    rows[table].set(rowKey(table, row), row);
  }
  const courses = mapById(s.courses),
    docs = mapById(s.documents),
    chats = mapById(s.chats),
    marks = mapById(s.highlights),
    concepts = mapById(s.knowledge);
  function same(course, other, label) {
    requireValue(!!other && other.course === course, label + "必须属于同一门课");
  }
  const getMessage = (c, index) => {
    const m = c?.messages[index];
    return m ? m.id || derived("message", c.id, index) : null;
  };
  const stamp = (obj) => time(obj.createdAt ?? obj.updatedAt, now);
  const dates = (obj) => ({
    archived_at: obj.archived ? time(obj.archivedAt, obj.updatedAt ?? now) : null,
    deleted_at: obj.trash ? time(obj.deletedAt, obj.updatedAt ?? now) : null,
  });
  const folderId = (course, name) => derived("folder", course, name);
  for (const c of courses.values()) {
    requireValue(typeof c.name === "string" && c.name.trim(), "课程名称不能为空");
    add("courses", {
      course_id: c.id,
      owner_id: user,
      name: c.name,
      description: c.description || null,
      icon: c.icon || null,
      created_at: stamp(c),
      updated_at: time(c.updatedAt, now),
      ...dates(c),
      ui_meta: { ...jsonMeta(c, batches), summaries: s.summaries?.[c.id] || [] },
    });
    for (const name of new Set(["Uncategorized", ...(s.folderNames?.[c.id] || [])])) {
      requireValue(typeof name === "string" && name.trim(), "文件夹名称不能为空");
      add("folders", { folder_id: folderId(c.id, name), course_id: c.id, name, deleted_at: dates(c).deleted_at });
    }
  }
  for (const d of docs.values()) {
    requireValue(courses.has(d.course), "文档所属课程不存在");
    const fid = folderId(d.course, d.folder || "Uncategorized");
    requireValue(rows.folders.has(JSON.stringify([fid])), "文件夹不属于这门课");
    add("documents", {
      document_id: d.id,
      folder_id: fid,
      uploader_id: user,
      title: d.name,
      file_uri: (d.demo ? "demo:" : "file:") + d.id,
      file_type: d.type,
      file_size: d.bytes ?? null,
      status: d.textUnavailable ? "failed" : d.text || d.demo ? "ready" : "uploaded",
      uploaded_at: stamp(d),
      ...dates(d),
      ui_meta: jsonMeta(d, [
        ...batches,
        "demo",
        "initialPage",
        "originalName",
        "pages",
        "opened",
        "openedAt",
        "knowledgeGenerated",
        "knowledgeSuggestions",
        "ignoredKnowledge",
        "updatedAt",
      ]),
    });
    const text = d.text || "";
    for (let start = 0, i = 0; start < text.length; i++) {
      let end = Math.min(start + 3000, text.length);
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end++;
      add("document_chunks", {
        chunk_id: derived("chunk", d.id, i),
        document_id: d.id,
        chunk_index: i,
        content: text.slice(start, end),
        position_data: { start },
        page_number: null,
        slide_number: null,
      });
      start = end;
    }
    if (!d.trash && !courses.get(d.course).trash && (d.lastReadAt || d.position?.visited)) {
      const page = d.page ?? 1;
      requireValue(d.position?.page == null || d.position.page === page, "阅读位置与页码不一致");
      const position = { ...(d.position || {}), page };
      requireValue(Number.isInteger(page) && page > 0 && (!d.pages || page <= d.pages), "阅读页码无效");
      const chunk = d.lastChunkId ?? null;
      if (chunk)
        requireValue(
          rows.document_chunks.get(JSON.stringify([chunk]))?.document_id === d.id,
          "阅读分块不属于本文档",
        );
      add("document_read_progress", {
        user_id: user,
        document_id: d.id,
        last_page_number: page,
        last_chunk_id: chunk,
        position_data: position,
        last_read_at: time(d.lastReadAt, d.createdAt ?? now),
      });
    }
  }
  const documentLinks = new Map();
  function linkDocument(c, id, type) {
    same(c.course, docs.get(id), "对话与文档");
    const k = JSON.stringify([c.id, id]);
    if (!documentLinks.has(k) || type === "primary")
      documentLinks.set(k, { conversation_id: c.id, document_id: id, relation_type: type });
  }
  for (const c of chats.values()) {
    requireValue(courses.has(c.course), "对话所属课程不存在");
    add("conversations", {
      conversation_id: c.id,
      course_id: c.course,
      title: c.title || null,
      created_by: user,
      created_at: stamp(c),
      updated_at: time(c.updatedAt, now),
      ...dates(c),
      ui_meta: {
        ...jsonMeta(c, [...batches, "ignoredKnowledge", "lastOpenedAt"]),
        draft: s.drafts?.[c.id] || null,
      },
    });
    if (c.doc) linkDocument(c, c.doc, "primary");
    if (c.parent) {
      same(c.course, chats.get(c.parent), "父子对话");
      const seen = new Set([c.id]);
      for (let p = c.parent; p; p = chats.get(p)?.parent) {
        requireValue(!seen.has(p), "对话树存在循环");
        seen.add(p);
      }
      add("conversation_hierarchy", { conversation_id: c.id, parent_id: c.parent });
    }
    for (const [index, m] of c.messages.entries()) {
      const id = getMessage(c, index);
      requireValue(!rows.messages.has(JSON.stringify([id])), "消息编号重复");
      add("messages", {
        message_id: id,
        conversation_id: c.id,
        parent_message_id: m.parentId || null,
        role: m.role,
        content: m.text,
        status: "completed",
        model_id: m.modelId || null,
        seq: index,
        created_at: time(m.createdAt, c.createdAt ?? now),
      });
      for (const [j, doc] of (m.documents || []).entries()) {
        if (!doc.text) linkDocument(c, doc.id, "context");
        add("message_parts", {
          part_id: derived("part", id, j),
          message_id: id,
          part_index: j,
          part_type: "file",
          content: doc.text || doc.id,
          metadata: { id: doc.id, name: doc.name, copy: !!doc.text },
        });
      }
      for (const [j, ref] of (m.sources || []).entries()) {
        linkDocument(c, ref.doc, "reference");
        add("message_references", {
          reference_id: derived("source", id, j),
          message_id: id,
          highlight_id: null,
          source_document_id: ref.doc,
          source_message_id: null,
          text_snapshot: docs.get(ref.doc).name,
          position_data: { kind: "source", page: ref.page, seq: j },
        });
      }
      for (const [j, ref] of (m.refs || []).entries()) {
        const source = ref.chat ? chats.get(ref.chat) : docs.get(ref.doc);
        if (source) same(c.course, source, "消息引用");
        const mark = marks.get(ref.id);
        if (mark) {
          const anchor = mark.chat ? chats.get(mark.chat) : docs.get(mark.doc);
          same(c.course, anchor, "被引用的高亮");
          requireValue(
            mark.chat
              ? ref.chat === mark.chat && (mark.messageIndex == null || ref.messageIndex === mark.messageIndex)
              : !ref.chat && (!ref.doc || ref.doc === mark.doc),
            "引文与高亮的来源不一致",
          );
        }
        add("message_references", {
          reference_id: derived("ref", id, j),
          message_id: id,
          highlight_id: marks.has(ref.id) ? ref.id : null,
          source_document_id: !ref.chat && source ? ref.doc : null,
          source_message_id: ref.chat ? getMessage(source, ref.messageIndex) : null,
          text_snapshot: ref.text,
          position_data: {
            kind: "quote",
            seq: j,
            ...jsonMeta(ref, ["id", "page", "start", "end", "prefix", "suffix", "wholeMessage"]),
          },
        });
      }
    }
  }
  for (const row of documentLinks.values()) add("conversation_documents", row);
  for (const h of marks.values()) {
    const source = h.chat ? chats.get(h.chat) : docs.get(h.doc);
    requireValue(source, "高亮来源不存在");
    let sourceIndex = h.messageIndex;
    if (h.chat && sourceIndex == null) sourceIndex = source.messages.findIndex((m) => m.text.includes(h.text));
    const mid = h.chat ? getMessage(source, sourceIndex) : null;
    requireValue(!h.chat || mid, "高亮引用的消息不存在");
    add("highlights", {
      highlight_id: h.id,
      document_id: h.chat ? null : h.doc,
      message_id: mid,
      page_number: h.page || null,
      text_snapshot: h.text,
      position_data: jsonMeta(h, ["start", "end", "prefix", "suffix", "manual", "wholeMessage"]),
      color: h.color || null,
      created_at: stamp(h),
      deleted_at: null,
    });
    for (const cid of new Set(h.chats || [])) {
      const c = chats.get(cid);
      same(source.course, c, "对话与高亮");
      add("conversation_highlights", {
        conversation_id: cid,
        highlight_id: h.id,
        relation_type: c.originHighlightId === h.id ? "origin" : "context",
      });
    }
    if (h.note) {
      const note = derived("annotation", h.id);
      add("notes", {
        note_id: note,
        course_id: source.course,
        title: h.text.slice(0, 200),
        content: h.note,
        deleted_at: dates(courses.get(source.course)).deleted_at,
      });
      add("note_highlights", { note_id: note, highlight_id: h.id, relation_type: "source" });
      if (h.chat) add("note_conversations", { note_id: note, conversation_id: h.chat, relation_type: "source" });
      else add("note_documents", { note_id: note, document_id: h.doc, relation_type: "source" });
    }
  }
  for (const c of chats.values())
    if (c.originHighlightId && marks.has(c.originHighlightId))
      requireValue(
        rows.conversation_highlights.has(JSON.stringify([c.id, c.originHighlightId])),
        "发起对话的高亮没有关联到对话",
      );
  for (const k of concepts.values()) {
    requireValue(courses.has(k.course), "知识点所属课程不存在");
    add("knowledge_points", {
      knowledge_id: k.id,
      course_id: k.course,
      canonical_name: k.name,
      description: k.description || null,
      origin: k.origin || "user",
      personal_note: k.note || null,
      created_at: stamp(k),
      updated_at: time(k.updatedAt, now),
      deleted_at: k.merged ? stamp(k) : null,
    });
    for (const id of k.related || []) {
      same(k.course, concepts.get(id), "知识点");
      add("knowledge_relations", { source_knowledge_id: k.id, target_knowledge_id: id, relation_type: "related" });
    }
    for (const id of k.chats || []) {
      same(k.course, chats.get(id), "知识点和对话");
      add("conversation_knowledge", { conversation_id: id, knowledge_id: k.id, relation_type: "topic" });
    }
    for (const id of k.docs || []) {
      same(k.course, docs.get(id), "知识点和文档");
      add("knowledge_documents", { knowledge_id: k.id, document_id: id, relation_type: "source" });
    }
  }
  projectPractice(s, user, now, add, courses, concepts, same);
  const { document, conversation } = s.lastOpened || {};
  const visible = (obj) =>
    obj && !obj.trash && !obj.archived && !courses.get(obj.course)?.trash && !courses.get(obj.course)?.archived;
  const d = document && docs.get(document.id),
    c = conversation && chats.get(conversation.id);
  requireValue(!document || d, "最近文档不存在");
  requireValue(!conversation || c, "最近对话不存在");
  add("user_recent_state", {
    user_id: user,
    last_document_id: visible(d) ? d.id : null,
    last_conversation_id: visible(c) ? c.id : null,
    document_opened_at: visible(d) ? time(document.at, now) : null,
    conversation_opened_at: visible(c) ? time(conversation.at, now) : null,
  });
  return rows;
}
