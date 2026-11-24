import {conversationSubtree} from "./highlights.js";

const collections = ["courses", "documents", "chats"];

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
