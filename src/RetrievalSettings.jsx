import React, {useState} from "react";
import {useLanguage} from "./language";
import {defaultRetrieval, validateRetrieval} from "./modelSettings";

export function RetrievalSettings({config, updateConfig}) {
  const {t} = useLanguage();
  const [edits, setEdits] = useState({});
  const [status, setStatus] = useState(null);
  const saved = {...defaultRetrieval, ...config.retrieval};
  const draft = {...saved, ...edits};
  const changed = Object.keys(edits).some(key => draft[key] !== saved[key]);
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

  return <form className="ai-settings retrieval-form" onSubmit={event => {
    event.preventDefault();
    try {
      const retrieval = validateRetrieval(config, draft);
      updateConfig(previous => ({...previous, retrieval}));
      setEdits({});
      setStatus({label:"Retrieval settings saved"});
    } catch (error) {
      setStatus({label:error.message, failed:true});
    }
  }}>
    <label className="setting-row ai-toggle">
      <span><strong>{t("Enable RAG")}</strong><small>{t("Use course document passages as context for answers.")}</small></span>
      <input type="checkbox" role="switch" aria-label={t("Enable RAG")} disabled={!saved.embeddingModelId}
        checked={Boolean(saved.embeddingModelId && draft.enabled)} onChange={event => set("enabled",event.target.checked)}/>
    </label>
    <p className="ai-notice">{t("The policy is saved here. Document indexing and retrieval must be connected on the backend.")}</p>
    {!saved.embeddingModelId && <p>{t("Choose an embedding model in quick setup first.")}</p>}
    <div className="ai-fields">
      <label className="ai-wide">{t("Retrieval mode")}
        <select value={draft.mode} onChange={event => set("mode",event.target.value)}>
          <option value="vector">{t("Vector similarity")}</option><option value="hybrid">{t("Hybrid (keyword + vector)")}</option>
        </select>
      </label>
      {numeric("topK","Candidates (Top K)","Number of initial candidate passages.",1,1000)}
      {numeric("topN","Context passages (Top N)","Maximum passages passed to the chat model.",1,100)}
      {numeric("minScore","Similarity threshold","Discard candidates below this score.",0,1,0.01)}
      {draft.mode === "hybrid" && numeric("vectorWeight","Vector weight","The keyword weight is one minus this value.",0,1,0.01)}
    </div>
    {status && <p role={status.failed ? "alert" : "status"}>{t(status.label)}</p>}
    <div className="ai-actions">
      {changed && <button type="button" className="btn" onClick={() => {setEdits({});setStatus(null);}}>{t("Cancel changes")}</button>}
      <button className="btn primary" disabled={!changed}>{t("Save retrieval settings")}</button>
    </div>
  </form>;
}
