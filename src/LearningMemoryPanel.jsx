import React from "react";
import { ArrowUpRight, BookOpen, ChevronRight, FileText, GraduationCap, MessageCircle, Pencil, Sparkles } from "lucide-react";
import { useLanguage } from "./language";
import { MessageMarkdown } from "./MessageMarkdown";
import { courseLearningEvidence, learnerProfile } from "./learningMemory";

const profileLabels = {
  preferences: "Learning preferences",
  understanding: "How I understand best",
  requirements: "Personal instructions",
};
const masteryLabels = {
  unassessed: "Not assessed",
  practiced: "Practiced",
  established: "Understood",
  review: "Needs review",
};

export function LearnerProfileForm({ preferences, save }) {
  const { t } = useLanguage();
  const profile = learnerProfile(preferences);
  return (
    <form
      className="exercise-import memory-editor"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        save(
          Object.fromEntries(
            Object.entries(fields)
              .map(([key, value]) => [key, value.trim()])
              .filter(([key, value]) => value !== profile[key]),
          ),
        );
      }}
    >
      {Object.entries(profileLabels).map(([key, label]) => (
        <label key={key}>
          {t(label)}
          <textarea name={key} rows={3} maxLength={2000} defaultValue={profile[key]} />
        </label>
      ))}
      <div className="memory-form-actions">
        <button className="btn primary" type="submit">
          {t("Save")}
        </button>
      </div>
    </form>
  );
}

function MemoryTextEditor({ label, value, limit = 2000, save }) {
  const { t } = useLanguage();
  return (
    <form
      className="memory-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        save(new FormData(event.currentTarget).get("text").trim());
      }}
    >
      <label>
        <span>{t(label)}</span>
        <textarea name="text" rows={3} maxLength={limit} defaultValue={value || ""} />
      </label>
      <div className="memory-form-actions">
        <button className="btn memory-save-btn" type="submit">
          {t("Save")}
        </button>
      </div>
    </form>
  );
}

