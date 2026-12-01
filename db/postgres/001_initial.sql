-- PostgreSQL 17. Application timestamps are stored in UTC.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE COLLATION ailearner_case_insensitive (provider = icu, locale = 'und-u-ks-level2', deterministic = false);
CREATE COLLATION ailearner_accent_insensitive (provider = icu, locale = 'und-u-ks-level1', deterministic = false);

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

CREATE TABLE courses (
  course_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  owner_id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL, description TEXT, icon VARCHAR(50),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at TIMESTAMP(3), deleted_at TIMESTAMP(3), ui_meta JSONB,
  FOREIGN KEY (owner_id) REFERENCES users(user_id)
);

CREATE TABLE folders (
  folder_id VARCHAR(128) COLLATE "C" PRIMARY KEY, course_id VARCHAR(128) COLLATE "C" NOT NULL,
  name VARCHAR(200) NOT NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE folder_hierarchy (
  folder_id VARCHAR(128) COLLATE "C" PRIMARY KEY, parent_folder_id VARCHAR(128) COLLATE "C" NOT NULL,
  FOREIGN KEY (folder_id) REFERENCES folders(folder_id), FOREIGN KEY (parent_folder_id) REFERENCES folders(folder_id),
  CHECK (folder_id <> parent_folder_id)
);

CREATE TABLE documents (
  document_id VARCHAR(128) COLLATE "C" PRIMARY KEY, folder_id VARCHAR(128) COLLATE "C" NOT NULL,
  uploader_id CHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL, file_uri VARCHAR(512) NOT NULL, file_type VARCHAR(16) NOT NULL,
  file_size BIGINT CHECK (file_size >= 0), status VARCHAR(24) NOT NULL, uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at TIMESTAMP(3), deleted_at TIMESTAMP(3), ui_meta JSONB,
  FOREIGN KEY (folder_id) REFERENCES folders(folder_id), FOREIGN KEY (uploader_id) REFERENCES users(user_id)
);

CREATE TABLE document_chunks (
  chunk_id VARCHAR(128) COLLATE "C" PRIMARY KEY, document_id VARCHAR(128) COLLATE "C" NOT NULL,
  chunk_index BIGINT CHECK (chunk_index BETWEEN 0 AND 4294967295) NOT NULL, page_number BIGINT CHECK (page_number BETWEEN 0 AND 4294967295), slide_number BIGINT CHECK (slide_number BETWEEN 0 AND 4294967295),
  content TEXT NOT NULL, position_data JSONB, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (document_id, chunk_index), UNIQUE (document_id, chunk_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

CREATE TABLE rag_chunk_embeddings (
  chunk_id VARCHAR(128) COLLATE "C" PRIMARY KEY,
  model_fingerprint BYTEA NOT NULL,
  content_sha256 BYTEA NOT NULL,
  dimensions INTEGER NOT NULL,
  embedding vector NOT NULL,
  indexed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_rag_embedding_chunk FOREIGN KEY (chunk_id)
    REFERENCES document_chunks(chunk_id) ON DELETE CASCADE,
  CONSTRAINT chk_rag_embedding_size CHECK (
    dimensions BETWEEN 1 AND 8192 AND vector_dims(embedding) = dimensions
  )
);

CREATE TABLE conversations (
  conversation_id VARCHAR(128) COLLATE "C" PRIMARY KEY, course_id VARCHAR(128) COLLATE "C" NOT NULL,
  title VARCHAR(255), created_by CHAR(36) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at TIMESTAMP(3), deleted_at TIMESTAMP(3), ui_meta JSONB,
  FOREIGN KEY (course_id) REFERENCES courses(course_id), FOREIGN KEY (created_by) REFERENCES users(user_id)
);

CREATE TABLE conversation_hierarchy (
  conversation_id VARCHAR(128) COLLATE "C" PRIMARY KEY, parent_id VARCHAR(128) COLLATE "C" NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (parent_id) REFERENCES conversations(conversation_id),
  CHECK (conversation_id <> parent_id)
);

CREATE TABLE user_recent_state (
  user_id CHAR(36) PRIMARY KEY,
  last_document_id VARCHAR(128) COLLATE "C", last_conversation_id VARCHAR(128) COLLATE "C",
  document_opened_at TIMESTAMP(3), conversation_opened_at TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(user_id), FOREIGN KEY (last_document_id) REFERENCES documents(document_id),
  FOREIGN KEY (last_conversation_id) REFERENCES conversations(conversation_id)
);

CREATE TABLE document_read_progress (
  user_id CHAR(36) NOT NULL, document_id VARCHAR(128) COLLATE "C" NOT NULL,
  last_page_number BIGINT CHECK (last_page_number BETWEEN 0 AND 4294967295), last_chunk_id VARCHAR(128) COLLATE "C", position_data JSONB,
  last_read_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, document_id), FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id),
  FOREIGN KEY (document_id, last_chunk_id) REFERENCES document_chunks(document_id, chunk_id),
  CHECK (last_page_number IS NULL OR last_page_number > 0)
);

CREATE TABLE messages (
  message_id VARCHAR(128) COLLATE "C" PRIMARY KEY, conversation_id VARCHAR(128) COLLATE "C" NOT NULL,
  parent_message_id VARCHAR(128) COLLATE "C", role TEXT CHECK (role IN ('user','assistant','system')) NOT NULL,
  content TEXT, status VARCHAR(24) NOT NULL, model_id VARCHAR(180), seq BIGINT CHECK (seq BETWEEN 0 AND 4294967295) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (parent_message_id) REFERENCES messages(message_id),
  UNIQUE (conversation_id, seq)
);

CREATE TABLE message_parts (
  part_id VARCHAR(128) COLLATE "C" PRIMARY KEY, message_id VARCHAR(128) COLLATE "C" NOT NULL, part_index BIGINT CHECK (part_index BETWEEN 0 AND 4294967295) NOT NULL,
  part_type VARCHAR(24) NOT NULL, content TEXT NOT NULL, metadata JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), UNIQUE (message_id, part_index),
  FOREIGN KEY (message_id) REFERENCES messages(message_id)
);

