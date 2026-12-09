import type { ChatItem, RecentVisit, StoredRow, StoredTables, WorkspaceItem, WorkspaceMessage, WorkspaceState } from "./workspace-types.ts";
import { seed } from "../src/data.js";
import { mapById, millis, derived } from "./values.ts";

const status = (row: StoredRow) => ({
  ...(row.archived_at && { archived: true, archivedAt: millis(row.archived_at) }),
  ...(row.deleted_at && { trash: true, deletedAt: millis(row.deleted_at) }),
});
const by = (items: StoredRow[], key: string) => new Map<string, StoredRow>(items.map(row => [row[key], row]));
const grouped = (items: StoredRow[], key: string) => {
  const map = new Map<string, StoredRow[]>();
  for (const row of items) {
    if (!map.has(row[key])) map.set(row[key], []);
    map.get(row[key])!.push(row);
  }
  return (id: string) => map.get(id) || [];
};
export function workspace(t: StoredTables, preferences: unknown): WorkspaceState {
  const s: WorkspaceState = {
    courses: [],
    documents: [],
    chats: [],
    knowledge: [],
    highlights: [],
    folderNames: {},
    folders: [],
    practice: [],
    questions: [],
    exercises: [],
    drafts: {},
    recent: [],
    lastOpened: {},
    summaries: {},
    settings: preferences || structuredClone(seed.settings),
  };
  const coursesById = by(t.courses, "course_id");
  const inCourse = (row: StoredRow) => !row.deleted_at || row.deleted_at === coursesById.get(row.course_id)?.deleted_at;
  const folders = by(t.folders, "folder_id"),
    progress = by(t.document_read_progress, "document_id");
  const chunks = grouped(t.document_chunks, "document_id");
  for (const row of t.courses) {
    const { summaries = [], activeFolders, ...meta } = row.ui_meta || {};
    s.summaries[row.course_id] = summaries;
    s.courses.push({
      id: row.course_id,
      name: row.name,
      description: row.description || "",
      icon: row.icon || "BookOpen",
      createdAt: millis(row.created_at),
      updatedAt: millis(row.updated_at),
      ...meta,
      ...status(row),
    });
    const allowedFolders = Array.isArray(activeFolders) ? new Set(activeFolders) : null;
    s.folderNames[row.course_id] = t.folders
      .filter((f) => f.course_id === row.course_id && f.name !== "Uncategorized" &&
        (allowedFolders ? allowedFolders.has(f.name) : inCourse(f)))
      .map((f) => f.name);
  }
  const owners=mapById(s.courses);
  for(const plan of t.study_plans) {
    const course=owners.get(plan.course_id)!;
    (course.studyPlans ||= {})[plan.plan_key]=plan.outline;
  }
  const byDay=new Map<string,{documents:string[];exercises:string[]}>();
  const dayKey=(row:StoredRow)=>JSON.stringify([row.course_id,row.plan_key,row.day_no]);
  for(const day of t.study_plan_days.sort((a,b)=>a.day_no-b.day_no)) {
    const course=owners.get(day.course_id)!;
    const task={topic:day.topic,reading:day.reading,done:day.done,documents:[] as string[],exercises:[] as string[],
      ...(day.question!=null && {question:day.question,answer:day.answer})};
    ((course.studySchedules ||= {})[day.plan_key] ||= []).push(task);
    byDay.set(dayKey(day),task);
  }
  for(const link of t.study_plan_day_documents.sort((a,b)=>a.position-b.position)) byDay.get(dayKey(link))!.documents.push(link.document_id);
  for(const link of t.study_plan_day_questions.sort((a,b)=>a.position-b.position)) byDay.get(dayKey(link))!.exercises.push(link.question_id);
  const order = (a: WorkspaceItem, b: WorkspaceItem) => Number(a.createdAt) - Number(b.createdAt) || a.id.localeCompare(b.id);
  s.courses.sort(order);
  for (const row of t.documents) {
    const p = progress.get(row.document_id),
      folder = folders.get(row.folder_id)!;
    const text = chunks(row.document_id)
      .sort((a, b) => a.chunk_index - b.chunk_index)
      .map((r) => r.content)
      .join("");
    const doc = {
      id: row.document_id,
      course: folder.course_id,
      name: row.title,
      type: row.file_type,
      folder: folder.name,
      ...(row.file_size != null && { bytes: Number(row.file_size) }),
      createdAt: millis(row.uploaded_at),
      updatedAt: millis(row.uploaded_at),
      ...row.ui_meta,
      ...status(row),
      page: p?.last_page_number || row.ui_meta?.initialPage || 1,
      ...(p && { position: p.position_data, lastReadAt: millis(p.last_read_at), lastChunkId: p.last_chunk_id }),
      ...(text && { text }),
      ...(row.status === "failed" && { textUnavailable: true }),
    };
    s.documents.push(doc);
  }
  s.documents.sort(order);
  const documents = mapById(s.documents),
    hierarchy = by(t.conversation_hierarchy, "conversation_id");
  const primary = by(
    t.conversation_documents.filter((row) => row.relation_type === "primary"),
    "conversation_id",
  );
  const origins = by(
    t.conversation_highlights.filter((row) => row.relation_type === "origin"),
    "conversation_id",
  );
  const messageById = by(t.messages, "message_id"),
    messages = grouped(t.messages, "conversation_id");
  const parts = grouped(t.message_parts, "message_id"),
    refs = grouped(t.message_references, "message_id");
  function anchor(row: StoredRow) {
    const m = messageById.get(row.message_id),
      thread = m && primary.get(m.conversation_id);
    return {
      doc: m ? (thread?.document_id ?? null) : row.document_id,
      page: row.page_number ?? 1,
      ...(m && { chat: m.conversation_id, messageIndex: m.seq, messageId: m.message_id }),
      ...row.position_data,
    };
  }
  const marks = by(t.highlights, "highlight_id"),
    links = grouped(t.conversation_highlights, "highlight_id");
  const notes = by(t.notes, "note_id"),
    notesOnMarks = grouped(t.note_highlights, "highlight_id");
  for (const h of t.highlights.filter((h) => !h.deleted_at)) {
    const note = notesOnMarks(h.highlight_id)
      .map((link) => notes.get(link.note_id))
      .find((n) => n && inCourse(n));
    s.highlights.push({
      id: h.highlight_id,
      text: h.text_snapshot,
      createdAt: millis(h.created_at),
      ...anchor(h),
      chats: links(h.highlight_id).map((l) => l.conversation_id),
      ...(note && { note: note.content }),
      ...(h.color && { color: h.color }),
    });
  }
  for (const c of t.conversations) {
    const { draft, ...meta } = c.ui_meta || {};
    if (draft) s.drafts[c.conversation_id] = draft;
    const chat: ChatItem = {
      id: c.conversation_id,
      course: c.course_id,
      title: c.title || "",
      doc: primary.get(c.conversation_id)?.document_id ?? null,
      parent: hierarchy.get(c.conversation_id)?.parent_id ?? null,
      createdAt: millis(c.created_at),
      updatedAt: millis(c.updated_at),
      ...meta,
      ...status(c),
      messages: [],
    };
    if (origins.has(chat.id)) chat.originHighlightId = origins.get(chat.id)!.highlight_id;
    for (const m of messages(chat.id).sort((a, b) => a.seq - b.seq)) {
      const message: WorkspaceMessage = {
        id: m.message_id,
        role: m.role,
        text: m.content || "",
        createdAt: millis(m.created_at),
        ...(m.model_id && { modelId: m.model_id }),
        ...(m.parent_message_id && { parentId: m.parent_message_id }),
      };
      for (const p of parts(m.message_id).sort((a, b) => a.part_index - b.part_index))
        if (p.part_type === "file") {
          (message.documents ||= []).push({
            id: p.metadata.id,
            name: p.metadata.name,
            ...(p.metadata.copy && { text: p.content }),
            ...(p.metadata.isImage && { isImage: true }),
            ...(typeof p.metadata.previewUrl === "string" && { previewUrl: p.metadata.previewUrl }),
          });
        }
      for (const r of refs(m.message_id).sort(
        (a, b) => (a.position_data?.seq || 0) - (b.position_data?.seq || 0),
      )) {
        const { kind, seq, ...pos } = r.position_data || {};
        if (kind === "source") (message.sources ||= []).push({ doc: r.source_document_id, page: pos.page });
        else {
          const h = marks.get(r.highlight_id),
            source = messageById.get(r.source_message_id);
          const a = h ? anchor(h) : { doc: r.source_document_id };
          (message.refs ||= []).push({
            ...a,
            ...pos,
            id: r.highlight_id || pos.id || r.reference_id,
            text: r.text_snapshot,
            ...(source && {
              chat: source.conversation_id,
              messageIndex: source.seq,
              messageId: source.message_id,
            }),
          });
        }
      }
      chat.messages.push(message);
    }
    s.chats.push(chat);
  }
  s.chats.sort(order);
  const kd = grouped(t.knowledge_documents, "knowledge_id"),
    kc = grouped(t.conversation_knowledge, "knowledge_id"),
    kr = grouped(t.knowledge_relations, "source_knowledge_id");
  for (const k of t.knowledge_points)
    s.knowledge.push({
      id: k.knowledge_id,
      course: k.course_id,
      name: k.canonical_name,
      description: k.description || "",
      origin: k.origin,
      note: k.personal_note || "",
      docs: kd(k.knowledge_id).map((x) => x.document_id),
      chats: kc(k.knowledge_id).map((x) => x.conversation_id),
      related: kr(k.knowledge_id)
        .filter((x) => x.relation_type === "related")
        .map((x) => x.target_knowledge_id),
      createdAt: millis(k.created_at),
      updatedAt: millis(k.updated_at),
      ...(k.deleted_at && { merged: true }),
    });
  const recent = t.user_recent_state[0];
  if (recent?.last_document_id)
    s.lastOpened.document = { id: recent.last_document_id, at: millis(recent.document_opened_at) };
  if (recent?.last_conversation_id)
    s.lastOpened.conversation = { id: recent.last_conversation_id, at: millis(recent.conversation_opened_at) };
  const visits: RecentVisit[] = [];
  for (const c of s.chats)
    if (c.lastOpenedAt && !c.trash && !c.archived)
      visits.push({ course: c.course, chat: c.id, doc: c.doc, time: c.lastOpenedAt });
  for (const d of documents.values())
    if (d.lastReadAt && d.position?.visited && !d.trash && !d.archived)
      visits.push({ course: d.course, doc: d.id, chat: null, time: d.openedAt || d.lastReadAt });
  if (s.lastOpened.document) {
    const d = documents.get(s.lastOpened.document.id);
    if (d) visits.push({ course: d.course, doc: d.id, chat: null, time: s.lastOpened.document.at });
  }
  if (s.lastOpened.conversation) {
    const c = s.chats.find((c) => c.id === s.lastOpened.conversation?.id);
    if (c) visits.push({ course: c.course, doc: c.doc, chat: c.id, time: s.lastOpened.conversation.at });
  }
  const seen = new Set();
  s.recent = visits
    .sort((a, b) => Number(b.time) - Number(a.time) || Number(!!b.chat) - Number(!!a.chat))
    .filter((r) => {
      const key = r.chat ? "chat/" + r.chat : "doc/" + r.doc;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 50);
  const answer = grouped(t.question_answers, "question_id"),
    source = grouped(t.question_sources, "question_id");
  const memberships = grouped(t.collection_memberships, "question_id"),
    collections = by(t.question_collections, "collection_id");
  const qk = grouped(t.question_knowledge, "question_id"),
    kp = mapById(s.knowledge);
  for (const q of t.questions) {
    const id = q.question_id;
    const a = answer(id).find((a) => a.answer_id === derived("answer", id)) || answer(id)[0];
    const src = source(id).find((r) => r.source_id === derived("question-source", id)) || source(id)[0];
    const sets = memberships(id)
      .map((m) => collections.get(m.collection_id))
      .filter(c => c !== undefined);
    if (inCourse(q) && sets.some((c) => c.description === "saved")) s.questions.push(id);
    const set = sets.find((c) => c.description?.startsWith("set/"));
    const knowledgeIds = qk(id).map((k) => k.knowledge_id);
    const question = {
      id,
      course: q.course_id,
      prompt: q.canonical_content,
      title: q.canonical_content,
      kind: q.question_type,
      difficulty: q.difficulty || null,
      options: q.options_json,
      answer: q.options_json && a ? Number(a.answer_content) : null,
      explanation: a?.explanation || "",
      source: src?.source_text || "",
      sourceType: src?.source_type || "manual",
      ...(src?.ui_meta?.provenance && {provenance:src.ui_meta.provenance}),
      ...(src?.ui_meta?.answerOrigin && {answerOrigin:src.ui_meta.answerOrigin}),
      setId: set?.description.slice(4) || "examples",
      setName: set?.name || "Collective communication",
      knowledgeIds,
      topic: kp.get(knowledgeIds[0])?.name || set?.name || "",
      createdAt: millis(q.created_at),
      updatedAt: millis(q.updated_at),
      ...(!inCourse(q) && {removedAt:millis(q.deleted_at)}),
      ...(src?.document_id && { sourceDocumentId: src.document_id, sourcePage: src.page_number }),
    };
    s.exercises.push(question);
  }
  const ordering = new Map(
    t.collection_memberships
      .filter((m) => collections.get(m.collection_id)?.description?.startsWith("set/"))
      .map((m) => [m.question_id, m.sort_order]),
  );
  s.exercises.sort((a, b) => (ordering.get(a.id) ?? 0) - (ordering.get(b.id) ?? 0));
  const questions = mapById(s.exercises),
    attempts = grouped(t.question_attempts, "session_id");
  for (const p of t.practice_sessions.filter((p) => !p.deleted_at)) {
    const results = attempts(p.session_id)
      .sort((a, b) => a.seq - b.seq)
      .map((r) => ({
        id: r.question_id,
        answer:
          questions.get(r.question_id)?.options && r.answer_content != null
            ? Number(r.answer_content)
            : r.answer_content,
        score: r.score,
        ...(r.feedback && {feedback:r.feedback}),
      }));
    const scores = results.filter((r) => r.score != null),
      end = millis(p.completed_at);
    s.practice.push({
      id: p.session_id,
      course: p.course_id,
      title: p.title,
      startedAt: millis(p.started_at),
      updatedAt: end,
      date: new Date(Number(end)).toLocaleDateString("zh-CN"),
      results,
      score: scores.length ? Math.round(scores.reduce((n, r) => n + r.score, 0) / scores.length) : null,
    });
  }
  s.practice.sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
  return s;
}
