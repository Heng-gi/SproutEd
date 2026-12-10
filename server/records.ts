import type { AddProjectedRow, ChatItem, ProjectedRow, ProjectedTables, SameCourse, WorkspaceItem, WorkspaceState, WorkspaceTable } from "./workspace-types.ts";
import { derived, mapById, requireValue, time, validKey } from "./values.ts";
import { seed } from "../src/data.js";
import { sheetDimensions, validSheetDimension } from "../src/sheetLayout.js";
import { validSheetMarks } from "../src/sheetMarks.js";
import { validImagePreview } from "../src/imagePreview.js";
import { importLegacyPractice } from "../src/legacyPractice.js";
import { projectPractice } from "./practice.ts";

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
  study_plans: "course_id plan_key",
  study_plan_days: "course_id plan_key day_no",
  study_plan_day_documents: "course_id plan_key day_no document_id",
  study_plan_day_questions: "course_id plan_key day_no question_id",
};
export const tableNames = Object.keys(keys) as WorkspaceTable[];
export const emptyProjection = () => Object.fromEntries(tableNames.map(name => [name, new Map()])) as ProjectedTables;
const rowKey = (table: WorkspaceTable, row: ProjectedRow) => JSON.stringify(keys[table].split(" ").map((key) => row[key]));
const jsonMeta = (item: object, fields: string[]) => {
  const data = item as Record<string, unknown>;
  return Object.fromEntries(fields.filter(key => data[key] != null).map(key => [key, data[key]]));
};
const batches = ["trashBatch", "archivedBatch"];
export function prepareSeed(input: unknown = seed, now = Date.now()): WorkspaceState {
  const s = structuredClone(input) as WorkspaceState;
  const {exercises: priorExercises} = (s || {});
  requireValue(
    s &&
      Array.isArray(s.courses) &&
      s.courses.length &&
      (["documents", "chats", "highlights", "knowledge"] as const).every((key) => Array.isArray(s[key])),
    "旧工作区缺少课程或学习记录",
  );
  s.settings = { ...seed.settings, ...(s.settings as object) };
  const empty = new Map(
    s.chats.filter((c) => Array.isArray(c.messages) && c.messages.length === 0).map((c) => [c.id, c.parent]),
  );
  if (empty.size) {
    s.chats = s.chats.filter((c) => !empty.has(c.id));
    for (const chat of s.chats) {
      const visited = new Set();
      while (chat.parent && empty.has(chat.parent) && !visited.has(chat.parent)) {
        visited.add(chat.parent);
        chat.parent = empty.get(chat.parent) || null;
      }
    }
    s.highlights = s.highlights.filter((h) => !h.chat || !empty.has(h.chat));
    for (const h of s.highlights) h.chats = (h.chats || []).filter((id) => !empty.has(id));
    for (const k of s.knowledge) k.chats = (k.chats || []).filter((id) => !empty.has(id));
    for (const v of s.recent || []) if (v.chat && empty.has(v.chat)) v.chat = null;
    if (s.lastOpened?.conversation?.id && empty.has(s.lastOpened.conversation.id)) delete s.lastOpened.conversation;
  }
  s.folderNames ||= {};
  for (const c of s.courses)
    s.folderNames[c.id] ||= [
      ...new Set(
        [...(s.folders || []), ...s.documents.filter((d) => d.course === c.id).map((d) => d.folder)].filter(
          (n): n is string => !!n && n !== "Uncategorized",
        ),
      ),
    ];
  s.drafts ||= {};
  s.exercises ||= [];
  s.summaries ||= {};
  s.questions ||= [];
  s.practice ||= [];
  if (!Array.isArray(priorExercises)) importLegacyPractice(s);
  for (const field of ["courses", "documents", "chats", "knowledge", "exercises"] as const) {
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
    else if ((d.page ?? 0) > 1 && !d.lastReadAt) {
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
      document: d?.doc ? { id: d.doc, at: d.time || now } : undefined,
      conversation: c?.chat ? { id: c.chat, at: c.time || now } : undefined,
    };
  }
  return s;
}

