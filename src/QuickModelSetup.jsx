import React, {useEffect, useRef, useState} from "react";
import {uid} from "./data";
import {useLanguage} from "./language";
import {listServiceModels, testModel} from "./modelApi";
import {applyModelSetup, modelSources, normalizeBaseUrl, purposeLabels, selectedModel} from "./modelSettings";

const keep = "__keep_current__";
const manual = "__enter_id__";

function ModelChoice({purpose, choices, value, onChange, previous}) {
  const {t} = useLanguage();
  const [enterId, setEnterId] = useState(false);
  const title = t(purposeLabels[purpose]);
  const showList = choices.length > 0 || Boolean(previous);
  return <div className="model-choice">
    <label>{title}
      {showList ? <select aria-label={title} value={enterId ? manual : value} onChange={e => {
        const next = e.target.value;
        setEnterId(next === manual);
        onChange(next === manual ? "" : next);
      }}>
        <option value="">{t("Not used")}</option>
        {previous && <option value={keep}>{t("Keep {model}", {model:previous})}</option>}
        {choices.map(m => <option key={m.modelName} value={m.modelName}>{m.label || m.modelName}</option>)}
        {value && value !== keep && !enterId && !choices.some(m => m.modelName === value) &&
          <option value={value}>{value}</option>}
        <option value={manual}>{t("Enter model ID…")}</option>
      </select> : <input aria-label={title} value={value} placeholder={t("Read the list or enter a model ID")}
        onChange={e => onChange(e.target.value)} />}
    </label>
    {showList && enterId && <input aria-label={title + " · " + t("Model ID")} placeholder={t("Model ID")}
      autoFocus value={value} onChange={e => onChange(e.target.value)} />}
  </div>;
}

