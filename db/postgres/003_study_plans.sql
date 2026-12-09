-- plan_key preserves the existing course's plan identity (normal, exam or exam-UUID).
CREATE TABLE study_plans (
  course_id VARCHAR(128) COLLATE "C" REFERENCES courses ON DELETE CASCADE,
  plan_key TEXT NOT NULL,
  outline TEXT NOT NULL,
  PRIMARY KEY (course_id, plan_key)
);

CREATE TABLE study_plan_days (
  course_id VARCHAR(128) COLLATE "C",
  plan_key TEXT,
  day_no INTEGER CHECK (day_no BETWEEN 1 AND 30),
  topic TEXT NOT NULL,
  reading TEXT NOT NULL,
  done BOOLEAN NOT NULL,
  question TEXT,
  answer TEXT,
  PRIMARY KEY (course_id, plan_key, day_no),
  FOREIGN KEY (course_id, plan_key) REFERENCES study_plans ON DELETE CASCADE,
  CHECK ((question IS NULL) = (answer IS NULL))
);

CREATE TABLE study_plan_day_documents (
  course_id VARCHAR(128) COLLATE "C",
  plan_key TEXT,
  day_no INTEGER,
  document_id VARCHAR(128) COLLATE "C" REFERENCES documents ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position > 0),
  PRIMARY KEY (course_id, plan_key, day_no, document_id),
  FOREIGN KEY (course_id, plan_key, day_no) REFERENCES study_plan_days ON DELETE CASCADE,
  UNIQUE (course_id, plan_key, day_no, position) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX study_day_document_lookup ON study_plan_day_documents(document_id);

CREATE TABLE study_plan_day_questions (
  course_id VARCHAR(128) COLLATE "C",
  plan_key TEXT,
  day_no INTEGER,
  question_id VARCHAR(128) COLLATE "C" REFERENCES questions ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position > 0),
  PRIMARY KEY (course_id, plan_key, day_no, question_id),
  FOREIGN KEY (course_id, plan_key, day_no) REFERENCES study_plan_days ON DELETE CASCADE,
  UNIQUE (course_id, plan_key, day_no, position) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX study_day_question_lookup ON study_plan_day_questions(question_id);

INSERT INTO study_plans
SELECT c.course_id, p.key, p.value FROM courses c
CROSS JOIN LATERAL jsonb_each_text(c.ui_meta->'studyPlans') p;

CREATE TEMP TABLE legacy_study_days ON COMMIT DROP AS
SELECT c.course_id, c.owner_id, s.key AS plan_key, d.n AS day_no, d.task
FROM courses c CROSS JOIN LATERAL jsonb_each(c.ui_meta->'studySchedules') s
CROSS JOIN LATERAL jsonb_array_elements(s.value) WITH ORDINALITY d(task,n);

INSERT INTO study_plan_days
SELECT course_id, plan_key, day_no, task->>'topic', task->>'reading',
       (task->>'done')::boolean, task->>'question', task->>'answer'
FROM legacy_study_days;
INSERT INTO study_plan_day_documents
SELECT course_id, plan_key, day_no, owner_id || ':' || link.id, link.n
FROM legacy_study_days CROSS JOIN LATERAL jsonb_array_elements_text(task->'documents') WITH ORDINALITY link(id,n);
INSERT INTO study_plan_day_questions
SELECT course_id, plan_key, day_no, owner_id || ':' || link.id, link.n
FROM legacy_study_days CROSS JOIN LATERAL jsonb_array_elements_text(task->'exercises') WITH ORDINALITY link(id,n);

UPDATE courses SET ui_meta = ui_meta - 'studyPlans' - 'studySchedules'
WHERE ui_meta ?| ARRAY['studyPlans','studySchedules'];