export function project(s: WorkspaceState, user: string, now: number): ProjectedTables {
  const rows = emptyProjection();
  const add: AddProjectedRow = (table, row) => { rows[table].set(rowKey(table, row), row); };
  const courses = mapById(s.courses),
    docs = mapById(s.documents),
    exercises = mapById(s.exercises || []),
    chats = mapById(s.chats),
    marks = mapById(s.highlights),
    concepts = mapById(s.knowledge);
  const same: SameCourse = (course, other, label) => {
    requireValue(!!other && other.course === course, label + "必须属于同一门课");
  };
  const getMessage = (c: ChatItem | undefined, index?: number) => {
    const m = index == null ? undefined : c?.messages[index];
    return c && m ? m.id || derived("message", c.id, index) : null;
  };
  const stamp = (obj: WorkspaceItem) => time(obj.createdAt ?? obj.updatedAt, now);
  const dates = (obj: WorkspaceItem) => ({
    archived_at: obj.archived ? time(obj.archivedAt, obj.updatedAt ?? now) : null,
    deleted_at: obj.trash ? time(obj.deletedAt, obj.updatedAt ?? now) : null,
  });
  const folderId = (course: string, name: string) => derived("folder", course, name);
  for (const c of courses.values()) {
    requireValue(typeof c.name === "string" && c.name.trim(), "课程名称不能为空");
    if (c.studyPlans !== undefined) {
      requireValue(c.studyPlans && typeof c.studyPlans === "object" && !Array.isArray(c.studyPlans) &&
        Object.entries(c.studyPlans).every(([mode, text]) => (mode === "normal" || /^exam(?:-[a-f0-9-]{36})?$/.test(mode)) &&
          typeof text === "string" && text.trim().length > 0 && text.length <= 16000), "学习计划格式无效");
    }
    if (c.studySchedules !== undefined) {
      const text = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
      const links = (ids: unknown, rows: Map<string, {course: string}>) => Array.isArray(ids) && ids.length <= 26 &&
        new Set(ids).size === ids.length && ids.every(id => typeof id === "string" && rows.get(id)?.course === c.id);
      requireValue(c.studySchedules && typeof c.studySchedules === "object" && !Array.isArray(c.studySchedules) &&
        Object.entries(c.studySchedules).every(([mode, tasks]) =>
          (mode === "normal" || /^exam(?:-[a-f0-9-]{36})?$/.test(mode)) && c.studyPlans?.[mode] &&
          Array.isArray(tasks) && tasks.length > 0 && tasks.length <= 30 && tasks.every(task =>
            task && Object.keys(task).every(key => ["topic","reading","documents","exercises","question","answer","done"].includes(key)) &&
            text(task.topic,450) && text(task.reading,800) && typeof task.done === "boolean" &&
            links(task.documents,docs) && links(task.exercises,exercises) &&
            ((task.question === undefined && task.answer === undefined) || (text(task.question,1000) && text(task.answer,1600)))
          )), "学习任务格式或课程引用无效");
    }
    for (const [plan_key,outline] of Object.entries(c.studyPlans || {})) {
      const plan={course_id:c.id,plan_key};
      add("study_plans",{...plan,outline});
      for (const [index,task] of (c.studySchedules?.[plan_key] || []).entries()) {
        const day={...plan,day_no:index+1};
        add("study_plan_days",{...day,topic:task.topic,reading:task.reading,done:task.done,
          question:task.question ?? null,answer:task.answer ?? null});
        task.documents.forEach((document_id,i)=>add("study_plan_day_documents",{...day,document_id,position:i+1}));
        task.exercises.forEach((question_id,i)=>add("study_plan_day_questions",{...day,question_id,position:i+1}));
      }
    }
    const activeFolders = [...new Set((s.folderNames?.[c.id] || []).filter((name) => name !== "Uncategorized"))];
    const sheet = c.cheatSheet;
    if (sheet != null) {
      const limited = (s: unknown, n: number) => typeof s === "string" && s.length <= n;
      requireValue([1,2,3,4,5,6].includes(sheet.columns) && ["Small","Medium","Large"].includes(sheet.size) &&
        (sheet.fontSizePt === undefined || validSheetDimension(sheet.fontSizePt,sheetDimensions.fontSizePt)) &&
        (sheet.marginMm === undefined || validSheetDimension(sheet.marginMm,sheetDimensions.marginMm)) &&
        (sheet.lineSpacing === undefined || validSheetDimension(sheet.lineSpacing,sheetDimensions.lineSpacing)) &&
        typeof sheet.highlight === "boolean" && typeof sheet.weakFirst === "boolean" &&
        (sheet.pageLimit === undefined || [0,1,2,3,4].includes(sheet.pageLimit)) &&
        Array.isArray(sheet.rows) &&
        (sheet.sources === undefined || Array.isArray(sheet.sources)), "速查表格式无效");
      for (const id of sheet.sources || []) same(c.id, docs.get(id), "速查表资料");
      const ids = new Set<string>();
      for (const row of sheet.rows) {
        requireValue(validKey(row?.id) && !ids.has(row.id) && limited(row.title,100) && row.title.trim() &&
          limited(row.text,4000) && row.text.trim() && (row.manual === undefined || typeof row.manual === "boolean") &&
          (row.highlight === undefined || limited(row.highlight,120)) && (row.example === undefined || limited(row.example,1200)) &&
          validSheetMarks(row) && !(row.docId && row.chatId), "速查表条目无效");
        ids.add(row.id);
        if (row.docId !== undefined) same(c.id, docs.get(row.docId), "速查表原文");
        if (row.page !== undefined) requireValue(row.docId && Number.isSafeInteger(row.page) && row.page > 0, "速查表页码无效");
        if (row.chatId !== undefined) {
          const chat = chats.get(row.chatId);
          same(c.id, chat, "速查表对话");
          requireValue(Number.isInteger(row.messageIndex) && getMessage(chat,row.messageIndex), "速查表消息无效");
        }
      }
    }
    add("courses", {
      course_id: c.id,
      owner_id: user,
      name: c.name,
      description: c.description || null,
      icon: c.icon || null,
      created_at: stamp(c),
      updated_at: time(c.updatedAt, now),
      ...dates(c),
      ui_meta: { ...jsonMeta(c, [...batches, "memoryEnabled", "memoryDecisions", "learningNotes", "masteryNotes", "autoExercises", "cheatSheet"]), summaries: s.summaries?.[c.id] || [], activeFolders },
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
        "materialCategory",
        "sourceLinks",
        "generatedText",
        "pages",
        "opened",
        "openedAt",
        "knowledgeGenerated",
        "autoKnowledgePending",
        "knowledgeSuggestions",
        "ignoredKnowledge",
        "exerciseScan",
        "summaryPending",
        "fullTextIndexed",
        "studyStatus",
        "pageStarts",
        "updatedAt",
      ]),
    });
    const text = (d.text || "").replaceAll("\u0000", " ");
    const pageStarts = Array.isArray(d.pageStarts) ? d.pageStarts : [];
    requireValue(pageStarts.every((row, i) => row && Number.isSafeInteger(row.page) && row.page > 0 &&
      Number.isSafeInteger(row.start) && row.start >= 0 && row.start < text.length &&
      (!i || row.start > pageStarts[i - 1].start)), "文档页位置无效");
    for (let start = 0, i = 0, page = -1; start < text.length; i++) {
      if (pageStarts[page + 1]?.start === start) page++;
      const limit = pageStarts[page + 1]?.start ?? text.length;
      let end = Math.min(start + 3000, limit);
      if (end < limit && /[\uD800-\uDBFF]/.test(text[end - 1])) end++;
      add("document_chunks", {
        chunk_id: derived("chunk", d.id, i),
        document_id: d.id,
        chunk_index: i,
        content: text.slice(start, end),
        position_data: { start },
        page_number: pageStarts[page]?.page ?? null,
        slide_number: /^PPTX?$/i.test(d.type) ? pageStarts[page]?.page ?? null : null,
      });
      start = end;
    }
    if (!d.trash && !courses.get(d.course)!.trash && (d.lastReadAt || d.position?.visited)) {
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
  const documentLinks = new Map<string, ProjectedRow>();
  function linkDocument(c: ChatItem, id: string, type: "primary" | "context" | "reference") {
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
        ...jsonMeta(c, [...batches, "ignoredKnowledge", "lastOpenedAt", "knowledgeId", "branchSummary", "learningConclusion", "conclusionEdited", "conclusionThrough"]),
        draft: s.drafts?.[c.id] || null,
      },
    });
    if (c.doc) linkDocument(c, c.doc, "primary");
    if (c.parent) {
      same(c.course, chats.get(c.parent), "父子对话");
      const seen = new Set([c.id]);
      for (let p: string | null | undefined = c.parent; p; p = chats.get(p)?.parent) {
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
        requireValue(doc.previewUrl == null || validImagePreview(doc.previewUrl), "图片无效或过大，请重新添加");
        add("message_parts", {
          part_id: derived("part", id, j),
          message_id: id,
          part_index: j,
          part_type: "file",
          content: doc.text || doc.id,
          metadata: {
            id: doc.id,
            name: doc.name,
            copy: !!doc.text,
            ...(doc.isImage && { isImage: true }),
            ...(doc.previewUrl && { previewUrl: doc.previewUrl }),
          },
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
          text_snapshot: docs.get(ref.doc)!.name,
          position_data: { kind: "source", page: ref.page, seq: j },
        });
      }
      for (const [j, ref] of (m.refs || []).entries()) {
        const thread = ref.chat ? chats.get(ref.chat) : undefined;
        const source = ref.chat ? thread : ref.doc ? docs.get(ref.doc) : undefined;
        if (source) same(c.course, source, "消息引用");
        const mark = ref.id ? marks.get(ref.id) : undefined;
        if (mark) {
          const anchor = mark.chat ? chats.get(mark.chat) : mark.doc ? docs.get(mark.doc) : undefined;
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
          highlight_id: mark ? ref.id : null,
          source_document_id: !ref.chat && source ? ref.doc : null,
          source_message_id: ref.chat ? getMessage(thread, ref.messageIndex) : null,
          text_snapshot: ref.text,
          position_data: {
            kind: "quote",
            seq: j,
            ...jsonMeta(ref, ["id", "page", "start", "end", "prefix", "suffix", "wholeMessage", "renderedAnchor"]),
          },
        });
      }
    }
  }
  for (const row of documentLinks.values()) add("conversation_documents", row);
  for (const h of marks.values()) {
    const thread = h.chat ? chats.get(h.chat) : undefined;
    const source = h.chat ? thread : h.doc ? docs.get(h.doc) : undefined;
    requireValue(source, "高亮来源不存在");
    let sourceIndex = h.messageIndex;
    if (thread && sourceIndex == null) sourceIndex = thread.messages.findIndex((m) => m.text.includes(h.text));
    const mid = h.chat ? getMessage(thread, sourceIndex) : null;
    requireValue(!h.chat || mid, "高亮引用的消息不存在");
    add("highlights", {
      highlight_id: h.id,
      document_id: h.chat ? null : h.doc,
      message_id: mid,
      page_number: h.page || null,
      text_snapshot: h.text,
      position_data: jsonMeta(h, ["start", "end", "prefix", "suffix", "manual", "wholeMessage", "renderedAnchor"]),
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
        deleted_at: dates(courses.get(source.course)!).deleted_at,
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
  const visible = <T extends {course: string; trash?: boolean; archived?: boolean}>(obj: T | undefined): obj is T =>
    !!obj && !obj.trash && !obj.archived && !courses.get(obj.course)?.trash && !courses.get(obj.course)?.archived;
  const d = document && docs.get(document.id),
    c = conversation && chats.get(conversation.id);
  requireValue(!document || d, "最近文档不存在");
  requireValue(!conversation || c, "最近对话不存在");
  add("user_recent_state", {
    user_id: user,
    last_document_id: visible(d) ? d.id : null,
    last_conversation_id: visible(c) ? c.id : null,
    document_opened_at: visible(d) ? time(document?.at, now) : null,
    conversation_opened_at: visible(c) ? time(conversation?.at, now) : null,
  });
  return rows;
}
