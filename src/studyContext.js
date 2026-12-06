import {uid} from "./data.js";

export const imageFileExtensions = ["png", "jpg", "jpeg", "webp", "bmp", "gif", "avif"];
export const textFileExtensions = [
  "txt", "md", "markdown", "csv", "json", "xml", "yaml", "yml",
  "html", "htm", "rtf", "tex", "py", "js", "jsx", "ts", "tsx",
  "java", "c", "cpp", "h", "hpp", "sql", "sh", "css", "log",
];
export const spreadsheetExtensions = ["xlsx"];
export const documentFileTypes = [
  ".pdf", ".ppt", ".pptx", ".doc", ".docx",
  ...spreadsheetExtensions.map(ext => "." + ext),
  ...textFileExtensions.map(ext => "." + ext),
  ...imageFileExtensions.map(ext => "." + ext),
].join(",");
export const documentType = name => name.slice(name.lastIndexOf(".") + 1).toUpperCase();
export const supportedDocument = name => name.includes(".") && documentFileTypes.split(",").includes("." + documentType(name).toLowerCase());
export const isImageDocument = type => imageFileExtensions.includes(type?.toLowerCase());
export const isTextDocument = type => textFileExtensions.includes(type?.toLowerCase());
export const isSpreadsheetDocument = type => spreadsheetExtensions.includes(type?.toLowerCase());
export const documentMime = type => type === "PDF" ? "application/pdf" :
  isImageDocument(type) ? "image/" + (type === "JPG" ? "jpeg" : type.toLowerCase()) : "application/octet-stream";
export const isOfficeDocument = type => ["PPT", "PPTX", "DOC", "DOCX"].includes(type);
export const isPagedDocument = type => type === "PDF" || isOfficeDocument(type);
export const knowledgeKey = value => value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

export function excerpt(text, limit) {
  if (text.length <= limit) return text;
  const size = Math.floor((limit - 10) / 3);
  const middle = Math.floor((text.length - size) / 2);
  return [text.slice(0, size), text.slice(middle, middle + size), text.slice(-size)].join("\n…\n");
}

export function parseKnowledge(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");
  const result = JSON.parse(cleaned);
  if (!Array.isArray(result)) throw new Error("Could not generate knowledge points. Try again.");
  const seen = new Set();
  return result.flatMap(item => {
    const name = typeof item?.name === "string" ? item.name.trim().slice(0, 80) : "";
    const key = knowledgeKey(name);
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{name, description: typeof item.description === "string" ? item.description.trim().slice(0, 500) : ""}];
  }).slice(0, 6);
}

export function linkKnowledge(state, owner, entries, nameOf = item => item.name) {
  const field = owner.kind;
  const record = state[field].find(item => item.id === owner.id);
  if (!record || record.trash || record.archived || state.courses.find(item => item.id === record.course)?.trash) return;
  for (const entry of entries) {
    let concept = state.knowledge.find(item => item.course === record.course && !item.merged &&
      (item.id === entry.id || [item.name, nameOf(item)].some(name => knowledgeKey(name) === knowledgeKey(entry.name))));
    const key = knowledgeKey(entry.name);
    const keys = [key, ...(concept ? [concept.id, knowledgeKey(concept.name), knowledgeKey(nameOf(concept))] : [])];
    if (entry.automatic && (record.ignoredKnowledge || []).some(ignored => keys.includes(ignored))) continue;
    if (!concept) {
      concept = {id:uid(), course:record.course, name:entry.name, description:entry.description || "", docs:[], chats:[], related:[], note:""};
      state.knowledge.push(concept);
    } else if (entry.replaceDescription) {
      concept.description = entry.description;
    }
    const links = field === "documents" ? "docs" : "chats";
    concept[links] ||= [];
    if (!concept[links].includes(record.id)) concept[links].push(record.id);
    if (!entry.automatic && record.ignoredKnowledge) {
      record.ignoredKnowledge = record.ignoredKnowledge.filter(ignored => !keys.includes(ignored));
    }
  }
}

