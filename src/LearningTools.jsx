import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useLayoutEffect, useRef, useState} from "react";
import {ArrowRight, Bookmark, BookOpen, ChevronRight, ClipboardList, Clock, Ellipsis, FileText, MessageCircle, Plus, RotateCcw, Upload} from "lucide-react";
import {useLanguage} from "./language";
import {PageHeading} from "./PageHeading";
import {uid} from "./data";
import {readExercisePages} from "./exerciseFiles";
import {extractExercises} from "./exerciseAI";
import {ExerciseSourceDisclosure} from "./ExerciseSource";
import {discardUpload, downloadDocumentPreview, uploadOriginal} from "./workspaceClient";
import {documentFileTypes, documentType, isImageDocument, isOfficeDocument, supportedDocument} from "./studyContext";
import {organizeExerciseText, parseExerciseText} from "./exerciseText";
import {structureImportedQuestion} from "./practiceAutomation";
import {workspaceZoom} from "./theme";
import {MessageMarkdown} from "./MessageMarkdown";

export function PeerTabs({nodes,current,onChoose}) {
  const {display,t}=useLanguage();
  const active=React.useRef(null);
  useEffect(() => {
    const tab = active.current;
    if (!tab) return;
    const strip = tab.parentElement;
    const bounds = strip.getBoundingClientRect();
    const rect = tab.getBoundingClientRect();
    const zoom = workspaceZoom();
    if (rect.right > bounds.right) strip.scrollLeft += (rect.right - bounds.right) / zoom;
    else if (rect.left < bounds.left) strip.scrollLeft += (rect.left - bounds.left) / zoom;
  }, [current?.id, nodes.length]);
  if(nodes.length < 2) return <span title={display(current,"title")}>{display(current,"title") || t("New conversation")}</span>;
  return <div className="peer-tabs" role="group" aria-label={t("Switch branch")}>{nodes.map(node =>
    <button key={node.id} ref={node.id===current.id ? active : null} title={display(node,"title")}
      aria-pressed={node.id===current.id} onClick={()=>onChoose(node)}>{display(node,"title")}</button>
  )}</div>;
}

const courseDiscussions = "course-discussions";

export function ReadingTree({docs, chats, docId, chatId, selectionVersion, openDoc, openChat}) {
  const {display, t} = useLanguage();
  const [manualExpansion, setManualExpansion] = useState(null);
  const tree = useRef(null);
  const activeRow = useRef(null);
  const byId = new Map(chats.map(chat => [chat.id, chat]));
  const visibleDocs = new Set(docs.map(doc => doc.id));
  const childrenByParent = new Map();
  const groupFor = chat => visibleDocs.has(chat.doc) ? chat.doc : courseDiscussions;

  for (const chat of chats) {
    const parent = byId.has(chat.parent) ? chat.parent : groupFor(chat);
    const siblings = childrenByParent.get(parent) || [];
    siblings.push(chat);
    childrenByParent.set(parent, siblings);
  }

  const active = byId.get(chatId);
  const ancestors = [];
  if (active) {
    const seen = new Set();
    let node = active;
    while (node && !seen.has(node.id)) {
      ancestors.unshift(node);
      seen.add(node.id);
      node = byId.get(node.parent);
    }
  }
  const automaticPath = ancestors.length
    ? [groupFor(ancestors[0]), ...ancestors.slice(0, -1).map(node => node.id)]
    : [];
  const selection = JSON.stringify([selectionVersion, docId, chatId, automaticPath]);
  const expandedPath = manualExpansion?.selection === selection ? manualExpansion.path : automaticPath;

  useLayoutEffect(() => {
    const container = tree.current;
    if (!container) return;
    function revealSelection() {
      const row = activeRow.current;
      if (!row || container.scrollHeight <= container.clientHeight) return;
      const viewport = container.getBoundingClientRect();
      const bounds = row.getBoundingClientRect();
      if (!bounds.height) return;
      const zoom = workspaceZoom();
      if (bounds.top < viewport.top) container.scrollTop += (bounds.top - viewport.top) / zoom;
      else if (bounds.bottom > viewport.bottom) {
        // Start with a complete row, even when the tree fits a fractional number of rows.
        const rows = Math.max(1, Math.floor(viewport.height / bounds.height));
        container.scrollTop += (bounds.bottom - viewport.top - rows * bounds.height) / zoom;
      }
    }
    revealSelection();
    const observer = new ResizeObserver(revealSelection);
    observer.observe(container);
    return () => observer.disconnect();
  }, [selection]);

  function entry({id, label, parents, icon: Icon, kind, selected, choose, seen}) {
    const children = (childrenByParent.get(id) || []).filter(chat => !seen.has(chat.id));
    const path = [...parents, id];
    const expanded = expandedPath[parents.length] === id;
    function toggle() {
      setManualExpansion({selection, path: expanded ? parents : path});
    }

    return <li key={id}>
      <div className={"tree-row tree-" + kind} style={{"--depth": Math.min(parents.length, 6)}}>
        {children.length > 0 ? <button type="button" className="tree-disclosure" aria-expanded={expanded}
          aria-label={t(expanded ? "Collapse {name}" : "Expand {name}", {name: label})} onClick={toggle}>
          <ChevronRight size={14} aria-hidden="true"/>
        </button> : <span className="tree-disclosure" aria-hidden="true"/>}
        <button type="button" className="tree-link" aria-current={selected ? "page" : undefined}
          ref={selected ? activeRow : undefined} title={label} onClick={choose || toggle}>
          <Icon size={15} strokeWidth={1.7} aria-hidden="true"/>
          <span>{label}</span>
        </button>
      </div>
      {expanded && children.length > 0 && <ul>{children.map(chat => entry({
        id: chat.id, label: display(chat, "title"), parents: path, kind: "conversation", icon: MessageCircle,
        selected: chat.id === chatId, seen: new Set([...seen, chat.id]),
        choose: () => openChat(chat.id),
      }))}</ul>}
    </li>;
  }

  return <section id="reading-tree" className="reading-tree" ref={tree} aria-label={t("Course materials")}>
    <ul>{docs.map(doc => entry({
      id: doc.id, label: doc.name, parents: [], kind: "document", icon: FileText, seen: new Set(),
      selected: doc.id === docId && !active, choose: () => openDoc(doc.id),
    }))}
    {childrenByParent.has(courseDiscussions) && entry({
      id: courseDiscussions, label: t("Course conversations"), parents: [], kind: "document",
      icon: MessageCircle, seen: new Set(),
    })}</ul>
  </section>;
}