CREATE TABLE highlights (
  highlight_id VARCHAR(128) COLLATE "C" PRIMARY KEY, document_id VARCHAR(128) COLLATE "C", message_id VARCHAR(128) COLLATE "C",
  page_number BIGINT CHECK (page_number BETWEEN 0 AND 4294967295), text_snapshot TEXT NOT NULL, position_data JSONB NOT NULL, color VARCHAR(32),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3),
  FOREIGN KEY (document_id) REFERENCES documents(document_id), FOREIGN KEY (message_id) REFERENCES messages(message_id),
  CHECK ((document_id IS NULL) <> (message_id IS NULL))
);

CREATE TABLE message_references (
  reference_id VARCHAR(128) COLLATE "C" PRIMARY KEY, message_id VARCHAR(128) COLLATE "C" NOT NULL, highlight_id VARCHAR(128) COLLATE "C",
  source_document_id VARCHAR(128) COLLATE "C", source_message_id VARCHAR(128) COLLATE "C", text_snapshot TEXT NOT NULL,
  position_data JSONB, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (message_id) REFERENCES messages(message_id), FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id),
  FOREIGN KEY (source_document_id) REFERENCES documents(document_id), FOREIGN KEY (source_message_id) REFERENCES messages(message_id)
);

CREATE TABLE conversation_documents (
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL, document_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type TEXT CHECK (relation_type IN ('primary','reference','context')) NOT NULL,
  primary_flag SMALLINT GENERATED ALWAYS AS (CASE WHEN relation_type='primary' THEN 1 END) STORED,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (conversation_id, document_id),
  UNIQUE (conversation_id, primary_flag),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

CREATE TABLE conversation_highlights (
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL, highlight_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type TEXT CHECK (relation_type IN ('origin','context')) NOT NULL,
  origin_flag SMALLINT GENERATED ALWAYS AS (CASE WHEN relation_type='origin' THEN 1 END) STORED,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (conversation_id, highlight_id),
  UNIQUE (conversation_id, origin_flag),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id)
);