export function matchingKnowledge(concepts, text, names = item => [item.name]) {
  const normalized = knowledgeKey(text);
  return concepts.filter(item => names(item).some(name => {
    const key = knowledgeKey(name || "");
    if (!key) return false;
    if (/[^\x00-\x7f]/.test(key)) return normalized.includes(key);
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(^|[^a-z0-9_])" + escaped + "($|[^a-z0-9_])").test(normalized);
  }));
}

// A saved course link belongs to this course. Other attachments carry their own readable copy.
export function messageAttachment(record, courseId) {
  if (record.course === courseId) return {id:record.id, name:record.name};
  return {
    id: record.course ? uid() : record.id,
    name: record.name,
    text: documentContext(record),
    ...(record.isImage && {isImage: true}),
    ...(typeof record.previewUrl === "string" && record.previewUrl.startsWith("data:image/") && record.previewUrl.length <= 280000 && {previewUrl: record.previewUrl}),
  };
}

export function documentContext(document) {
  if (document?.text) return document.text;
  if (!document?.demo) return "";
  if (["mpi", "mpi2"].includes(document.id)) {
    return "MPI collective communication. In all-to-all exchange, every process sends data to every other process. MPI_Alltoall uses the same count for every destination. MPI_Alltoallv supports variable counts. Counts describe the size of each data block and displacements describe where it begins.";
  }
  const topics = {
    sql: "Relational algebra describes operations on relations. Selection filters tuples, projection selects attributes and joins combine relations.",
    slides: "OpenMP supports shared-memory programming. Threads share a process address space and may require synchronization when updating shared state.",
    paper: "Memory consistency describes visibility and ordering of memory operations across threads. Synchronization establishes ordering for shared state.",
    process: "Processes and threads divide work into independent execution units. Threads share resources within a process and coordinate when accessing shared state.",
    threads: "Threads and synchronization. Identify shared state and decide which operations can proceed independently. A mutex can protect shared updates.",
  };
  return topics[document.id] || "";
}

export function findDocumentMatch(item, query) {
  const normalize = value => String(value || "").normalize("NFKC").toLowerCase();
  const term = normalize(String(query || "").trim());
  if (!term) return null;
  const original = documentContext(item);
  if (!original) return null;
  const makeSnippet = (source, normalized, offset) => {
    const start = Math.max(0, offset - 25);
    const end = Math.min(normalized.length, offset + Math.max(85, term.length));
    const base = source.length === normalized.length ? source : normalized;
    return (start ? "…" : "") + base.slice(start, end).replace(/\s+/g, " ") + (end < normalized.length ? "…" : "");
  };
  const starts = Array.isArray(item?.pageStarts) ? item.pageStarts : [];
  for (let i = 0; i < starts.length; i++) {
    const row = starts[i];
    const slice = original.slice(row.start, starts[i + 1]?.start ?? original.length);
    const normalized = normalize(slice);
    const offset = normalized.indexOf(term);
    if (offset >= 0) return { page: row.page, snippet: makeSnippet(slice, normalized, offset) };
  }
  const normalized = normalize(original);
  const offset = normalized.indexOf(term);
  if (offset < 0) return null;
  const page = original.length === normalized.length ? starts.findLast(row => row.start <= offset)?.page : undefined;
  return { page, snippet: makeSnippet(original, normalized, offset) };
}

async function documentStorage(id, file) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open("ailearner-document-files", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction("files", file === undefined ? "readonly" : "readwrite");
      const store = transaction.objectStore("files");
      const request = file === null ? store.delete(id) : file ? store.put(file, id) : store.get(id);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const loadDocumentFile = id => documentStorage(id);
export const saveDocumentFile = (id, file) => documentStorage(id, file);
export const deleteDocumentFile = id => documentStorage(id, null);