export function ExerciseImport({user, ask, configure, initialFile, active, background, discard, onStatus, onSave}) {
  const {t} = useLanguage();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [source, setSource] = useState(null);
  const [questions, setQuestions] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [saving, setSaving] = useState(false);
  const job = useRef(null);
  const draft = useRef(null);
  const keepDraft = useRef(false);
  const reportStatus = useRef(onStatus);
  reportStatus.current = onStatus;
  const parsed = questions ?? parseExerciseText(body);
  const name = source?.file.name || title.trim();
  const status = saving || progress ? "running" : error ? "error" : questions?.length ? "ready" : "draft";
  const message = saving ? "Saving exercises…" : progress ? progress.label : error ? "Exercise import needs attention" :
    questions?.length ? "Questions extracted. Review them now." : "Continue editing the exercise draft";
  const params = progress?.params;
  useEffect(() => {
    if (name) reportStatus.current({name, state:status, message, params});
  }, [name, status, message, params]);

  function release(entry) {
    if (entry?.upload && user) void entry.upload.then(() => discardUpload(entry.id, user)).catch(() => {});
  }
  useEffect(() => () => {
    job.current?.abort();
    if (!keepDraft.current) release(draft.current);
  }, []);
  useEffect(() => { if (initialFile) void read(initialFile); }, []);

  async function read(file, retry = false) {
    if (!file || saving) return;
    if (!supportedDocument(file.name)) return setError("Choose a supported document file.");
    if (file.size > 64 * 1024 * 1024) return setError("Each file can be up to 64 MB.");
    job.current?.abort();
    if (!retry) release(draft.current);
    keepDraft.current = false;
    const entry = retry ? draft.current : {id:uid(), file, type:documentType(file.name)};
    draft.current = entry;
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    const report = (label, params) => {
      if (!signal.aborted) setProgress({label, params});
    };
    if (!retry) {
      setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 200));
      setSource(entry);
      setQuestions(null);
      setBody("");
    }
    setError("");
    report("Reading exercise file…");
    try {
      let readable = retry && source.preview || file;
      if (isOfficeDocument(entry.type) && readable === file) {
        if (user) {
          entry.upload ||= uploadOriginal(entry.id, file, user);
          await entry.upload.catch(error => {entry.upload = null; throw error;});
          signal.throwIfAborted();
          readable = await downloadDocumentPreview(entry, user, signal, status => report(status === "queued"
            ? "Waiting to generate the Office preview…" : "Rendering document preview…"),
            retry, true);
          if (!readable) throw new Error("The document preview could not be loaded.");
        } else if (entry.type === "PPT" || entry.type === "DOC") {
          throw new Error("Sign in to import legacy PowerPoint or Word files.");
        }
      }
      const visual = readable !== file || entry.type === "PDF" || isImageDocument(entry.type);
      setSource({...entry, preview:visual ? readable : null});
      const pages = (retry && source.pages) || await readExercisePages(readable, signal, report);
      signal.throwIfAborted();
      setSource({...entry, preview:visual ? readable : null, pages});
      if (!pages.some(Boolean)) throw new Error("No readable text was found. Try a clearer image or paste the questions.");
      if (!ask) return;
      const items = await extractExercises(pages, ask, signal, report);
      signal.throwIfAborted();
      if (!items.length) throw new Error("AI found no exercises. You can add questions manually.");
      setQuestions(items.map(item => ({...item, id:uid()})));
    } catch (error) {
      if (!signal.aborted) setError(error.message);
    } finally {
      if (job.current === controller) {
        job.current = null;
        if (!signal.aborted) setProgress(null);
      }
    }
  }

  function updateQuestion(id, change) {
    setQuestions(previous => previous.map(item => item.id === id ? {...item, ...change} : item));
  }

  async function submit(event) {
    event.preventDefault();
    if (progress || saving || !title.trim() || !parsed.length || parsed.some(question => !question.prompt.trim())) return;
    setSaving(true);
    setError("");
    const entry = draft.current;
    const setId = uid(), setName = title.trim();
    try {
      if (entry && user) {
        entry.upload ||= uploadOriginal(entry.id, entry.file, user);
        const uploaded = entry.upload;
        await uploaded.catch(error => {
          entry.upload = null;
          throw error;
        });
      }
      const items = parsed.map(structureImportedQuestion).map(question => ({
        ...question, prompt:question.prompt.trim(), explanation:question.explanation.trim(),
        id:question.id || uid(), setId, setName, source:entry?.file.name || setName,
        sourceType:entry ? "import" : "manual", title:question.prompt.trim(), topic:setName,
        kind:question.options ? "Multiple choice" : "Written response",
        options:question.options || null, answer:question.answer ?? null,
        answerOrigin:question.explanation.trim() ? entry && question.answerPage ? "source" : "user" : "missing",
        ...(question.answerPage && {provenance:{answerPage:question.answerPage}}),
        ...(entry && {sourceDocumentId:entry.id, sourcePage:question.sourcePage || 1}),
      }));
      keepDraft.current = true;
      await onSave(items, entry && {...entry, pages:source?.pages, preview:source?.preview});
    } catch (error) {
      keepDraft.current = false;
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <form className="exercise-import" onSubmit={submit}>
    <label className="import-file">
      <span><Upload size={17} aria-hidden="true"/>{t("Upload exercise material")}</span>
      <small>{t("PDF, PPT/PPTX, DOC/DOCX, images, TXT or Markdown")}</small>
      <input type="file" accept={documentFileTypes} disabled={saving} onChange={event => {
        void read(event.target.files[0]);
        event.target.value = "";
      }}/>
    </label>
    {!source && <small className="exercise-import-note">{t("The selected Chat model receives extracted text to match questions with their original answers.")}</small>}
    {source && <div className="exercise-import-file"><FileText size={16} aria-hidden="true"/><span>{source.file.name}</span></div>}
    {progress && <div className="exercise-job-progress">
      <WorkStatus>{t(progress.label, progress.params)}</WorkStatus>
    </div>}
    {error && <p role="alert">{t(error)}</p>}
    {source && !progress && <div className="exercise-source-actions">
      {ask && error ? <button type="button" className="setting-button" disabled={saving} onClick={() => read(source.file, true)}>{t("Retry AI extraction")}</button>
        : !ask && <button type="button" className="setting-button" onClick={() => configure(source.file)}>{t("Configure AI model")}</button>}
      {!questions && source.pages?.some(Boolean) && <button type="button" className="setting-button"
        onClick={() => setQuestions(source.pages.flatMap((text, index) => parseExerciseText(organizeExerciseText(text))
          .filter(item => item.prompt).map(item => ({...item, id:uid(), sourcePage:index + 1}))))}>{t("Use extracted text as a manual draft")}</button>}
      {!questions && <button type="button" className="setting-button" disabled={saving} onClick={() => setQuestions([
        {id:uid(), prompt:"", explanation:"", sourcePage:1},
      ])}>{t("Add question")}</button>}
    </div>}
    {!progress && <label>{t("Exercise set name")}<input required maxLength={200} value={title} disabled={saving} onChange={e => setTitle(e.target.value)}/></label>}
    {questions ? <section className="exercise-review">
      <h3>{t("Review and edit the extracted questions")}</h3>
      {questions.map((item, index) => <div className="exercise-review-item" key={item.id}>
        <div className="exercise-review-head"><strong>{t("Question {current}", {current:index + 1})}</strong>
          {source?.pages?.length > 1 && <label className="exercise-page-field">{t("Source page")}<input required type="number" min={1} max={source.pages.length}
            disabled={saving} value={item.sourcePage || ""} onChange={e => updateQuestion(item.id, {sourcePage:Number(e.target.value)})}/></label>}
          <button type="button" className="setting-button" disabled={saving} onClick={() => setQuestions(previous => previous.filter(row => row.id !== item.id))}>{t("Remove")}</button></div>
        <label>{t("Question text")}<textarea className="exercise-question-text" required rows={3} value={item.prompt} disabled={saving}
          onChange={e => updateQuestion(item.id, {prompt:e.target.value})}/></label>
        <label>{t("Reference answer")}<textarea rows={2} value={item.explanation} disabled={saving} onChange={e => updateQuestion(item.id, {explanation:e.target.value})}/></label>
        {active && source?.preview && <ExerciseSourceDisclosure file={source.preview} name={source.file.name} type={source.type} page={item.sourcePage}/>}
      </div>)}
      <button type="button" className="setting-button" disabled={saving} onClick={() => setQuestions(previous => [
        ...previous, {id:uid(), prompt:"", explanation:"", sourcePage:previous.at(-1)?.sourcePage || 1},
      ])}>{t("Add question")}</button>
    </section> : !progress && <label>{t("Enter or paste questions")}
      <textarea rows={6} value={body} disabled={saving || Boolean(progress)} onChange={e => setBody(e.target.value)}
        placeholder={t("Separate questions with a blank line. Add an optional Answer: on the next line.")}/>
    </label>}
    {active && !progress && !questions && source?.preview && <ExerciseSourceDisclosure file={source.preview} name={source.file.name} type={source.type} page={1}/>}
    <div className="exercise-import-actions">
      <button type="button" className="setting-button" disabled={saving} onClick={discard}>{t("Discard draft")}</button>
      {progress ? <button type="button" className="btn primary" autoFocus onClick={background}>{t("Continue in background")}</button>
        : <button className="btn primary" disabled={saving || !title.trim() || !parsed.length || parsed.some(item => !item.prompt.trim())}>{t("Add to course")}</button>}
    </div>
  </form>;
}

function ExerciseActions({label, actions}) {
  const item = useRef(null);
  return <details className="practice-actions" ref={item} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) item.current.open = false;
  }} onKeyDown={event => {
    if (event.key !== "Escape" || !item.current.open) return;
    event.stopPropagation();
    item.current.open = false;
    item.current.querySelector("summary").focus();
  }}>
    <summary className="icon-btn" aria-label={label} title={label}><Ellipsis size={18} aria-hidden="true"/></summary>
    <div className="practice-action-list">{actions.map(({text, run, danger}) =>
      <button key={text} className={danger ? "is-danger" : undefined} type="button" onClick={() => {
        item.current.open = false;
        item.current.querySelector("summary").focus();
        run();
      }}>{text}</button>)}</div>
  </details>;
}

