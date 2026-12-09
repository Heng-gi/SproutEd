import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useRef, useState} from "react";
import {ArrowDownRight, ArrowLeft, ChevronRight, FileText, Sparkles, Upload} from "lucide-react";
import {useLanguage} from "./language";
import {uniqueExerciseDrafts} from "./practiceAutomation";

const answerLabel = {
  source:"Extracted source answer · check against original",
  generated:"AI answer · verify before saving",
  missing:"No source answer found",
  user:"Answer entered or edited by you",
};

export function PracticeStudio({documents, questions, ask, configure, onSave, onRetry, onDiscard, preview,
  initialMode = "choose", initialDocumentId, initialPrompt = "", onImport}) {
  const {t} = useLanguage();
  const initialDocument = documents.find(doc => doc.id === initialDocumentId && doc.exerciseScan.state === "ready");
  const [documentId, setDocumentId] = useState(initialDocument?.id || "");
  const [mode, setMode] = useState(initialMode);
  const [results, setResults] = useState([]);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [metadata, setMetadata] = useState({});
  const [rows, setRows] = useState(() => (initialDocument?.exerciseScan.items || []).map((row, index) => ({...row, key:index})));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [setName, setSetName] = useState(initialDocument?.name.slice(0, 200) || "");
  const [previewKey, setPreviewKey] = useState(null);
  const job = useRef(null);
  useEffect(() => () => job.current?.abort(), []);
  const selected = documents.find(doc => doc.id === documentId);
  function draftRows(items) {
    setRows(items.map((row, index) => ({...row, key:index})));
  }
  function changeMode(next) {
    setMode(next);
    setError("");
    setDocumentId("");
    setSetName("");
    setRows([]);
    setPreviewKey(null);
  }
  async function run(action) {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError("");
    try {
      await action(controller.signal);
    } catch (issue) {
      if (!controller.signal.aborted) setError(t(issue.message, issue.values));
    } finally {
      if (job.current === controller && !controller.signal.aborted) setBusy(false);
    }
  }
  function changeRow(key, patch) {
    setRows(old => old.map(row => row.key === key ? {...row, ...patch} : row));
  }
  function generate(event) {
    event.preventDefault();
    if (!ask || busy || !prompt.trim()) return;
    return run(async signal => {
      const {items, sources, title, topic, referenceIds, searched} = await ask(prompt.trim(), results, signal);
      signal.throwIfAborted();
      setResults(sources);
      draftRows(items);
      setMetadata({topic, referenceIds});
      setSetName(title || t("Personalized exercises"));
      if (!items.length && !sources.length && searched) {
        setError(t("No results from recognized education domains. Try adding an institution or a more specific topic."));
      } else if (!items.length && !searched) {
        setError(t("No new questions. Change the topic or reference questions and try again."));
      }
    });
  }
  function save(event) {
    event.preventDefault();
    if (rows.some(row => row.options && (row.options.some(value => !value.trim()) ||
      new Set(row.options.map(value => value.trim())).size !== row.options.length))) {
      return setError(t("Multiple choice options must be distinct and nonempty."));
    }
    const items = uniqueExerciseDrafts(rows, questions);
    if (!items.length) return setError(t("These questions already exist in this course."));
    onSave(items, {setName:setName.trim(), doc:selected, mode, ...metadata});
    setRows([]);
    setDocumentId("");
  }
  if (mode === "choose") return <div className="studio-choices">
    {[
      [Upload, "Upload or enter exercises", "Import practice material or type your own questions.", onImport],
      [Sparkles, "Personalized exercises", "Tell AI what to generate or ask it to find official sources.", () => changeMode("generate")],
    ].map(([Icon, label, description, action]) => <button key={label} type="button" className="studio-choice" onClick={action}>
      <span className="practice-item-icon"><Icon size={20} aria-hidden="true"/></span>
      <span><strong>{t(label)}</strong><small>{t(description)}</small></span><ChevronRight size={17} aria-hidden="true"/>
    </button>)}
  </div>;
  return <div className="exercise-import practice-studio">
    {mode !== "upload" && <div className="studio-subheading">
      <button type="button" className="icon-btn" title={t("Back to add exercises")} aria-label={t("Back to add exercises")}
        disabled={busy} onClick={() => changeMode("choose")}><ArrowLeft size={17} aria-hidden="true"/></button>
      <h3>{t("Personalized exercises")}</h3>
    </div>}
    {mode === "upload" && <section className="studio-upload-list">
      {!documents.length && <p>{t("No uploaded documents are waiting for exercise review.")}</p>}
      {documents.map(doc => <div className="studio-upload-row" key={doc.id} data-current={documentId === doc.id || undefined}>
        <span className="practice-item-icon"><FileText size={17} aria-hidden="true"/></span>
        <div className="practice-set-title"><strong>{doc.name}</strong><small>{t({
          ready:"Ready to review", queued:"Waiting for text or Chat model", empty:"No exercises found", failed:"Extraction failed",
        }[doc.exerciseScan.state] || "Waiting for text or Chat model")}</small></div>
        <div className="exercise-row-actions">
        {doc.exerciseScan.state === "ready" && <button className="setting-button" type="button" disabled={documentId === doc.id} onClick={() => {
          setError("");
          setDocumentId(doc.id);
          setSetName(doc.name.slice(0, 200));
          setPreviewKey(null);
          draftRows(doc.exerciseScan.items);
        }}>{t("Review")}</button>}
        {doc.exerciseScan.state === "failed" && <button className="setting-button" type="button" onClick={() => onRetry(doc.id)}>{t("Retry")}</button>}
        {doc.exerciseScan.state !== "queued" && <button className="setting-button" type="button" onClick={() => {
          onDiscard(doc.id);
          if (documentId === doc.id) {setDocumentId(""); setRows([]);}
        }}>{t("Dismiss")}</button>}
        </div>
      </div>)}
    </section>}
    {mode === "generate" && <>
      <form className="studio-prompt" onSubmit={generate}>
        <label>{t("What would you like to practice?")}
          <textarea rows={4} maxLength={2400} required value={prompt} disabled={busy}
            placeholder={t("For example: Write three questions on SQL joins, or find official database exercises.")}
            onChange={event => setPrompt(event.target.value)}/>
        </label>
        <div className="studio-prompt-actions">
          {!ask && <button type="button" className="link" onClick={() => configure(prompt)}>{t("Configure AI model")}</button>}
          <button type="submit" className="btn primary" disabled={busy || !ask || !prompt.trim()}>{t("Send to AI")}</button>
        </div>
      </form>
      {results.length > 0 && <section className="studio-sources" aria-label={t("Official sources found by AI")}>
        <h3>{t("Official sources found by AI")}</h3>
        {results.map(result => <a key={result.url} href={result.url} target="_blank" rel="noopener noreferrer">
          <span><strong>{result.title}</strong><small>{result.publisher}</small></span><ArrowDownRight aria-hidden="true" size={16}/>
        </a>)}
      </section>}
    </>}
    {busy && <WorkStatus>{t("Working…")}</WorkStatus>}
    {error && <p role="alert">{error}</p>}
    {rows.length > 0 && <form className="exercise-import" onSubmit={save}>
      <label>{t("Exercise set name")}<input required maxLength={200} value={setName} onChange={e => setSetName(e.target.value)}/></label>
      {rows.map((row, index) => <section key={row.key} className="exercise-review-item">
        <div className="exercise-review-head"><strong>{t("Question {current}", {current:index + 1})}</strong>
          {row.sourcePage && <span>{t("· page {page}", {page:row.sourcePage})}</span>}
          <button type="button" className="setting-button"
            onClick={() => setRows(old => old.filter(item => item.key !== row.key))}>{t("Remove")}</button></div>
        <label>{t("Question text")}<textarea required rows={3} maxLength={6000} value={row.prompt}
          onChange={e => changeRow(row.key, {prompt:e.target.value})}/></label>
        {row.options && <div className="studio-options">
          {row.options.map((option, i) => <label key={i}>{String.fromCharCode(65 + i)}
            <input value={option} required maxLength={600} onChange={e =>
              changeRow(row.key, {options:row.options.map((value, index) => i === index ? e.target.value : value)})}/></label>)}
          <label>{t("Correct option")}<select value={row.answer} onChange={e => changeRow(row.key, {answer:Number(e.target.value), answerOrigin:"user"})}>
            {row.options.map((_, i) => <option key={i} value={i}>{String.fromCharCode(65 + i)}</option>)}</select></label>
        </div>}
        <label>{t("Reference answer")}<textarea rows={3} maxLength={6000} value={row.explanation}
          onChange={e => changeRow(row.key, {explanation:e.target.value, answerOrigin:e.target.value.trim() ? "user" : "missing"})}/></label>
        <small>{t(answerLabel[row.answerOrigin] || answerLabel.missing)}</small>
        {selected && row.sourcePage && <details open={previewKey === row.key} onToggle={event => {
          const open = event.currentTarget.open;
          setPreviewKey(current => open ? row.key : current === row.key ? null : current);
        }}><summary>{t("Source material")}</summary>
          {previewKey === row.key && preview?.(selected, row.sourcePage)}
        </details>}
        {selected && row.answerPage && row.answerPage !== row.sourcePage && <details open={previewKey === "answer-" + row.key}
          onToggle={event => {
            const key = "answer-" + row.key;
            const open = event.currentTarget.open;
            setPreviewKey(current => open ? key : current === key ? null : current);
          }}><summary>{t("Answer source · page {page}", {page:row.answerPage})}</summary>
          {previewKey === "answer-" + row.key && preview?.(selected, row.answerPage)}
        </details>}
      </section>)}
      <div className="studio-form-actions"><button className="btn primary" disabled={busy || !setName.trim() || rows.some(row => !row.prompt.trim())}>{t("Add to course")}</button></div>
    </form>}
  </div>;
}
