import React, {useState} from "react";
import {useLanguage} from "./language";
import {validateRetrieval} from "./modelSettings";

export function RetrievalSettings({config, updateConfig, openModels}) {
  const {t} = useLanguage();
  const [draft, setDraft] = useState(config.retrieval);
  const [status, setStatus] = useState(null);
  const embedding = config.models.filter(model => model.purpose === "embedding");
  const changed = JSON.stringify(draft) !== JSON.stringify(config.retrieval);
  function set(key, value) {
    setDraft(previous => ({...previous,[key]:value}));
    setStatus(null);
  }

  function options(purpose) {
    return config.models.filter(model => model.purpose === purpose).map(model => <option key={model.id} value={model.id}>
      {model.label} · {config.connections.find(item => item.id === model.connectionId)?.name}
    </option>);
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
      setDraft(retrieval);
      setStatus({label:"Retrieval settings saved"});
    } catch (error) {
      setStatus({label:error.message, failed:true});
    }
  }}>
    <label className="setting-row ai-toggle">
      <span><strong>{t("Enable RAG")}</strong><small>{t("Use course document passages as context for answers.")}</small></span>
      <input type="checkbox" role="switch" aria-label={t("Enable RAG")} checked={draft.enabled} onChange={event => set("enabled",event.target.checked)}/>
    </label>
    <p className="ai-notice">{t("The policy is saved here. Document indexing and retrieval must be connected on the backend.")}</p>
    <div className="ai-fields">
      <label>{t("Embedding model")}
        <select value={draft.embeddingModelId || ""} onChange={event => set("embeddingModelId",event.target.value || null)} required={draft.enabled}>
          <option value="">{t("Select an embedding model")}</option>{options("embedding")}
        </select>
        <small>{t("Existing indexes must be rebuilt when the embedding model changes.")}</small>
      </label>
      <label>{t("Reranking model")}
        <select value={draft.rerankModelId || ""} onChange={event => set("rerankModelId",event.target.value || null)}>
          <option value="">{t("No reranking")}</option>{options("rerank")}
        </select>
      </label>
    </div>
    {!embedding.length && <button className="setting-button" type="button" onClick={openModels}>{t("Add an embedding model")}</button>}
    <h3 className="ai-subheading">{t("Retrieval parameters")}</h3>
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
      {changed && <button type="button" className="btn" onClick={() => {setDraft(config.retrieval);setStatus(null);}}>{t("Cancel changes")}</button>}
      <button className="btn primary" disabled={!changed}>{t("Save retrieval settings")}</button>
    </div>
  </form>;
}
