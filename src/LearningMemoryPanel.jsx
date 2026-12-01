import React from "react";
import {useLanguage} from "./language";
import {MessageMarkdown} from "./MessageMarkdown";
import {courseLearningEvidence, learnerProfile} from "./learningMemory";

const profileLabels = {preferences:"Learning preferences", understanding:"How I understand best", requirements:"Personal instructions"};
const masteryLabels = {unassessed:"Not assessed", practiced:"Practiced", established:"Understood", review:"Needs review"};

export function LearnerProfileForm({preferences, save}) {
  const {t} = useLanguage();
  const profile = learnerProfile(preferences);
  return <form className="exercise-import memory-editor" onSubmit={event => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    save(Object.fromEntries(Object.entries(fields).map(([key,value]) => [key,value.trim()])
      .filter(([key,value]) => value !== profile[key])));
  }}>
    <p>{t("Your profile guides tutoring across courses and Quick Ask. You can edit preferences remembered from your conversations.")}</p>
    {Object.entries(profileLabels).map(([key,label]) => <label key={key}>{t(label)}
      <textarea name={key} rows={3} maxLength={2000} defaultValue={profile[key]}/>
    </label>)}
    <div><button className="btn primary" type="submit">{t("Save")}</button></div>
  </form>;
}

function MemoryTextEditor({label, value, limit = 2000, save}) {
  const {t} = useLanguage();
  return <form className="exercise-import memory-editor" onSubmit={event => {
    event.preventDefault();
    save(new FormData(event.currentTarget).get("text").trim());
  }}>
    <label>{t(label)}<textarea name="text" rows={3} maxLength={limit} defaultValue={value || ""}/></label>
    <div><button className="setting-button" type="submit">{t("Save")}</button></div>
  </form>;
}

export function CourseMemoryEvidence({state, course, edit, editSummary, openDocument, openConversation}) {
  const {t, display} = useLanguage();
  const evidence = courseLearningEvidence(state, course.id);
  const summary = state.summaries?.[course.id]?.[0];
  return <div className="course-memory-evidence">
    <section>
      <div className="section-title"><h3>{t("Course summary")}</h3>
        <button className="link" type="button" onClick={editSummary}>{t("Edit")}</button></div>
      {summary ? <MessageMarkdown text={display(summary,"text")}/> : <p>{t("Add course materials to begin building your course summary.")}</p>}
    </section>
    <section>
      <h3>{t("Studied documents")}</h3>
      {evidence.documents.length ? <ul className="memory-sources">{evidence.documents.map(doc => <li key={doc.id}>
        <button className="link" onClick={() => openDocument(doc.id)}>{doc.name}</button>
        <select aria-label={t("Study status for {name}", {name:doc.name})} value={doc.studyStatus || "opened"}
          onChange={event => edit("documents", doc.id, {studyStatus:event.target.value})}>
          <option value="opened">{t("Opened")}</option>
          <option value="studying">{t("Studying")}</option>
          <option value="studied">{t("Studied")}</option>
        </select>
      </li>)}</ul> : <p>{t("Documents appear here after you open them.")}</p>}
    </section>
    <section>
      <h3>{t("Learning conclusions")}</h3>
      <MemoryTextEditor label="Course learning notes" value={course.learningNotes} limit={6000}
        save={learningNotes => edit("courses", course.id, {learningNotes})}/>
      {!!evidence.conversations.length && <ul className="memory-sources memory-conclusions">{evidence.conversations.map(chat => <li key={chat.id}>
        <details>
          <summary>{display(chat,"title") || t("Untitled")}</summary>
          {chat.learningConclusion && <MessageMarkdown text={chat.learningConclusion}/>}
          <MemoryTextEditor label="Edit learning conclusion" value={chat.learningConclusion}
            save={learningConclusion => edit("chats", chat.id, {learningConclusion, conclusionEdited:true})}/>
          <button className="link" onClick={() => openConversation(chat.id)}>{t("Open conversation")}</button>
        </details>
      </li>)}</ul>}
    </section>
    <section>
      <h3>{t("Knowledge and mastery")}</h3>
      {evidence.mastery.length ? <ul className="memory-sources memory-conclusions">{evidence.mastery.map(row => <li key={row.id}>
        <details>
          <summary>{display(state.knowledge.find(point => point.id === row.id), "name") || row.name} · {t(masteryLabels[row.status])}{row.difficult && " · " + t("Hard")}</summary>
          {row.attempts > 0 && <p>{t("{misses} missed in {attempts} attempts", row)}</p>}
          {row.evidence.map((attempt, index) => <details key={attempt.session + ":" + index}>
            <summary>{t(attempt.question)}</summary>
            {attempt.feedback && <MessageMarkdown text={attempt.feedback}/>}
          </details>)}
          <form className="exercise-import memory-editor" onSubmit={event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            edit("mastery", row.id, {status:form.get("status"), note:form.get("text").trim()});
          }}>
            <label>{t("Mastery status")}
              <select name="status" defaultValue={row.manualStatus}>
                <option value="">{t("Based on practice")}</option>
                {Object.entries(masteryLabels).map(([key,label]) => <option key={key} value={key}>{t(label)}</option>)}
              </select>
            </label>
            <label>{t("Gaps and difficult points")}
              <textarea name="text" rows={2} maxLength={2000} defaultValue={row.note}/>
            </label>
            <div><button className="setting-button" type="submit">{t("Save")}</button></div>
          </form>
        </details>
      </li>)}</ul> : <p>{t("Your course concepts will appear here as you learn.")}</p>}
    </section>
  </div>;
}
