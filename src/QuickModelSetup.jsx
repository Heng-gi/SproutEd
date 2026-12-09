import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useId, useRef, useState} from "react";
import {uid} from "./data";
import {useLanguage} from "./language";
import {listWorkspaceModels, testWorkspaceModel} from "./workspaceAI";
import {modelSources, normalizeBaseUrl, normalizeCustomModelBaseUrl, selectedModel} from "./modelSettings";

function ModelConnectionForm({user, source, purpose, config, storedKey, active, onCancel, onSave}) {
  const {t} = useLanguage();
  const {connection} = source;
  const choices = source.choices[purpose];
  const [baseUrl, setBaseUrl] = useState(connection.baseUrl);
  const [secret, setSecret] = useState("");
  const [modelName, setModelName] = useState(active && active.connectionId === connection.id ? active.modelName : choices[0]?.modelName || "");
  const [remoteModels, setRemoteModels] = useState([]);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const listId = useId();
  const custom = connection.provider === "custom" && connection.protocol === "openai";
  const newConnection = !connection.id;
  const editAddress = newConnection && !source.provider;
  const keyOptional = connection.auth === "none" || (custom && newConnection);
  const requiresKeyInput = !keyOptional || custom;
  const suggestedIds = [...new Set([...choices, ...remoteModels].map(model => model.modelName))];
  useEffect(() => () => request.current?.abort(), []);

  async function run(listOnly) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus(null);
    setBusy(listOnly?"Loading models…":"Testing model…");
    try {
      const endpoint = custom && newConnection ? normalizeCustomModelBaseUrl(baseUrl) : normalizeBaseUrl(baseUrl);
      const enteredKey = secret.trim();
      const key = enteredKey || (user ? undefined : storedKey);
      const useStandardAuth = custom && (newConnection || connection.auth === "none");
      const auth = useStandardAuth ? (key ? "bearer" : "none") : connection.auth;
      const existing = connection.id ? connection : config.connections.find(item =>
        item.baseUrl === endpoint && item.protocol === connection.protocol && item.auth === auth);
      const entry = {...connection, ...existing, auth, baseUrl:endpoint,
        id:existing?.id || uid(), name:existing?.name || connection.name || new URL(endpoint).host};
      if (listOnly) {
        const models = await listWorkspaceModels(user, entry, key, controller.signal);
        if (controller.signal.aborted) return;
        setRemoteModels(models.filter(model => !model.purpose || model.purpose === purpose));
        setStatus({label:"Available models loaded"});
        return;
      }
      const id = modelName.trim();
      if (!id) throw new Error("Enter a model ID.");
      const saved = config.models.find(model => model.connectionId === entry.id && model.purpose === purpose && model.modelName === id);
      const preset = choices.find(model => model.modelName === id);
      const model = {...saved, id:saved?.id || uid(), connectionId:entry.id, purpose, modelName:id, label:saved?.label || preset?.label || id};
      const result = await testWorkspaceModel(user, entry, model, key, controller.signal);
      if (controller.signal.aborted) return;
      if (purpose === "embedding") model.dimensions = result.dimensions;
      await onSave(entry, model, enteredKey || undefined);
    } catch (error) {
      if (!controller.signal.aborted) setStatus({label:error.message, values:error.values, failed:true});
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <form className="model-editor-form" onChange={() => setStatus(null)} onSubmit={event => {event.preventDefault(); void run(false);}}>
    <fieldset className="ai-fields" disabled={!!busy}>
      {editAddress && <label className="ai-wide">{t("API base URL")}
        <input required type={custom ? "text" : "url"} inputMode="url" autoComplete="off" spellCheck={false}
          placeholder="https://api.example.com/v1" value={baseUrl} onChange={event => {setBaseUrl(event.target.value); setRemoteModels([]);}}/>
        {custom && <small>{t("Paste the provider’s base URL or full chat endpoint. A domain alone uses /v1.")}</small>}
      </label>}
      {requiresKeyInput && <label className="ai-wide">{t("API key")}
        <input type="password" aria-label={t("API key")} autoComplete="off" spellCheck={false}
          required={!keyOptional && !storedKey} value={secret}
          placeholder={storedKey ? t(user ? "Saved API key" : "Key available in this tab") : keyOptional ? t("Optional for local services") : ""}
          onChange={event => setSecret(event.target.value)}/>
        <small>{t(user ? (storedKey ? "Leave blank to keep the saved key." : "Your key is encrypted and saved to your account.")
          : "Keys last until you reload or close this tab.")}</small>
      </label>}
      <label className="ai-wide">{t("Model ID")}
        <input required maxLength={300} list={suggestedIds.length ? listId : undefined}
          autoComplete="off" spellCheck={false} value={modelName}
          placeholder={t("Use the exact model ID reported by your provider.")}
          onChange={event => setModelName(event.target.value)}/>
        {suggestedIds.length > 0 && <datalist id={listId}>
          {suggestedIds.map(id => <option value={id} key={id}>{choices.find(model => model.modelName === id)?.label}</option>)}
        </datalist>}
      </label>
      {connection.protocol === "openai" && !source.provider &&
        <button type="button" className="setting-button model-list-button" onClick={() => void run(true)}>{t("Get available models")}</button>}
    </fieldset>
    {status && <p className={status.failed ? "account-error" : "ai-help"} role={status.failed ? "alert" : "status"}>{t(status.label, status.values)}</p>}
    <div className="ai-actions">
      <button type="button" className="btn" onClick={onCancel}>{t("Cancel")}</button>
      <button className="btn primary" type="submit" disabled={!!busy}>{busy?<WorkStatus>{t(busy)}</WorkStatus>:t("Test and save")}</button>
    </div>
  </form>;
}

export function ModelSetup({user, purpose, active, config, keys, onCancel, onSave}) {
  const {t} = useLanguage();
  const sources = modelSources(config).filter(source => source.choices[purpose]);
  const [selected, setSelected] = useState(() => {
    if (active) return active.connectionId;
    for (const other of ["chat", "embedding", "rerank"]) {
      const id = selectedModel(config, other)?.connectionId;
      if (sources.some(source => source.key === id)) return id;
    }
    return "";
  });
  const source = sources.find(item => item.key === selected);
  return <div className="model-editor">
    <div className="ai-fields">
      <label className="ai-wide">{t("Model provider")}
        <select value={source?.key || ""} onChange={event => setSelected(event.target.value)}>
          <option value="" disabled>{t("Select a provider")}</option>
          {sources.map(item => <option key={item.key} value={item.key}>{t(item.connection.name || "OpenAI-compatible (custom)")}</option>)}
        </select>
      </label>
      {source?.connection.id && <p className="ai-help ai-wide model-endpoint">{source.connection.baseUrl}</p>}
    </div>
    {source ? <ModelConnectionForm key={source.key} user={user} source={source} purpose={purpose} active={active} config={config}
      storedKey={keys[source.connection.id]} onCancel={onCancel} onSave={onSave}/>
      : <div className="ai-actions"><button type="button" className="btn" onClick={onCancel}>{t("Cancel")}</button></div>}
  </div>;
}
