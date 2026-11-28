import { derived, mapById, requireValue, time } from "./values.mjs";

export function projectPractice(s, user, now, add, courses, concepts, same) {
  const questions = mapById(s.exercises || []);
  const knownSets = new Map();
  function collection(course, set, name, kind) {
    const id = derived("collection", course, set);
    if (!knownSets.has(id)) {
      add("question_collections", {
        collection_id: id,
        course_id: course,
        owner_id: user,
        name,
        description: kind,
      });
      knownSets.set(id, true);
    }
    return id;
  }
  for (const [index, q] of [...questions.values()].entries()) {
    requireValue(courses.has(q.course), "题目所在课程不存在");
    add("questions", {
      question_id: q.id,
      course_id: q.course,
      canonical_content: q.prompt,
      question_type: q.kind || "Written response",
      difficulty: q.difficulty || null,
      extraction_status: "success",
      options_json: q.options || null,
      created_at: time(q.createdAt, now),
      updated_at: time(q.updatedAt, q.createdAt ?? now),
      deleted_at: q.removedAt ? time(q.removedAt) : courses.get(q.course).trash
        ? time(courses.get(q.course).deletedAt, courses.get(q.course).updatedAt ?? now)
        : null,
    });
    const sid = derived("question-source", q.id);
    const fromDoc = q.sourceDocumentId;
    requireValue(q.sourcePage == null || (Number.isSafeInteger(q.sourcePage) && q.sourcePage > 0 && q.sourcePage <= 100000), "题目来源页码无效");
    if (fromDoc)
      same(
        q.course,
        s.documents.find((d) => d.id === fromDoc),
        "题目来源",
      );
    add("question_sources", {
      source_id: sid,
      question_id: q.id,
      document_id: fromDoc || null,
      source_type: fromDoc ? "document" : q.sourceType || "manual",
      page_number: q.sourcePage || null,
      source_text: q.source || null,
    });
    if (q.answer != null || q.explanation) {
      const aid = derived("answer", q.id);
      add("question_answers", {
        answer_id: aid,
        question_id: q.id,
        answer_content: String(q.answer ?? q.explanation),
        explanation: q.explanation || null,
        verification_status: "unverified",
      });
      add("answer_sources", { answer_id: aid, source_id: sid });
    }
    const linked =
      q.knowledgeIds ??
      [...concepts.values()].filter((k) => k.course === q.course && k.name === q.topic).map((k) => k.id);
    for (const id of linked) {
      same(q.course, concepts.get(id), "题目知识点");
      add("question_knowledge", { question_id: q.id, knowledge_id: id, relation_type: "topic" });
    }
    const set = q.setId || "examples";
    const collectionId = collection(q.course, set, q.setName || "Collective communication", "set/" + set);
    add("collection_memberships", { collection_id: collectionId, question_id: q.id, sort_order: index });
    if (s.questions?.includes(q.id)) {
      const saved = collection(q.course, "saved-questions", "My question bank", "saved");
      add("collection_memberships", { collection_id: saved, question_id: q.id, sort_order: index });
    }
  }
  const mistakes = new Map();
  for (const p of [...(s.practice || [])].sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0))) {
    const end = time(p.updatedAt, now);
    requireValue(courses.has(p.course), "练习课程不存在");
    add("practice_sessions", {
      session_id: p.id,
      course_id: p.course,
      user_id: user,
      title: p.title || null,
      started_at: time(p.startedAt, p.updatedAt ?? now),
      completed_at: end,
      status: "completed",
      deleted_at: null,
    });
    for (const [i, r] of p.results.entries()) {
      const q = questions.get(r.id);
      same(p.course, q, "练习与题目");
      const score = q.options && q.answer != null ? (r.answer === q.answer ? 100 : 0) : null;
      const id = derived("attempt", p.id, i);
      add("question_attempts", {
        attempt_id: id,
        session_id: p.id,
        question_id: q.id,
        answer_content: r.answer == null ? null : String(r.answer),
        score,
        is_correct: score == null ? null : Number(score === 100),
        feedback: null,
        submitted_at: end,
        seq: i,
      });
      if (score === 0 || (score !== null && mistakes.has(q.id))) {
        mistakes.set(q.id, {
          mistake_id: derived("mistake", q.id),
          user_id: user,
          question_id: q.id,
          latest_attempt_id: id,
          status: score === 0 ? "active" : "mastered",
          updated_at: end,
        });
      }
    }
  }
  for (const row of mistakes.values()) add("mistake_records", row);
}