function ConnectForm({source, config, storedKey, onEdit, onConnected}) {
  const {t} = useLanguage();
  const {connection, choices} = source;
  const custom = source.key === "new-custom";
  const [baseUrl, setBaseUrl] = useState(connection.baseUrl);
  const [secret, setSecret] = useState("");
  const [remoteModels, setRemoteModels] = useState([]);
  const [names, setNames] = useState(() => Object.fromEntries(Object.entries(choices).map(([purpose, options]) => {
    const active = selectedModel(config, purpose);
    if (active && active.connectionId === connection.id) return [purpose, active.modelName];
    if (active && (connection.id || !options.length)) return [purpose, keep];
    return [purpose, connection.id && purpose !== "chat" ? "" : options[0]?.modelName || ""];
  })));
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const flight = useRef(null);
  useEffect(() => () => flight.current?.abort(), []);

  async function run(listOnly) {
    if (flight.current) return;
    onEdit();
    const controller = new AbortController();
    flight.current = controller;
    setStatus(null);
    setBusy(true);
    let testing;
    try {
      const endpoint = normalizeBaseUrl(baseUrl);
      const key = secret.trim() || storedKey || "";
      const auth = custom && !key ? "none" : connection.auth;
      const existing = connection.id ? connection : config.connections.find(c => c.protocol === connection.protocol &&
        c.auth === auth && c.baseUrl.replace(/\/+$/, "") === endpoint);
      const entry = {...connection, ...(existing || {}), baseUrl:endpoint, auth,
        name:connection.name || existing?.name || new URL(endpoint).host, id:connection.id || existing?.id || uid()};
      if (listOnly) {
        const models = await listServiceModels(entry, key, {signal:controller.signal});
        if (controller.signal.aborted) return;
        setRemoteModels(models);
        if (custom && Object.values(names).every(value => !value)) {
          setNames(Object.fromEntries(Object.keys(choices).map(p => {
            const candidate = models.find(m => m.purpose === p) || (p === "chat" && models.find(m => !m.purpose));
            return [p, candidate?.modelName || ""];
          })));
        }
        setStatus({text:t("Available models loaded")});
        return;
      }
      const selected = {};
      let tested = false;
      for (const [purpose, value] of Object.entries(names)) {
        if (value === keep) continue;
        const modelName = value.trim();
        if (!modelName) {selected[purpose] = null; continue;}
        testing = purpose;
        const saved = config.models.find(m => m.connectionId === entry.id && m.purpose === purpose && m.modelName === modelName);
        const choice = choices[purpose].find(m => m.modelName === modelName);
        const model = {...saved, id:saved?.id || uid(), connectionId:entry.id, purpose, modelName,
          label:saved?.label || choice?.label || modelName};
        const result = await testModel(entry, model, key, controller.signal);
        if (controller.signal.aborted) return;
        if (purpose === "embedding") model.dimensions = result.length;
        selected[purpose] = model;
        tested = true;
      }
      if (!tested) throw new Error("Choose at least one model to connect.");
      setSecret("");
      onConnected(entry, selected, key);
    } catch (error) {
      if (!controller.signal.aborted) setStatus({error:true, text:(testing ? t(purposeLabels[testing]) + " · " : "") + t(error.message, error.values)});
    } finally {
      flight.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <form className="quick-setup-form" onChange={onEdit} onSubmit={e => {e.preventDefault(); void run(false);}}>
    <fieldset className="ai-fields" disabled={busy}>
      {custom && <label className="ai-wide">{t("API base URL")}
        <input required type="url" autoComplete="off" placeholder="https://…/v1" value={baseUrl} onChange={e => {
          setBaseUrl(e.target.value); setSecret(""); setRemoteModels([]); setStatus(null);
          setNames(Object.fromEntries(Object.keys(choices).map(p => [p, selectedModel(config,p) ? keep : ""])));
        }}/>
      </label>}
      {connection.auth !== "none" && <label className="ai-wide">{t("API key")}
        <input type="password" name="apiKey" aria-label={t("API key")} autoComplete="off" spellCheck={false}
          required={!custom && !storedKey} value={secret} placeholder={storedKey ? t("Key available in this tab") : custom ? t("Optional for local services") : ""}
          onChange={e => {setSecret(e.target.value); setStatus(null);}}/>
        <small>{t("Keys last until you reload or close this tab.")}</small>
      </label>}
      {!source.provider && connection.protocol === "openai" && <button type="button" className="setting-button read-models"
        onClick={() => run(true)}>{t("Get available models")}</button>}
      {Object.entries(choices).map(([purpose, savedChoices]) => {
        const existing = selectedModel(config, purpose);
        const other = existing && existing.connectionId !== connection.id ? existing : null;
        const available = remoteModels.filter(m => (!m.purpose || m.purpose === purpose) &&
          !savedChoices.some(choice => choice.modelName === m.modelName));
        return <ModelChoice key={purpose} purpose={purpose} choices={[...savedChoices, ...available]} value={names[purpose]}
          previous={other && other.label + " · " + config.connections.find(c => c.id === other.connectionId)?.name}
          onChange={value => {setNames(old => ({...old, [purpose]:value})); setStatus(null);}}/>;
      })}
      {source.provider === "deepseek" && <p className="ai-help ai-wide">{t("DeepSeek offers chat here. For all three models, choose SiliconFlow or a compatible service.")}</p>}
      {source.provider === "openai" && <p className="ai-help ai-wide">{t("This connection offers chat and embeddings.")}</p>}
      <button className="btn primary" type="submit">{t(busy ? "Connecting…" : "Verify and save")}</button>
    </fieldset>
    {status && <p role={status.error ? "alert" : "status"} className={status.error ? "account-error" : "ai-help"}>{status.text}</p>}
  </form>;
}

export function QuickModelSetup({config, updateConfig, keys, setKey, onReady}) {
  const {t} = useLanguage();
  const sources = modelSources(config);
  const active = selectedModel(config, "chat") || selectedModel(config, "embedding") || selectedModel(config, "rerank");
  const [selected, setSelected] = useState(active?.connectionId || sources.find(s => s.provider === "siliconflow")?.key);
  const [verified, setVerified] = useState([]);
  const source = sources.find(s => s.key === selected) || sources[0];
  return <section className="quick-setup">
    <label>{t("Model provider")}
      <select aria-label={t("Model provider")} value={source.key} onChange={e => {setSelected(e.target.value); setVerified([]);}}>
        {sources.map(s => <option value={s.key} key={s.key}>{t(s.connection.name || "Other OpenAI-compatible service")}</option>)}
      </select>
    </label>
    <ConnectForm key={source.key} source={source} config={config} storedKey={keys[source.connection.id]}
      onEdit={() => setVerified([])}
      onConnected={(connection, models, key) => {
        setKey(connection.id, key);
        updateConfig(previous => applyModelSetup(previous, connection, models));
        setSelected(connection.id);
        setVerified(Object.values(models).filter(Boolean).map(m => m.purpose));
        if (models.chat) onReady?.();
      }}/>
    {verified.length > 0 && <p className="ai-help" role="status">{t("Verified and saved")} · {verified.map(p => t(purposeLabels[p])).join(" / ")}</p>}
  </section>;
}