CREATE TABLE knowledge_points (
  knowledge_id VARCHAR(128) COLLATE "C" PRIMARY KEY, course_id VARCHAR(128) COLLATE "C" NOT NULL, canonical_name VARCHAR(160) NOT NULL,
  description TEXT, origin VARCHAR(20) NOT NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3), personal_note TEXT,
  active_name VARCHAR(160) COLLATE ailearner_accent_insensitive GENERATED ALWAYS AS (CASE WHEN deleted_at IS NULL THEN canonical_name END) STORED,
  UNIQUE (course_id, active_name), FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE knowledge_relations (
  source_knowledge_id VARCHAR(128) COLLATE "C" NOT NULL, target_knowledge_id VARCHAR(128) COLLATE "C" NOT NULL,
  relation_type VARCHAR(24) NOT NULL, confidence DECIMAL(5,4), origin VARCHAR(20),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (source_knowledge_id,target_knowledge_id,relation_type),
  FOREIGN KEY (source_knowledge_id) REFERENCES knowledge_points(knowledge_id), FOREIGN KEY (target_knowledge_id) REFERENCES knowledge_points(knowledge_id),
  CHECK (source_knowledge_id <> target_knowledge_id)
);

CREATE TABLE conversation_knowledge (
  conversation_id VARCHAR(128) COLLATE "C" NOT NULL, knowledge_id VARCHAR(128) COLLATE "C" NOT NULL, relation_type VARCHAR(24),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (conversation_id,knowledge_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id)
);

CREATE TABLE knowledge_documents (
  knowledge_id VARCHAR(128) COLLATE "C" NOT NULL, document_id VARCHAR(128) COLLATE "C" NOT NULL, relation_type VARCHAR(24),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (knowledge_id,document_id),
  FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id), FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

CREATE TABLE notes (
  note_id VARCHAR(128) COLLATE "C" PRIMARY KEY, course_id VARCHAR(128) COLLATE "C" NOT NULL, title VARCHAR(255) NOT NULL,
  content TEXT, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE note_documents (
  note_id VARCHAR(128) COLLATE "C" NOT NULL, document_id VARCHAR(128) COLLATE "C" NOT NULL, relation_type VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (note_id,document_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id), FOREIGN KEY (document_id) REFERENCES documents(document_id)
);

CREATE TABLE note_highlights (
  note_id VARCHAR(128) COLLATE "C" NOT NULL, highlight_id VARCHAR(128) COLLATE "C" NOT NULL, relation_type VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (note_id,highlight_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id), FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id)
);

CREATE TABLE note_conversations (
  note_id VARCHAR(128) COLLATE "C" NOT NULL, conversation_id VARCHAR(128) COLLATE "C" NOT NULL, relation_type VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (note_id,conversation_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id), FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id)
);

CREATE TABLE questions (
  question_id VARCHAR(128) COLLATE "C" PRIMARY KEY, course_id VARCHAR(128) COLLATE "C" NOT NULL, canonical_content TEXT NOT NULL,
  question_type VARCHAR(40), difficulty VARCHAR(24), extraction_status VARCHAR(24) NOT NULL, options_json JSONB,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at TIMESTAMP(3), FOREIGN KEY (course_id) REFERENCES courses(course_id)
);

CREATE TABLE question_sources (
  source_id VARCHAR(128) COLLATE "C" PRIMARY KEY, question_id VARCHAR(128) COLLATE "C" NOT NULL, document_id VARCHAR(128) COLLATE "C",
  source_type VARCHAR(24) NOT NULL, page_number BIGINT CHECK (page_number BETWEEN 0 AND 4294967295), source_text TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (question_id) REFERENCES questions(question_id), FOREIGN KEY (document_id) REFERENCES documents(document_id),
  CHECK ((source_type = 'document') = (document_id IS NOT NULL))
);

