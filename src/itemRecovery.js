import {conversationSubtree} from "./highlights.js";

const collections = ["courses", "documents", "chats"];

export function knowledgeIsAvailable(db, point) {
  if (point.merged || !db.courses.some(course => course.id === point.course && !course.trash)) return false;
  if (!point.docs?.length && !point.chats?.length) return true;
  return db.documents.some(item => !item.trash && point.docs?.includes(item.id)) ||
    db.chats.some(item => !item.trash && point.chats?.includes(item.id));
}

export function purgeItems(db, entries) {
  if (!Array.isArray(entries) || !entries.length) throw new Error("Select items in Trash.");
  const selected = Object.fromEntries(collections.map(kind => [kind, new Set()]));
  for (const {kind, id} of entries) {
    if (!collections.includes(kind) || typeof id !== "string" || !/^[A-Za-z0-9_-]{1,88}$/.test(id) ||
        !db[kind].some(item => item.id === id && item.trash)) throw new Error("Only items in Trash can be permanently deleted.");
    selected[kind].add(id);
  }
  const {courses, documents} = selected;
  for (const item of db.documents) if (courses.has(item.course)) documents.add(item.id);
  for (const item of db.chats) if (courses.has(item.course)) selected.chats.add(item.id);
  const chats = conversationSubtree(db.chats, selected.chats);
  const messages = new Set(db.chats.filter(item => chats.has(item.id)).flatMap(item => item.messages.map(message => message.id)));
  const marks = new Set();
  db.highlights = db.highlights.filter(mark => {
    if (mark.chat ? chats.has(mark.chat) : documents.has(mark.doc)) {
      marks.add(mark.id);
      return false;
    }
    if (documents.has(mark.doc)) mark.doc = null;
    mark.chats = (mark.chats || []).filter(id => !chats.has(id));
    return true;
  });
  function keepQuotes(refs) {
    return refs.map(ref => {
      const lostChat = chats.has(ref.chat);
      if (!lostChat && !documents.has(ref.doc)) return ref;
      const copy = {...ref, doc:null};
      if (lostChat) {
        delete copy.chat;
        delete copy.messageId;
        delete copy.messageIndex;
      }
      return copy;
    });
  }
  db.courses = db.courses.filter(item => !courses.has(item.id));
  for (const course of db.courses) if (course.studySchedules && documents.size) {
    course.studySchedules = structuredClone(course.studySchedules);
    for (const tasks of Object.values(course.studySchedules)) {
      for (const task of tasks) task.documents = task.documents.filter(id => !documents.has(id));
    }
  }
  // A saved excerpt is independent of its source. Drop only links to permanently removed records.
  for (const course of db.courses) if (course.cheatSheet) {
    // The SQL diff still references the previous sheet until the purge commits.
    const cheatSheet = structuredClone(course.cheatSheet);
    course.cheatSheet = cheatSheet;
    if (cheatSheet.sources) cheatSheet.sources = cheatSheet.sources.filter(id => !documents.has(id));
    for (const row of cheatSheet.rows) {
      if (documents.has(row.docId)) { delete row.docId; delete row.page; }
      if (chats.has(row.chatId)) { delete row.chatId; delete row.messageIndex; }
    }
  }
  db.documents = db.documents.filter(item => !documents.has(item.id));
  db.chats = db.chats.filter(item => !chats.has(item.id));
  for (const item of db.chats) {
    if (documents.has(item.doc)) item.doc = null;
    if (marks.has(item.originHighlightId)) delete item.originHighlightId;
    for (const message of item.messages) {
      if (messages.has(message.parentId)) delete message.parentId;
      if (message.refs) message.refs = keepQuotes(message.refs);
      if (message.sources) message.sources = message.sources.filter(ref => !documents.has(ref.doc));
      if (message.documents) message.documents = message.documents.filter(ref => ref.text || !documents.has(ref.id));
    }
  }
  const knowledge = new Set();
  db.knowledge = db.knowledge.filter(point => {
    const wasLinked = point.docs?.length || point.chats?.length;
    point.docs = (point.docs || []).filter(id => !documents.has(id));
    point.chats = (point.chats || []).filter(id => !chats.has(id));
    if (courses.has(point.course) || (wasLinked && !point.docs.length && !point.chats.length)) {
      knowledge.add(point.id);
      return false;
    }
    return true;
  });
  for (const point of db.knowledge) if (point.related) point.related = point.related.filter(id => !knowledge.has(id));
  const exercises = new Set();
  db.exercises = (db.exercises || []).filter(item => {
    if (courses.has(item.course)) {
      exercises.add(item.id);
      return false;
    }
    if (documents.has(item.sourceDocumentId)) delete item.sourceDocumentId;
    if (item.knowledgeIds) item.knowledgeIds = item.knowledgeIds.filter(id => !knowledge.has(id));
    return true;
  });
  db.practice = (db.practice || []).filter(item => !courses.has(item.course));
  db.questions = (db.questions || []).filter(id => !exercises.has(id));
  for (const id of courses) {
    if (db.folderNames) delete db.folderNames[id];
    if (db.summaries) delete db.summaries[id];
  }
  for (const [id, draft] of Object.entries(db.drafts || {})) {
    if (chats.has(id)) delete db.drafts[id];
    else {
      if (draft.refs) draft.refs = keepQuotes(draft.refs);
      if (draft.attachments) draft.attachments = draft.attachments.filter(value => typeof value !== "string" || !documents.has(value));
    }
  }
  db.recent = (db.recent || []).filter(visit => !courses.has(visit.course) && !chats.has(visit.chat) &&
    (!documents.has(visit.doc) || visit.chat)).map(visit => documents.has(visit.doc) ? {...visit, doc:null} : visit);
  if (documents.has(db.lastOpened?.document?.id)) delete db.lastOpened.document;
  if (chats.has(db.lastOpened?.conversation?.id)) delete db.lastOpened.conversation;
  return {documents};
}

