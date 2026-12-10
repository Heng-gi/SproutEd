import type { keys } from "./records.ts";

export type WorkspaceTable = keyof typeof keys;
export type ProjectedRow = Record<string, unknown>;
export type ProjectedTables = Record<WorkspaceTable, Map<string, ProjectedRow>>;

// The SQL drivers supply the table-specific values. JSON metadata includes fields
// defined by older clients, which the workspace reader has to pass through.
export type StoredRow = Record<string, any>;
export type StoredTables = Record<WorkspaceTable, StoredRow[]>;

export type WorkspaceItem = {
  id: string;
  createdAt?: number | null;
  updatedAt?: number | null;
  archived?: boolean;
  archivedAt?: number | null;
  trash?: boolean;
  deletedAt?: number | null;
};
export type CourseSheet = {
  columns: 1 | 2 | 3 | 4 | 5 | 6; size: "Small" | "Medium" | "Large"; highlight: boolean; weakFirst: boolean;
  fontSizePt?: number; marginMm?: number; lineSpacing?: number;
  pageLimit?: 0 | 1 | 2 | 3 | 4;
  sources?: string[];
  rows: { id: string; title: string; text: string; example?: string; highlight?: string; manual?: boolean;
    marks?: Partial<Record<"title" | "text" | "example", [number, number][]>>;
    docId?: string; page?: number; chatId?: string; messageIndex?: number }[];
};
export type StudyTask = {
  topic: string; reading: string; documents: string[]; exercises: string[];
  question?: string; answer?: string; done: boolean;
};
export type CourseItem = WorkspaceItem & {
  name: string; cheatSheet?: CourseSheet; memoryEnabled?: boolean; description?: string; icon?: string;
  studyPlans?: Record<string,string>;
  studySchedules?: Record<string,StudyTask[]>;
};
export type CourseRecord = WorkspaceItem & {course: string};
export type DocumentItem = CourseRecord & {
  name: string; type: string; folder?: string; bytes?: number; page?: number;
  pages?: number; text?: string; textUnavailable?: boolean; demo?: boolean;
  initialPage?: number; lastReadAt?: number | null; openedAt?: number | null;
  pageStarts?: {page: number; start: number}[];
  position?: {page?: number; visited?: boolean}; lastChunkId?: string | null;
};
export type MessageQuote = {
  id?: string; doc?: string | null; chat?: string | null; messageIndex?: number; text: string;
};
export type WorkspaceMessage = {
  id?: string; text: string; role: string; createdAt?: number | null; parentId?: string; modelId?: string;
  documents?: {id: string; name: string; text?: string; isImage?: boolean; previewUrl?: string}[];
  sources?: {doc: string; page?: number}[];
  refs?: MessageQuote[];
};
export type ChatItem = CourseRecord & {
  title?: string; doc?: string | null; parent?: string | null; messages: WorkspaceMessage[];
  originHighlightId?: string; lastOpenedAt?: number | null;
};
export type HighlightItem = WorkspaceItem & MessageQuote & {
  page?: number; chats: string[]; color?: string; note?: string;
};
export type KnowledgeItem = CourseRecord & {
  name: string; description?: string; origin?: string; note?: string;
  chats?: string[]; docs?: string[]; related?: string[]; merged?: boolean;
};
export type ExerciseItem = CourseRecord & {
  prompt: string; kind?: string; difficulty?: string | null; options?: unknown[];
  answer?: number | string | null; explanation?: string; sourceDocumentId?: string;
  sourcePage?: number | null; sourceType?: string; source?: string; removedAt?: number;
  topic?: string; knowledgeIds?: string[]; setId?: string; setName?: string;
  provenance?: {referenceIds?: string[]; sourceUrl?: string; publisher?: string; retrievedAt?: number; model?: string; answerPage?: number};
  answerOrigin?: "source" | "generated" | "missing" | "user";
};
export type PracticeItem = CourseRecord & {
  title?: string; startedAt?: number | null; date?: string; score?: number | null;
  results: {id: string; answer?: string | number | null; score?: number | null; feedback?: string}[];
};
export type RecentVisit = {course: string; doc?: string | null; chat?: string | null; time: number | null};
type LastVisit = {id: string; at: number | null};
export type WorkspaceState = {
  courses: CourseItem[];
  documents: DocumentItem[];
  chats: ChatItem[];
  highlights: HighlightItem[];
  knowledge: KnowledgeItem[];
  exercises: ExerciseItem[];
  practice: PracticeItem[];
  recent: RecentVisit[];
  questions: string[];
  folders: string[];
  folderNames: Record<string, string[]>;
  drafts: Record<string, unknown>;
  summaries: Record<string, unknown[]>;
  settings: unknown;
  lastOpened: {document?: LastVisit; conversation?: LastVisit};
};

export type AddProjectedRow = (table: WorkspaceTable, row: ProjectedRow) => void;
export type SameCourse = <T extends CourseRecord>(course: string, other: T | undefined, label: string) => asserts other is T;