export function CourseMemoryEvidence({ state, course, edit, editSummary, openDocument, openConversation }) {
  const { t, display } = useLanguage();
  const evidence = courseLearningEvidence(state, course.id);
  const summary = state.summaries?.[course.id]?.[0];

  return (
    <div className="course-memory-evidence">
      <section className="memory-card">
        <div className="memory-card-head">
          <div className="memory-card-title">
            <Sparkles size={16} aria-hidden="true" />
            <h3>{t("Course summary")}</h3>
          </div>
          <button className="memory-pill-action" type="button" onClick={editSummary}>
            <Pencil size={13} aria-hidden="true" />
            {t("Edit")}
          </button>
        </div>
        {summary ? (
          <div className="memory-summary-body">
            <MessageMarkdown text={display(summary, "text")} />
          </div>
        ) : (
          <p className="memory-empty-copy">{t("Add course materials to begin building your course summary.")}</p>
        )}
      </section>

      <section className="memory-card">
        <div className="memory-card-head">
          <div className="memory-card-title">
            <FileText size={16} aria-hidden="true" />
            <h3>{t("Studied documents")}</h3>
          </div>
          {evidence.documents.length > 0 && <span className="memory-count-badge">{evidence.documents.length}</span>}
        </div>
        {evidence.documents.length ? (
          <ul className="memory-sources">
            {evidence.documents.map((doc) => (
              <li key={doc.id} className="memory-doc-row">
                <button type="button" className="memory-doc-link" onClick={() => openDocument(doc.id)}>
                  <FileText size={15} aria-hidden="true" />
                  <span>{doc.name}</span>
                </button>
                <select
                  className="memory-status-select"
                  data-status={doc.studyStatus || "opened"}
                  aria-label={t("Study status for {name}", { name: doc.name })}
                  value={doc.studyStatus || "opened"}
                  onChange={(event) => edit("documents", doc.id, { studyStatus: event.target.value })}
                >
                  <option value="opened">{t("Opened")}</option>
                  <option value="studying">{t("Studying")}</option>
                  <option value="studied">{t("Studied")}</option>
                </select>
              </li>
            ))}
          </ul>
        ) : (
          <p className="memory-empty-copy">{t("Documents appear here after you open them.")}</p>
        )}
      </section>

      <section className="memory-card">
        <div className="memory-card-head">
          <div className="memory-card-title">
            <MessageCircle size={16} aria-hidden="true" />
            <h3>{t("Learning conclusions")}</h3>
          </div>
        </div>
        <MemoryTextEditor
          label="Course learning notes"
          value={course.learningNotes}
          limit={6000}
          save={(learningNotes) => edit("courses", course.id, { learningNotes })}
        />
        {!!evidence.conversations.length && (
          <ul className="memory-accordion-list">
            {evidence.conversations.map((chat) => (
              <li key={chat.id}>
                <details className="memory-accordion">
                  <summary>
                    <ChevronRight size={15} className="memory-chevron" aria-hidden="true" />
                    <span className="memory-accordion-title">{display(chat, "title") || t("Untitled")}</span>
                  </summary>
                  <div className="memory-accordion-body">
                    {chat.learningConclusion && (
                      <div className="memory-conclusion-preview">
                        <MessageMarkdown text={chat.learningConclusion} />
                      </div>
                    )}
                    <MemoryTextEditor
                      label="Edit learning conclusion"
                      value={chat.learningConclusion}
                      save={(learningConclusion) =>
                        edit("chats", chat.id, { learningConclusion, conclusionEdited: true })
                      }
                    />
                    <button
                      type="button"
                      className="memory-pill-action"
                      onClick={() => openConversation(chat.id)}
                    >
                      {t("Open conversation")}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="memory-card">
        <div className="memory-card-head">
          <div className="memory-card-title">
            <GraduationCap size={16} aria-hidden="true" />
            <h3>{t("Knowledge and mastery")}</h3>
          </div>
          {evidence.mastery.length > 0 && <span className="memory-count-badge">{evidence.mastery.length}</span>}
        </div>
        {evidence.mastery.length ? (
          <ul className="memory-accordion-list">
            {evidence.mastery.map((row) => {
              const title = display(
                state.knowledge.find((point) => point.id === row.id),
                "name",
              ) || row.name;
              return (
                <li key={row.id}>
                  <details className="memory-accordion mastery-item">
                    <summary>
                      <ChevronRight size={15} className="memory-chevron" aria-hidden="true" />
                      <span className="memory-accordion-title">{title}</span>
                      <span className="mastery-badges">
                        <span className="mastery-pill" data-status={row.status}>
                          {t(masteryLabels[row.status])}
                        </span>
                        {row.difficult && (
                          <span className="mastery-pill" data-status="hard">
                            {t("Hard")}
                          </span>
                        )}
                      </span>
                    </summary>
                    <div className="memory-accordion-body">
                      {row.attempts > 0 && (
                        <div className="mastery-stats">
                          <BookOpen size={14} aria-hidden="true" />
                          <span>{t("{misses} missed in {attempts} attempts", row)}</span>
                        </div>
                      )}
                      {row.evidence.length > 0 && (
                        <div className="mastery-evidence-list">
                          {row.evidence.map((attempt, index) => (
                            <details className="mastery-evidence-card" key={attempt.session + ":" + index}>
                              <summary>
                                <ChevronRight size={13} className="memory-chevron" aria-hidden="true" />
                                <span>{t(attempt.question)}</span>
                              </summary>
                              {attempt.feedback && (
                                <div className="mastery-evidence-body">
                                  <MessageMarkdown text={attempt.feedback} />
                                </div>
                              )}
                            </details>
                          ))}
                        </div>
                      )}
                      <form
                        className="memory-inline-form mastery-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const form = new FormData(event.currentTarget);
                          edit("mastery", row.id, {
                            status: form.get("status"),
                            note: form.get("text").trim(),
                          });
                        }}
                      >
                        <div className="mastery-form-row">
                          <label>
                            <span>{t("Mastery status")}</span>
                            <select name="status" defaultValue={row.manualStatus}>
                              <option value="">{t("Based on practice")}</option>
                              {Object.entries(masteryLabels).map(([key, label]) => (
                                <option key={key} value={key}>
                                  {t(label)}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <label>
                          <span>{t("Gaps and difficult points")}</span>
                          <textarea name="text" rows={2} maxLength={2000} defaultValue={row.note} />
                        </label>
                        <div className="memory-form-actions">
                          <button className="btn memory-save-btn" type="submit">
                            {t("Save")}
                          </button>
                        </div>
                      </form>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="memory-empty-copy">{t("Your course concepts will appear here as you learn.")}</p>
        )}
      </section>
    </div>
  );
}