export function markItems(db, kind, ids, flag, batch, includeChats = true) {
  const markedAt=Date.now();
  const roots = new Set(ids);
  const courses = kind === "courses" ? roots : new Set();
  const docs = kind === "documents" ? roots : new Set();
  const chats = conversationSubtree(db.chats, kind === "chats" ? ids :
    db.chats.filter(c => courses.has(c.course) || (includeChats && docs.has(c.doc))).map(c => c.id));
  for (const collection of collections) {
    for (const item of db[collection]) {
      const affected = (collection === kind && roots.has(item.id)) || courses.has(item.course)
        || (collection === "chats" && chats.has(item.id));
      if (affected && !item[flag] && !(flag === "archived" && item.trash)) {
        item[flag] = true;
        item[flag==="trash" ? "deletedAt" : "archivedAt"]=markedAt;
        item[flag+"Batch"] = batch;
      }
    }
  }
}

export function restoreItems(db, kind, id) {
  const selected = db[kind].find(item => item.id === id);
  if (!selected) return;
  const flag = selected.trash ? "trash" : "archived";
  const batch = selected[flag+"Batch"];
  function clear(item, key) {item[key] = false; delete item[key+"Batch"];delete item[key==="trash"?"deletedAt":"archivedAt"];}
  for (const group of collections) {
    for (const item of db[group]) {
      if (item === selected || (batch && item[flag+"Batch"] === batch)) {
        clear(item, flag);
      }
    }
  }
  // A restored child needs a visible path; leave independently removed siblings alone.
  {
    const visited = new Set();
    let node = selected;
    while (node && !visited.has(node.id)) {
      visited.add(node.id);
      const parents = [db.courses.find(c => c.id === node.course),
        db.documents.find(d => d.id === node.doc),db.chats.find(c => c.id === node.parent)].filter(Boolean);
      for (const parent of parents) for (const key of ["trash","archived"]) if (parent[key]) clear(parent,key);
      node = parents.find(parent => parent.id === node.parent);
    }
  }
}