CREATE TABLE question_answers (
  answer_id VARCHAR(128) COLLATE "C" PRIMARY KEY, question_id VARCHAR(128) COLLATE "C" NOT NULL,
  answer_content TEXT NOT NULL, explanation TEXT, verification_status VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), FOREIGN KEY (question_id) REFERENCES questions(question_id)
);

CREATE TABLE answer_sources (
  answer_id VARCHAR(128) COLLATE "C" NOT NULL, source_id VARCHAR(128) COLLATE "C" NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (answer_id,source_id),
  FOREIGN KEY (answer_id) REFERENCES question_answers(answer_id), FOREIGN KEY (source_id) REFERENCES question_sources(source_id)
);

CREATE TABLE question_knowledge (
  question_id VARCHAR(128) COLLATE "C" NOT NULL, knowledge_id VARCHAR(128) COLLATE "C" NOT NULL, relation_type VARCHAR(24),
  PRIMARY KEY (question_id,knowledge_id), FOREIGN KEY (question_id) REFERENCES questions(question_id),
  FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id)
);

CREATE TABLE question_collections (
  collection_id VARCHAR(128) COLLATE "C" PRIMARY KEY, course_id VARCHAR(128) COLLATE "C" NOT NULL,
  owner_id CHAR(36) NOT NULL, name VARCHAR(255) NOT NULL, description TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id), FOREIGN KEY (owner_id) REFERENCES users(user_id)
);

CREATE TABLE collection_memberships (
  collection_id VARCHAR(128) COLLATE "C" NOT NULL, question_id VARCHAR(128) COLLATE "C" NOT NULL, added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sort_order BIGINT CHECK (sort_order BETWEEN 0 AND 4294967295), PRIMARY KEY (collection_id,question_id), FOREIGN KEY (collection_id) REFERENCES question_collections(collection_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id)
);

CREATE TABLE practice_sessions (
  session_id VARCHAR(128) COLLATE "C" PRIMARY KEY, course_id VARCHAR(128) COLLATE "C" NOT NULL,
  user_id CHAR(36) NOT NULL, title VARCHAR(255), started_at TIMESTAMP(3) NOT NULL,
  completed_at TIMESTAMP(3), status VARCHAR(24) NOT NULL, deleted_at TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id), FOREIGN KEY (user_id) REFERENCES users(user_id)
);

CREATE TABLE question_attempts (
  attempt_id VARCHAR(128) COLLATE "C" PRIMARY KEY, session_id VARCHAR(128) COLLATE "C" NOT NULL, question_id VARCHAR(128) COLLATE "C" NOT NULL,
  answer_content TEXT, is_correct SMALLINT CHECK (is_correct IN (0, 1)), score DECIMAL(6,2), feedback TEXT, submitted_at TIMESTAMP(3) NOT NULL,
  seq BIGINT CHECK (seq BETWEEN 0 AND 4294967295) NOT NULL, UNIQUE (session_id, seq), FOREIGN KEY (session_id) REFERENCES practice_sessions(session_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id)
);

CREATE TABLE mistake_records (
  mistake_id VARCHAR(128) COLLATE "C" PRIMARY KEY, user_id CHAR(36) NOT NULL,
  question_id VARCHAR(128) COLLATE "C" NOT NULL, latest_attempt_id VARCHAR(128) COLLATE "C" NOT NULL, status VARCHAR(24) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (user_id,question_id), FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id), FOREIGN KEY (latest_attempt_id) REFERENCES question_attempts(attempt_id)
);

CREATE UNIQUE INDEX users_username_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_key ON users (lower(email));
CREATE INDEX ON conversations (course_id, updated_at);
CREATE INDEX ON messages (created_at, conversation_id);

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
