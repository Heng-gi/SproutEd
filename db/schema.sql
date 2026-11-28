-- MySQL 8.0.16+ / InnoDB. All application timestamps are UTC.
CREATE TABLE IF NOT EXISTS users (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  username VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci NOT NULL UNIQUE,
  email VARCHAR(254) NULL UNIQUE,
  session_version INT UNSIGNED NOT NULL DEFAULT 0,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  workspace_version BIGINT UNSIGNED NOT NULL DEFAULT 0,
  last_mutation_id CHAR(36) CHARACTER SET ascii,
  preferences JSON
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workspace_ai_settings (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  revision INT UNSIGNED NOT NULL,
  configuration JSON NOT NULL,
  credentials JSON NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS courses (
  course_id VARCHAR(128) BINARY PRIMARY KEY,
  owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(200) NOT NULL, description TEXT, icon VARCHAR(50),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at DATETIME(3), deleted_at DATETIME(3), ui_meta JSON,
  FOREIGN KEY (owner_id) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS folders (
  folder_id VARCHAR(128) BINARY PRIMARY KEY, course_id VARCHAR(128) BINARY NOT NULL,
  name VARCHAR(200) NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at DATETIME(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS folder_hierarchy (
  folder_id VARCHAR(128) BINARY PRIMARY KEY, parent_folder_id VARCHAR(128) BINARY NOT NULL,
  FOREIGN KEY (folder_id) REFERENCES folders(folder_id), FOREIGN KEY (parent_folder_id) REFERENCES folders(folder_id),
  CHECK (folder_id <> parent_folder_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS documents (
  document_id VARCHAR(128) BINARY PRIMARY KEY, folder_id VARCHAR(128) BINARY NOT NULL,
  uploader_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(255) NOT NULL, file_uri VARCHAR(512) NOT NULL, file_type VARCHAR(16) NOT NULL,
  file_size BIGINT UNSIGNED, status VARCHAR(24) NOT NULL, uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at DATETIME(3), deleted_at DATETIME(3), ui_meta JSON,
  FOREIGN KEY (folder_id) REFERENCES folders(folder_id), FOREIGN KEY (uploader_id) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS document_chunks (
  chunk_id VARCHAR(128) BINARY PRIMARY KEY, document_id VARCHAR(128) BINARY NOT NULL,
  chunk_index INT UNSIGNED NOT NULL, page_number INT UNSIGNED, slide_number INT UNSIGNED,
  content MEDIUMTEXT NOT NULL, position_data JSON, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (document_id, chunk_index), UNIQUE (document_id, chunk_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rag_chunk_embeddings (
  chunk_id VARCHAR(128) BINARY PRIMARY KEY,
  model_fingerprint BINARY(32) NOT NULL,
  content_sha256 BINARY(32) NOT NULL,
  dimensions SMALLINT UNSIGNED NOT NULL,
  embedding BLOB NOT NULL,
  indexed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_rag_embedding_chunk FOREIGN KEY (chunk_id)
    REFERENCES document_chunks(chunk_id) ON DELETE CASCADE,
  CONSTRAINT chk_rag_embedding_size CHECK (
    dimensions BETWEEN 1 AND 8192 AND OCTET_LENGTH(embedding) = dimensions * 4
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS conversations (
  conversation_id VARCHAR(128) BINARY PRIMARY KEY, course_id VARCHAR(128) BINARY NOT NULL,
  title VARCHAR(255), created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at DATETIME(3), deleted_at DATETIME(3), ui_meta JSON,
  FOREIGN KEY (course_id) REFERENCES courses(course_id), FOREIGN KEY (created_by) REFERENCES users(user_id),
  INDEX (course_id, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS conversation_hierarchy (
  conversation_id VARCHAR(128) BINARY PRIMARY KEY, parent_id VARCHAR(128) BINARY NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (parent_id) REFERENCES conversations(conversation_id),
  CHECK (conversation_id <> parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_recent_state (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  last_document_id VARCHAR(128) BINARY, last_conversation_id VARCHAR(128) BINARY,
  document_opened_at DATETIME(3), conversation_opened_at DATETIME(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(user_id), FOREIGN KEY (last_document_id) REFERENCES documents(document_id),
  FOREIGN KEY (last_conversation_id) REFERENCES conversations(conversation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS document_read_progress (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, document_id VARCHAR(128) BINARY NOT NULL,
  last_page_number INT UNSIGNED, last_chunk_id VARCHAR(128) BINARY, position_data JSON,
  last_read_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, document_id), FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (document_id) REFERENCES documents(document_id),
  FOREIGN KEY (document_id, last_chunk_id) REFERENCES document_chunks(document_id, chunk_id),
  CHECK (last_page_number IS NULL OR last_page_number > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS messages (
  message_id VARCHAR(128) BINARY PRIMARY KEY, conversation_id VARCHAR(128) BINARY NOT NULL,
  parent_message_id VARCHAR(128) BINARY, role ENUM('user','assistant','system') NOT NULL,
  content MEDIUMTEXT, status VARCHAR(24) NOT NULL, model_id VARCHAR(180), seq INT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (parent_message_id) REFERENCES messages(message_id),
  UNIQUE (conversation_id, seq), INDEX (created_at, conversation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS message_parts (
  part_id VARCHAR(128) BINARY PRIMARY KEY, message_id VARCHAR(128) BINARY NOT NULL, part_index INT UNSIGNED NOT NULL,
  part_type VARCHAR(24) NOT NULL, content MEDIUMTEXT NOT NULL, metadata JSON,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), UNIQUE (message_id, part_index),
  FOREIGN KEY (message_id) REFERENCES messages(message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS highlights (
  highlight_id VARCHAR(128) BINARY PRIMARY KEY, document_id VARCHAR(128) BINARY, message_id VARCHAR(128) BINARY,
  page_number INT UNSIGNED, text_snapshot MEDIUMTEXT NOT NULL, position_data JSON NOT NULL, color VARCHAR(32),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at DATETIME(3),
  FOREIGN KEY (document_id) REFERENCES documents(document_id), FOREIGN KEY (message_id) REFERENCES messages(message_id),
  CHECK ((document_id IS NULL) <> (message_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS message_references (
  reference_id VARCHAR(128) BINARY PRIMARY KEY, message_id VARCHAR(128) BINARY NOT NULL, highlight_id VARCHAR(128) BINARY,
  source_document_id VARCHAR(128) BINARY, source_message_id VARCHAR(128) BINARY, text_snapshot MEDIUMTEXT NOT NULL,
  position_data JSON, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (message_id) REFERENCES messages(message_id), FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id),
  FOREIGN KEY (source_document_id) REFERENCES documents(document_id), FOREIGN KEY (source_message_id) REFERENCES messages(message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS conversation_documents (
  conversation_id VARCHAR(128) BINARY NOT NULL, document_id VARCHAR(128) BINARY NOT NULL,
  relation_type ENUM('primary','reference','context') NOT NULL,
  primary_flag TINYINT GENERATED ALWAYS AS (IF(relation_type='primary',1,NULL)) STORED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (conversation_id, document_id),
  UNIQUE (conversation_id, primary_flag),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (document_id) REFERENCES documents(document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS conversation_highlights (
  conversation_id VARCHAR(128) BINARY NOT NULL, highlight_id VARCHAR(128) BINARY NOT NULL,
  relation_type ENUM('origin','context') NOT NULL,
  origin_flag TINYINT GENERATED ALWAYS AS (IF(relation_type='origin',1,NULL)) STORED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (conversation_id, highlight_id),
  UNIQUE (conversation_id, origin_flag),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS knowledge_points (
  knowledge_id VARCHAR(128) BINARY PRIMARY KEY, course_id VARCHAR(128) BINARY NOT NULL, canonical_name VARCHAR(160) NOT NULL,
  description TEXT, origin VARCHAR(20) NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at DATETIME(3), personal_note TEXT,
  active_name VARCHAR(160) GENERATED ALWAYS AS (IF(deleted_at IS NULL,canonical_name,NULL)) STORED,
  UNIQUE (course_id, active_name), FOREIGN KEY (course_id) REFERENCES courses(course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS knowledge_relations (
  source_knowledge_id VARCHAR(128) BINARY NOT NULL, target_knowledge_id VARCHAR(128) BINARY NOT NULL,
  relation_type VARCHAR(24) NOT NULL, confidence DECIMAL(5,4), origin VARCHAR(20),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (source_knowledge_id,target_knowledge_id,relation_type),
  FOREIGN KEY (source_knowledge_id) REFERENCES knowledge_points(knowledge_id), FOREIGN KEY (target_knowledge_id) REFERENCES knowledge_points(knowledge_id),
  CHECK (source_knowledge_id <> target_knowledge_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS conversation_knowledge (
  conversation_id VARCHAR(128) BINARY NOT NULL, knowledge_id VARCHAR(128) BINARY NOT NULL, relation_type VARCHAR(24),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (conversation_id,knowledge_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id), FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS knowledge_documents (
  knowledge_id VARCHAR(128) BINARY NOT NULL, document_id VARCHAR(128) BINARY NOT NULL, relation_type VARCHAR(24),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (knowledge_id,document_id),
  FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id), FOREIGN KEY (document_id) REFERENCES documents(document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notes (
  note_id VARCHAR(128) BINARY PRIMARY KEY, course_id VARCHAR(128) BINARY NOT NULL, title VARCHAR(255) NOT NULL,
  content MEDIUMTEXT, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), deleted_at DATETIME(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS note_documents (
  note_id VARCHAR(128) BINARY NOT NULL, document_id VARCHAR(128) BINARY NOT NULL, relation_type VARCHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (note_id,document_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id), FOREIGN KEY (document_id) REFERENCES documents(document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS note_highlights (
  note_id VARCHAR(128) BINARY NOT NULL, highlight_id VARCHAR(128) BINARY NOT NULL, relation_type VARCHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (note_id,highlight_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id), FOREIGN KEY (highlight_id) REFERENCES highlights(highlight_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS note_conversations (
  note_id VARCHAR(128) BINARY NOT NULL, conversation_id VARCHAR(128) BINARY NOT NULL, relation_type VARCHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (note_id,conversation_id),
  FOREIGN KEY (note_id) REFERENCES notes(note_id), FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS questions (
  question_id VARCHAR(128) BINARY PRIMARY KEY, course_id VARCHAR(128) BINARY NOT NULL, canonical_content MEDIUMTEXT NOT NULL,
  question_type VARCHAR(40), difficulty VARCHAR(24), extraction_status VARCHAR(24) NOT NULL, options_json JSON,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at DATETIME(3), FOREIGN KEY (course_id) REFERENCES courses(course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_sources (
  source_id VARCHAR(128) BINARY PRIMARY KEY, question_id VARCHAR(128) BINARY NOT NULL, document_id VARCHAR(128) BINARY,
  source_type VARCHAR(24) NOT NULL, page_number INT UNSIGNED, source_text TEXT,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (question_id) REFERENCES questions(question_id), FOREIGN KEY (document_id) REFERENCES documents(document_id),
  CHECK ((source_type = 'document') = (document_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_answers (
  answer_id VARCHAR(128) BINARY PRIMARY KEY, question_id VARCHAR(128) BINARY NOT NULL,
  answer_content MEDIUMTEXT NOT NULL, explanation TEXT, verification_status VARCHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), FOREIGN KEY (question_id) REFERENCES questions(question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS answer_sources (
  answer_id VARCHAR(128) BINARY NOT NULL, source_id VARCHAR(128) BINARY NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (answer_id,source_id),
  FOREIGN KEY (answer_id) REFERENCES question_answers(answer_id), FOREIGN KEY (source_id) REFERENCES question_sources(source_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_knowledge (
  question_id VARCHAR(128) BINARY NOT NULL, knowledge_id VARCHAR(128) BINARY NOT NULL, relation_type VARCHAR(24),
  PRIMARY KEY (question_id,knowledge_id), FOREIGN KEY (question_id) REFERENCES questions(question_id),
  FOREIGN KEY (knowledge_id) REFERENCES knowledge_points(knowledge_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_collections (
  collection_id VARCHAR(128) BINARY PRIMARY KEY, course_id VARCHAR(128) BINARY NOT NULL,
  owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, name VARCHAR(255) NOT NULL, description TEXT,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id), FOREIGN KEY (owner_id) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS collection_memberships (
  collection_id VARCHAR(128) BINARY NOT NULL, question_id VARCHAR(128) BINARY NOT NULL, added_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sort_order INT UNSIGNED, PRIMARY KEY (collection_id,question_id), FOREIGN KEY (collection_id) REFERENCES question_collections(collection_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS practice_sessions (
  session_id VARCHAR(128) BINARY PRIMARY KEY, course_id VARCHAR(128) BINARY NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, title VARCHAR(255), started_at DATETIME(3) NOT NULL,
  completed_at DATETIME(3), status VARCHAR(24) NOT NULL, deleted_at DATETIME(3),
  FOREIGN KEY (course_id) REFERENCES courses(course_id), FOREIGN KEY (user_id) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_attempts (
  attempt_id VARCHAR(128) BINARY PRIMARY KEY, session_id VARCHAR(128) BINARY NOT NULL, question_id VARCHAR(128) BINARY NOT NULL,
  answer_content MEDIUMTEXT, is_correct BOOLEAN, score DECIMAL(6,2), feedback TEXT, submitted_at DATETIME(3) NOT NULL,
  seq INT UNSIGNED NOT NULL, UNIQUE (session_id, seq), FOREIGN KEY (session_id) REFERENCES practice_sessions(session_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mistake_records (
  mistake_id VARCHAR(128) BINARY PRIMARY KEY, user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  question_id VARCHAR(128) BINARY NOT NULL, latest_attempt_id VARCHAR(128) BINARY NOT NULL, status VARCHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (user_id,question_id), FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (question_id) REFERENCES questions(question_id), FOREIGN KEY (latest_attempt_id) REFERENCES question_attempts(attempt_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