const practiceSections = ["Practice", "Mistakes", "My question bank", "History"];

export function PracticeLibrary({questions, history, historyQuestions, start, add, tab, setTab, saved, toggleSaved, edit, rename, remove, review, memory, ready, failed}) {
  const {t} = useLanguage();
  const sets = new Map();
  for (const question of questions) {
    const key = question.setId || "examples";
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(question);
  }
  const selected = practiceSections.includes(tab) ? tab : "Practice";
  const latest = new Map();
  for (const session of history) for (const result of [...session.results].reverse()) {
    if (result.score != null && !latest.has(result.id)) latest.set(result.id, result.score);
  }
  const wrong = questions.filter(question => latest.has(question.id) && latest.get(question.id) < 100);
  const bank = questions.filter(question => saved.includes(question.id));
  const historyById = new Map(historyQuestions.map(question => [question.id, question]));
  const empty = (Icon, title, description) => <div className="empty">
    <Icon size={25} aria-hidden="true"/>
    <h2>{t(title)}</h2>
    {description && <p>{t(description)}</p>}
  </div>;
  function questionRow(question) {
    const bookmarked = saved.includes(question.id);
    return <div className="practice-question-row" key={question.id}>
      <button className="practice-question-link" type="button" onClick={() => start([question])}>
        <span>{t(question.prompt)}</span><ChevronRight size={16} aria-hidden="true"/>
      </button>
      <button type="button" className="icon-btn practice-bookmark" aria-label={t("Save question")} title={t(bookmarked ? "Saved" : "Save question")}
        aria-pressed={bookmarked} onClick={() => toggleSaved(question.id)}>
        <Bookmark size={17} aria-hidden="true" fill={bookmarked ? "currentColor" : "none"}/>
      </button>
      <ExerciseActions label={t("Question options")} actions={[
        {text:t("Edit"), run:() => edit(question)}, {text:t("Delete"), run:() => remove([question]), danger:true},
      ]}/>
    </div>;
  }
  return <div className="page practice-library">
    <PageHeading title={t("Class exercises")}>
      <button type="button" className="btn primary" onClick={add}><Plus size={18} aria-hidden="true"/>{t("Add exercises")}</button>
    </PageHeading>
    <nav className="tabs" aria-label={t("Practice sections")}>
      {practiceSections.map(key => <button key={key} type="button" className={selected === key ? "active" : undefined}
        aria-pressed={selected === key} onClick={() => setTab(key)}>{t(key)}</button>)}
    </nav>
    {selected === "Practice" && ready + failed > 0 && <button type="button" className="practice-review-entry" onClick={review}>
      <span className="practice-item-icon"><FileText size={17} aria-hidden="true"/></span>
      <span>{t(ready ? "Review uploaded exercises" : "Check failed exercise imports")}</span>
      <span className="practice-count">{ready || failed}</span><ChevronRight size={17} aria-hidden="true"/>
    </button>}
    {selected === "Practice" && (sets.size ? <div className="practice-list">
      {[...sets].map(([id, items]) => {
        const title = items[0].setName || t("Collective communication");
        const source = id === "examples" ? t("Sample exercises") : items[0].source;
        return <section className="practice-set" key={id}>
          <div className="practice-set-head">
            <div className="row-main">
              <ClipboardList size={20} aria-hidden="true"/>
              <div><strong>{title}</strong>
                <span>{t("{count} exercise questions", {count:items.length})}{source && source !== title && " · " + source}</span>
              </div>
            </div>
            <button className="btn practice-start" type="button" onClick={() => start(items)}>{t("Start practice")}<ArrowRight size={15} aria-hidden="true"/></button>
            <ExerciseActions label={t("Exercise set options")} actions={[
              {text:t("Rename set"), run:() => rename(items)}, {text:t("Delete set"), run:() => remove(items, true), danger:true},
            ]}/>
          </div>
          <details className="practice-disclosure">
            <summary><ChevronRight size={15} aria-hidden="true"/>{t("View questions")}</summary>
            <div className="practice-set-questions">{items.map(questionRow)}</div>
          </details>
        </section>;
      })}
    </div> : empty(BookOpen, "No exercises in this course yet", "Add questions or upload a document to get started."))}
    {selected === "Mistakes" && <>
      <div className="practice-section-tools"><button type="button" className="link" onClick={memory}>{t("Course learning memory")}<ChevronRight size={15} aria-hidden="true"/></button></div>
      {wrong.length ? <div className="practice-list">{wrong.map(questionRow)}</div> : empty(RotateCcw, "No incorrect answers yet.")}
    </>}
    {selected === "My question bank" && (bank.length ? <div className="practice-list">{bank.map(questionRow)}</div> :
      empty(Bookmark, "No saved questions yet.", "Save questions to find them here later."))}
    {selected === "History" && (history.length ? <div className="practice-list">
      {history.map(session => <details className="practice-history" key={session.id}>
        <summary>
          <span className="practice-item-icon"><Clock size={18} aria-hidden="true"/></span>
          <span className="practice-set-title"><strong>{session.date}</strong><small>{t("{count} exercise questions", {count:session.results.length})}</small></span>
          <span className="practice-count">{session.score == null ? t("Unscored") : session.score + "%"}</span>
          <ChevronRight className="practice-history-chevron" size={17} aria-hidden="true"/>
        </summary>
        <ol className="practice-results">{session.results.map((result, index) => {
          const question = historyById.get(result.id);
          return <li key={index}><MessageMarkdown text={t(question?.prompt || result.id)}/>
            <p>{t("Your answer")} · {t(question?.options?.[result.answer] ?? result.answer)}</p>
            {result.score != null && <p>{result.score}%</p>}
            {result.feedback && <MessageMarkdown text={result.feedback}/>}
            {question?.explanation && <details><summary>{t("Reference answer")}</summary>
              <MessageMarkdown text={t(question.explanation)}/></details>}</li>;
        })}</ol>
      </details>)}
    </div> : empty(Clock, "No practice history yet.", "Complete a session to see your history."))}
  </div>;
}
