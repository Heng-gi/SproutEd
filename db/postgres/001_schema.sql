-- AILearner Personal Self-Hosted PostgreSQL 17 + pgvector 0.8 Schema (Merged Greenfield v2)
-- All application timestamps are stored in UTC (TIMESTAMP(3)).
--
-- Design Fusion (Best of Both Worlds):
--   1. Full BCNF Normalization (adopted from teammate's 004_normalization):
--      - Replaced 3 MySQL-legacy generated columns (`primary_flag`, `origin_flag`, `active_name`)
--        with PostgreSQL native partial unique indexes.
--      - Dropped redundant derivable columns (`dimensions` on vector tables, `is_correct` on
--        `question_attempts`) and exposed `question_attempts_v` view.
--      - Strengthened `mistake_records` referential integrity via `UNIQUE (attempt_id, question_id)`,
--        `UNIQUE (latest_attempt_id)`, and composite FK `(latest_attempt_id, question_id)`.
--      - Added comprehensive PostgreSQL foreign-key indexes across all child tables.
--   2. Storage4AI Engine (our personal-deployment storage optimizations):
--      - Pure FP16 (`halfvec`) + 1-bit Binary Quantization (`varbit`) on `rag_chunk_embeddings`
--        and `rag_vector_cache` (eliminating legacy FP32 bloat while remaining BCNF).
--      - Native CoW-Merkle hierarchical conversation memory (`conversation_memory_nodes`, Table #38)
--        with dual path encoding (`path_ids` + `path_key`) for zero-CTE tree retrieval & KV-Cache stability.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE COLLATION ailearner_case_insensitive (
  provider = icu,
  locale = 'und-u-ks-level2',
  deterministic = false
);

CREATE COLLATION ailearner_accent_insensitive (
  provider = icu,
  locale = 'und-u-ks-level1',
  deterministic = false
);

-- =============================================================================
-- 1. Accounts, Credentials & Session State (3 tables, BCNF)
-- =============================================================================

CREATE TABLE users (
  user_id CHAR(36) PRIMARY KEY,
  username VARCHAR(32) COLLATE ailearner_case_insensitive NOT NULL,
  email VARCHAR(254) COLLATE ailearner_accent_insensitive,
  session_version BIGINT CHECK (session_version BETWEEN 0 AND 4294967295) NOT NULL DEFAULT 0,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  workspace_version BIGINT CHECK (workspace_version >= 0) NOT NULL DEFAULT 0,
  last_mutation_id CHAR(36),
  preferences JSONB
);

CREATE TABLE workspace_ai_settings (
  user_id CHAR(36) PRIMARY KEY,
  revision BIGINT CHECK (revision BETWEEN 0 AND 4294967295) NOT NULL,
  configuration JSONB NOT NULL,
  credentials JSONB NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- =============================================================================
-- 2. Courses, Folders & Dual-Track Documents (6 tables: 5 BCNF + 1 3NF)
-- =============================================================================

CREATE TABLE courses (
  course_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  owner_id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  icon VARCHAR(50),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  ui_meta JSONB,
  FOREIGN KEY (owner_id) REFERENCES users(user_id)
);

CREATE TABLE folders (
  folder_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  name VARCHAR(200) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE folder_hierarchy (
  folder_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  parent_folder_id VARCHAR(128) COLLATE "C" NOT NULL,
  FOREIGN KEY (folder_id) REFERENCES folders(folder_id),
  FOREIGN KEY (parent_folder_id) REFERENCES folders(folder_id),
  CHECK (folder_id <> parent_folder_id)
);

CREATE TABLE documents (
  document_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  folder_id VARCHAR(128) COLLATE "C" NOT NULL,
  uploader_id CHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  file_uri VARCHAR(512) NOT NULL,
  file_type VARCHAR(16) NOT NULL,
  file_size BIGINT CHECK (file_size >= 0),
  status VARCHAR(24) NOT NULL,
  uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  ui_meta JSONB,
  FOREIGN KEY (folder_id) REFERENCES folders(folder_id),
  FOREIGN KEY (uploader_id) REFERENCES users(user_id)
);

CREATE TABLE document_chunks (
  chunk_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  document_id VARCHAR(128) COLLATE "C" NOT NULL,
  chunk_index BIGINT CHECK (chunk_index BETWEEN 0 AND 4294967295) NOT NULL,
  page_number BIGINT CHECK (page_number BETWEEN 0 AND 4294967295),
  slide_number BIGINT CHECK (slide_number BETWEEN 0 AND 4294967295),
  content TEXT NOT NULL,
  position_data JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (document_id, chunk_index),
  UNIQUE (document_id, chunk_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

CREATE TABLE document_read_progress (
  user_id CHAR(36) NOT NULL,
  document_id VARCHAR(128) COLLATE "C" NOT NULL,
  last_page_number BIGINT CHECK (last_page_number BETWEEN 0 AND 4294967295),
  last_chunk_id VARCHAR(128) COLLATE "C",
  position_data JSONB,
  last_read_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, document_id),
  FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id),
  FOREIGN KEY (document_id, last_chunk_id) REFERENCES document_chunks(document_id, chunk_id),
  CHECK (last_page_number IS NULL OR last_page_number > 0)
);

-- =============================================================================
-- 3. Storage4AI Vector Engine (2 BCNF tables: Pure FP16 halfvec + 1-bit BQ)
-- =============================================================================

CREATE TABLE rag_chunk_embeddings (
  chunk_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  model_fingerprint BYTEA NOT NULL,
  content_sha256 BYTEA NOT NULL,
  embedding_fp16 halfvec NOT NULL,
  embedding_bq varbit NOT NULL,
  indexed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_rag_embedding_chunk FOREIGN KEY (chunk_id)
    REFERENCES document_chunks(chunk_id) ON DELETE CASCADE,
  CONSTRAINT chk_rag_embedding_size CHECK (
    vector_dims(embedding_fp16) BETWEEN 1 AND 8192
    AND bit_length(embedding_bq) = vector_dims(embedding_fp16)
  )
);

CREATE TABLE rag_vector_cache (
  owner_id CHAR(36) NOT NULL,
  model_fingerprint BYTEA NOT NULL,
  content_sha256 BYTEA NOT NULL,
  embedding_fp16 halfvec NOT NULL,
  embedding_bq varbit NOT NULL,
  hit_count BIGINT NOT NULL DEFAULT 0 CHECK (hit_count >= 0),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_used_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (owner_id, model_fingerprint, content_sha256),
  CONSTRAINT fk_rag_vector_cache_owner FOREIGN KEY (owner_id)
    REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT chk_rag_vector_cache_dims CHECK (
    vector_dims(embedding_fp16) BETWEEN 1 AND 8192
    AND bit_length(embedding_bq) = vector_dims(embedding_fp16)
  )
);

-- =============================================================================
-- 4. Hierarchical Conversations, TreeMem Memory, Annotations & Knowledge Graph
-- =============================================================================

CREATE TABLE conversations (
  conversation_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  title VARCHAR(255),
  created_by CHAR(36) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  ui_meta JSONB,
  FOREIGN KEY (course_id) REFERENCES courses(course_id),
  FOREIGN KEY (created_by) REFERENCES users(user_id)
);

CREATE TABLE conversation_hierarchy (
  conversation_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  parent_id VARCHAR(128) COLLATE "C" NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id),
  FOREIGN KEY (parent_id) REFERENCES conversations(conversation_id),
  CHECK (conversation_id <> parent_id)
);

-- Table #38: CoW-Merkle Hierarchical Conversation Memory Cache (intentional derived materialized index)
CREATE TABLE conversation_memory_nodes (
  conversation_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  owner_id CHAR(36) NOT NULL,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  root_id VARCHAR(128) COLLATE "C" NOT NULL,
  parent_id VARCHAR(128) COLLATE "C",
  depth SMALLINT NOT NULL DEFAULT 0 CHECK (depth >= 0 AND depth <= 64),
  path_ids TEXT[] NOT NULL,
  path_key TEXT COLLATE "C" NOT NULL,
  primary_doc_id VARCHAR(128) COLLATE "C",
  anchor_page INTEGER,
  message_count INTEGER NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  delta_sha256 BYTEA NOT NULL,
  parent_merkle_hash BYTEA,
  merkle_hash BYTEA NOT NULL,
  l0_content TEXT NOT NULL,
  l1_summary TEXT NOT NULL,
  l2_anchor TEXT NOT NULL,
  l0_tokens INTEGER NOT NULL DEFAULT 0 CHECK (l0_tokens >= 0),
  l1_tokens INTEGER NOT NULL DEFAULT 0 CHECK (l1_tokens >= 0),
  l2_tokens INTEGER NOT NULL DEFAULT 0 CHECK (l2_tokens >= 0),
  keywords TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_treemem_conv FOREIGN KEY (conversation_id)
    REFERENCES conversations(conversation_id) ON DELETE CASCADE,
  CONSTRAINT fk_treemem_owner FOREIGN KEY (owner_id)
    REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE user_recent_state (
  user_id CHAR(36) PRIMARY KEY,
  last_document_id VARCHAR(128) COLLATE "C",
  last_conversation_id VARCHAR(128) COLLATE "C",
  document_opened_at TIMESTAMP(3),
  conversation_opened_at TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (last_document_id) REFERENCES documents(document_id),
  FOREIGN KEY (last_conversation_id) REFERENCES conversations(conversation_id)
);

CREATE TABLE messages (
  message_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL,
  parent_message_id VARCHAR(128) COLLATE "C",
  role TEXT CHECK (role IN ('user', 'assistant', 'system')) NOT NULL,
  content TEXT,
  status VARCHAR(24) NOT NULL,
  model_id VARCHAR(180),
  seq BIGINT CHECK (seq BETWEEN 0 AND 4294967295) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id),
  CONSTRAINT messages_parent_message_id_fkey FOREIGN KEY (parent_message_id)
    REFERENCES messages(message_id) DEFERRABLE INITIALLY IMMEDIATE,
  UNIQUE (conversation_id, seq)
);

CREATE TABLE message_parts (
  part_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  message_id VARCHAR(128) COLLATE "C" NOT NULL,
  part_index BIGINT CHECK (part_index BETWEEN 0 AND 4294967295) NOT NULL,
  part_type VARCHAR(24) NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (message_id, part_index),
  FOREIGN KEY (message_id) REFERENCES messages(message_id)
);

CREATE TABLE highlights (
  highlight_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  document_id VARCHAR(128) COLLATE "C",
  message_id VARCHAR(128) COLLATE "C",
  page_number BIGINT CHECK (page_number BETWEEN 0 AND 4294967295),
  text_snapshot TEXT NOT NULL,
  position_data JSONB NOT NULL,
  color VARCHAR(32),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  FOREIGN KEY (document_id) REFERENCES documents(document_id),
  FOREIGN KEY (message_id) REFERENCES messages(message_id),
  CHECK ((document_id IS NULL) <> (message_id IS NULL))
);

CREATE TABLE message_references (
  reference_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  message_id VARCHAR(128) COLLATE "C" NOT NULL,
  highlight_id VARCHAR(128) COLLATE "C",
  source_document_id VARCHAR(128) COLLATE "C",
  source_message_id VARCHAR(128) COLLATE "C",
  text_snapshot TEXT NOT NULL,
  position_data JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (message_id) REFERENCES messages(message_id),
  FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id),
  FOREIGN KEY (source_document_id) REFERENCES documents(document_id),
  FOREIGN KEY (source_message_id) REFERENCES messages(message_id)
);

-- BCNF: at most one primary document per conversation via partial unique index
CREATE TABLE conversation_documents (
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL,
  document_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type TEXT CHECK (relation_type IN ('primary', 'reference', 'context')) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (conversation_id, document_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

-- BCNF: at most one origin highlight per conversation via partial unique index
CREATE TABLE conversation_highlights (
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL,
  highlight_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type TEXT CHECK (relation_type IN ('origin', 'context')) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (conversation_id, highlight_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id),
  FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id)
);

-- BCNF: unique active concept name per course via partial unique index
CREATE TABLE knowledge_points (
  knowledge_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  canonical_name VARCHAR(160) NOT NULL,
  description TEXT,
  origin VARCHAR(20) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  personal_note TEXT,
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE knowledge_relations (
  source_knowledge_id VARCHAR(128) COLLATE "C" NOT NULL,
  target_knowledge_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24) NOT NULL,
  confidence DECIMAL(5,4),
  origin VARCHAR(20),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (source_knowledge_id, target_knowledge_id, relation_type),
  FOREIGN KEY (source_knowledge_id) REFERENCES knowledge_points(knowledge_id),
  FOREIGN KEY (target_knowledge_id) REFERENCES knowledge_points(knowledge_id),
  CHECK (source_knowledge_id <> target_knowledge_id)
);

CREATE TABLE conversation_knowledge (
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL,
  knowledge_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (conversation_id, knowledge_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id),
  FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id)
);

CREATE TABLE knowledge_documents (
  knowledge_id VARCHAR(128) COLLATE "C" NOT NULL,
  document_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (knowledge_id, document_id),
  FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

CREATE TABLE notes (
  note_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  title VARCHAR(255) NOT NULL,
  content TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE note_documents (
  note_id VARCHAR(128) COLLATE "C" NOT NULL,
  document_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (note_id, document_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

CREATE TABLE note_highlights (
  note_id VARCHAR(128) COLLATE "C" NOT NULL,
  highlight_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (note_id, highlight_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id),
  FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id)
);

CREATE TABLE note_conversations (
  note_id VARCHAR(128) COLLATE "C" NOT NULL,
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (note_id, conversation_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id)
);

-- =============================================================================
-- 5. Exercises, Provenance & Practice Loop (10 tables: 9 BCNF + 1 intentional 2NF)
-- =============================================================================

CREATE TABLE questions (
  question_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  canonical_content TEXT NOT NULL,
  question_type VARCHAR(40),
  difficulty VARCHAR(24),
  extraction_status VARCHAR(24) NOT NULL,
  options_json JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE question_sources (
  source_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  question_id VARCHAR(128) COLLATE "C" NOT NULL,
  document_id VARCHAR(128) COLLATE "C",
  source_type VARCHAR(24) NOT NULL,
  page_number BIGINT CHECK (page_number BETWEEN 0 AND 4294967295),
  source_text TEXT,
  ui_meta JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (question_id) REFERENCES questions(question_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id),
  CHECK ((source_type = 'document') = (document_id IS NOT NULL))
);

CREATE TABLE question_answers (
  answer_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  question_id VARCHAR(128) COLLATE "C" NOT NULL,
  answer_content TEXT NOT NULL,
  explanation TEXT,
  verification_status VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (question_id) REFERENCES questions(question_id)
);

CREATE TABLE answer_sources (
  answer_id VARCHAR(128) COLLATE "C" NOT NULL,
  source_id VARCHAR(128) COLLATE "C" NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (answer_id, source_id),
  FOREIGN KEY (answer_id) REFERENCES question_answers(answer_id),
  FOREIGN KEY (source_id) REFERENCES question_sources(source_id)
);

CREATE TABLE question_knowledge (
  question_id VARCHAR(128) COLLATE "C" NOT NULL,
  knowledge_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24),
  PRIMARY KEY (question_id, knowledge_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id),
  FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id)
);

CREATE TABLE question_collections (
  collection_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  owner_id CHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id),
  FOREIGN KEY (owner_id) REFERENCES users(user_id)
);

CREATE TABLE collection_memberships (
  collection_id VARCHAR(128) COLLATE "C" NOT NULL,
  question_id VARCHAR(128) COLLATE "C" NOT NULL,
  added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sort_order BIGINT CHECK (sort_order BETWEEN 0 AND 4294967295),
  PRIMARY KEY (collection_id, question_id),
  FOREIGN KEY (collection_id) REFERENCES question_collections(collection_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id)
);

CREATE TABLE practice_sessions (
  session_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  course_id VARCHAR(128) COLLATE "C" NOT NULL,
  user_id CHAR(36) NOT NULL,
  title VARCHAR(255),
  started_at TIMESTAMP(3) NOT NULL,
  completed_at TIMESTAMP(3),
  status VARCHAR(24) NOT NULL,
  deleted_at TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id),
  FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- BCNF: is_correct is derived from score (= 100) via question_attempts_v
CREATE TABLE question_attempts (
  attempt_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  session_id VARCHAR(128) COLLATE "C" NOT NULL,
  question_id VARCHAR(128) COLLATE "C" NOT NULL,
  answer_content TEXT,
  score DECIMAL(6,2),
  feedback TEXT,
  submitted_at TIMESTAMP(3) NOT NULL,
  seq BIGINT CHECK (seq BETWEEN 0 AND 4294967295) NOT NULL,
  UNIQUE (session_id, seq),
  CONSTRAINT question_attempts_id_question_key UNIQUE (attempt_id, question_id),
  FOREIGN KEY (session_id) REFERENCES practice_sessions(session_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id)
);

CREATE VIEW question_attempts_v AS
  SELECT
    a.*,
    CASE WHEN a.score IS NULL THEN NULL ELSE (a.score = 100) END AS is_correct
  FROM question_attempts AS a;

CREATE TABLE mistake_records (
  mistake_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  question_id VARCHAR(128) COLLATE "C" NOT NULL,
  latest_attempt_id VARCHAR(128) COLLATE "C" NOT NULL,
  status VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (user_id, question_id),
  CONSTRAINT mistake_records_latest_attempt_key UNIQUE (latest_attempt_id),
  FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id),
  FOREIGN KEY (latest_attempt_id) REFERENCES question_attempts(attempt_id),
  CONSTRAINT mistake_records_latest_attempt_same_question
    FOREIGN KEY (latest_attempt_id, question_id)
    REFERENCES question_attempts(attempt_id, question_id)
);

-- =============================================================================
-- 6. BCNF Partial Unique Indexes, Foreign-Key Indexes & Storage4AI Indexes
-- =============================================================================

-- Account uniqueness
CREATE UNIQUE INDEX users_username_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

-- BCNF partial unique indexes (replacing MySQL-legacy generated flag columns)
CREATE UNIQUE INDEX conversation_documents_one_primary
  ON conversation_documents (conversation_id) WHERE relation_type = 'primary';
CREATE UNIQUE INDEX conversation_highlights_one_origin
  ON conversation_highlights (conversation_id) WHERE relation_type = 'origin';
CREATE UNIQUE INDEX knowledge_points_active_name
  ON knowledge_points (course_id, canonical_name COLLATE ailearner_accent_insensitive)
  WHERE deleted_at IS NULL;

-- Comprehensive PostgreSQL foreign-key indexes (preventing child seq-scans on parent DELETE/JOIN)
CREATE INDEX idx_courses_owner ON courses (owner_id);
CREATE INDEX idx_folders_course ON folders (course_id);
CREATE INDEX idx_folder_hierarchy_parent ON folder_hierarchy (parent_folder_id);
CREATE INDEX idx_documents_folder ON documents (folder_id);
CREATE INDEX idx_documents_uploader ON documents (uploader_id);
CREATE INDEX idx_conversations_course_updated ON conversations (course_id, updated_at);
CREATE INDEX idx_conversations_created_by ON conversations (created_by);
CREATE INDEX idx_conversation_hierarchy_parent ON conversation_hierarchy (parent_id);
CREATE INDEX idx_user_recent_state_doc ON user_recent_state (last_document_id);
CREATE INDEX idx_user_recent_state_conv ON user_recent_state (last_conversation_id);
CREATE INDEX idx_document_read_progress_chunk ON document_read_progress (document_id, last_chunk_id);
CREATE INDEX idx_messages_created_conv ON messages (created_at, conversation_id);
CREATE INDEX idx_messages_parent ON messages (parent_message_id);
CREATE INDEX idx_highlights_document ON highlights (document_id);
CREATE INDEX idx_highlights_message ON highlights (message_id);
CREATE INDEX idx_message_references_message ON message_references (message_id);
CREATE INDEX idx_message_references_highlight ON message_references (highlight_id);
CREATE INDEX idx_message_references_source_doc ON message_references (source_document_id);
CREATE INDEX idx_message_references_source_msg ON message_references (source_message_id);
CREATE INDEX idx_conversation_documents_doc ON conversation_documents (document_id);
CREATE INDEX idx_conversation_highlights_hl ON conversation_highlights (highlight_id);
CREATE INDEX idx_knowledge_relations_target ON knowledge_relations (target_knowledge_id);
CREATE INDEX idx_conversation_knowledge_kp ON conversation_knowledge (knowledge_id);
CREATE INDEX idx_knowledge_documents_doc ON knowledge_documents (document_id);
CREATE INDEX idx_notes_course ON notes (course_id);
CREATE INDEX idx_note_documents_doc ON note_documents (document_id);
CREATE INDEX idx_note_highlights_hl ON note_highlights (highlight_id);
CREATE INDEX idx_note_conversations_conv ON note_conversations (conversation_id);
CREATE INDEX idx_questions_course ON questions (course_id);
CREATE INDEX idx_question_sources_question ON question_sources (question_id);
CREATE INDEX idx_question_sources_doc ON question_sources (document_id);
CREATE INDEX idx_question_answers_question ON question_answers (question_id);
CREATE INDEX idx_answer_sources_source ON answer_sources (source_id);
CREATE INDEX idx_question_knowledge_kp ON question_knowledge (knowledge_id);
CREATE INDEX idx_question_collections_course ON question_collections (course_id);
CREATE INDEX idx_question_collections_owner ON question_collections (owner_id);
CREATE INDEX idx_collection_memberships_question ON collection_memberships (question_id);
CREATE INDEX idx_practice_sessions_course ON practice_sessions (course_id);
CREATE INDEX idx_practice_sessions_user ON practice_sessions (user_id);
CREATE INDEX idx_question_attempts_question ON question_attempts (question_id);
CREATE INDEX idx_mistake_records_question ON mistake_records (question_id);

-- Active-row partial query indexes
CREATE INDEX idx_folders_course_active
  ON folders (course_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_documents_folder_active
  ON documents (folder_id, status) WHERE deleted_at IS NULL AND archived_at IS NULL;
CREATE INDEX idx_highlights_document_active
  ON highlights (document_id) WHERE deleted_at IS NULL AND document_id IS NOT NULL;
CREATE INDEX idx_question_sources_document_active
  ON question_sources (document_id) WHERE document_id IS NOT NULL;

-- Vector & Deduplication Indexes
CREATE INDEX idx_rag_chunk_embeddings_fp_sha
  ON rag_chunk_embeddings (model_fingerprint, content_sha256);
CREATE INDEX idx_rag_vector_cache_owner_used
  ON rag_vector_cache (owner_id, last_used_at DESC);

-- TreeMem Hierarchical Memory Indexes
CREATE INDEX idx_treemem_course_active
  ON conversation_memory_nodes (owner_id, course_id, is_active);
CREATE INDEX idx_treemem_path_key
  ON conversation_memory_nodes (owner_id, path_key);
CREATE INDEX idx_treemem_root
  ON conversation_memory_nodes (owner_id, root_id);
CREATE INDEX idx_treemem_parent_merkle
  ON conversation_memory_nodes (owner_id, parent_merkle_hash);
CREATE INDEX idx_treemem_path_ids_gin
  ON conversation_memory_nodes USING GIN (path_ids);

-- =============================================================================
-- 7. Automatic Timestamp Triggers
-- =============================================================================

CREATE FUNCTION ailearner_touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    NEW.updated_at = CURRENT_TIMESTAMP(3);
  END IF;
  RETURN NEW;
END;
$body$;

CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION ailearner_touch_updated_at();
CREATE TRIGGER ai_settings_updated_at BEFORE UPDATE ON workspace_ai_settings
  FOR EACH ROW EXECUTE FUNCTION ailearner_touch_updated_at();
CREATE TRIGGER user_recent_state_updated_at BEFORE UPDATE ON user_recent_state
  FOR EACH ROW EXECUTE FUNCTION ailearner_touch_updated_at();
