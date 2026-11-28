import React, {useState} from "react";
import {useLanguage} from "./language";
import {defaultRetrieval, retrievalMode, selectedModel, validateRetrieval} from "./modelSettings";

export function RetrievalSettings({connected, config, updateConfig, onConfigureEmbedding}) {
  const {t} = useLanguage();
  const [edits, setEdits] = useState({});
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const saved = {...defaultRetrieval, ...config.retrieval};
  saved.mode = retrievalMode(saved.mode);
  const draft = {...saved, ...edits};
  const changed = Object.keys(edits).some(key => draft[key] !== saved[key]);
  const embedding = selectedModel(config, "embedding");
  function set(key, value) {
    setEdits(previous => ({...previous,[key]:value}));
    setStatus(null);
  }

  function numeric(key, title, description, min, max, step = 1) {
    return <label>{t(title)}<small>{t(description)}</small>
      <input required type="number" min={min} max={max} step={step} value={draft[key]}
        onChange={event => set(key, event.target.value === "" ? "" : Number(event.target.value))}/>
    </label>;
  }

  return <form className="retrieval-form" noValidate onSubmit={async event => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (draft.mode === "hybrid" && !embedding) throw new Error("Choose an embedding model to use hybrid retrieval.");
      const retrieval = validateRetrieval(config, draft);
      await updateConfig(previous => ({...previous, retrieval}));
      setEdits(previous => Object.fromEntries(Object.entries(previous).filter(([key, value]) => value !== edits[key])));
      setStatus({label:"Retrieval settings saved"});
    } catch (error) {
      setStatus({label:error.message, failed:true});
    } finally {
      setSaving(false);
    }
  }}>
    <div className="retrieval-readiness">
      <div>
        <strong>{t(connected ? "Course document retrieval" : "Sign in to use course retrieval")}</strong>
        <p className="ai-help">{t(connected
          ? "Course chats search saved document text. Hybrid retrieval sends passages to your embedding provider to build the index when needed."
          : "Course retrieval is available in the signed-in workspace.")}</p>
      </div>
      {draft.mode === "hybrid" && !embedding && <button className="setting-button" type="button" onClick={onConfigureEmbedding}>{t("Set up embedding")}</button>}
    </div>
    <label className="setting-row retrieval-mode">
      <span><strong>{t("Retrieval mode")}</strong><small>{t("Choose how to find relevant passages in your course material.")}</small></span>
      <select value={draft.mode} aria-label={t("Retrieval mode")} onChange={event => set("mode",event.target.value)}>
        <option value="keyword">{t("Keyword retrieval")}</option>
        <option value="hybrid">{t("Hybrid (keyword + vector)")}</option>
      </select>
    </label>
    <details className="retrieval-options">
      <summary>{t("Advanced retrieval parameters")}</summary>
      <div className="ai-fields">
        {numeric("topK","Candidates (Top K)","Number of initial candidate passages.",1,1000)}
        {numeric("topN","Context passages (Top N)","Maximum passages passed to the chat model.",1,100)}
        {numeric("minScore","Similarity threshold","Discard candidates below this score.",0,1,0.01)}
        {draft.mode === "hybrid" && numeric("vectorWeight","Vector weight","The keyword weight is one minus this value.",0,1,0.01)}
      </div>
    </details>
    {status && <p role={status.failed ? "alert" : "status"}>{t(status.label)}</p>}
    {changed && <div className="ai-actions">
      <button type="button" className="btn" onClick={() => {setEdits({});setStatus(null);}}>{t("Cancel changes")}</button>
      <button className="btn primary" disabled={saving}>{t("Save retrieval settings")}</button>
    </div>}
  </form>;
}
