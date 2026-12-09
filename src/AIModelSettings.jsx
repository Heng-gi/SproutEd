import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useRef, useState} from "react";
import {ArrowDownWideNarrow, Layers3, MessageSquare, Plus, Server} from "lucide-react";
import {uid} from "./data";
import {useLanguage} from "./language";
import {testWorkspaceModel} from "./workspaceAI";
import {ModelSetup} from "./QuickModelSetup";
import {RetrievalSettings} from "./RetrievalSettings";
import {applyModelSetup, normalizeBaseUrl, normalizeCustomModelBaseUrl, selectedModel, supportedPurposes, providerPresets, purposeLabels, removeModels, upsertRecord} from "./modelSettings";

function ConnectionForm({user, connection, hasKey, save, close}) {
  const {t} = useLanguage();
  const [details, setDetails] = useState(connection || {provider:"custom", name:"", ...providerPresets.custom});
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const custom = details.provider === "custom" && details.protocol === "openai";
  const unchangedAddress = details.baseUrl === connection?.baseUrl;
  const getBaseUrl = () => custom && !unchangedAddress
    ? normalizeCustomModelBaseUrl(details.baseUrl) : normalizeBaseUrl(details.baseUrl);
  let sameEndpoint = false;
  if (connection && details.auth === connection.auth) {
    try { sameEndpoint = getBaseUrl() === connection.baseUrl; } catch {}
  }
  const set = (key, value) => setDetails(previous => ({...previous, [key]:value}));

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const baseUrl = getBaseUrl();
      const name = details.name.trim() || t(providerPresets[details.provider].label);
      const keepKey = details.auth !== "none" && sameEndpoint;
      await save({...details, id:connection?.id || uid(), name, baseUrl}, details.auth !== "none" && secret.trim() || (keepKey ? undefined : ""));
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <form className="ai-form" onSubmit={submit}>
    <h3>{t(connection ? "Edit connection" : "Add connection")}</h3>
    <div className="ai-fields">
      <label>{t("Model provider")}
        <select value={details.provider} disabled={Boolean(connection)} onChange={event => {
          const provider = event.target.value;
          const {baseUrl, auth, protocol} = providerPresets[provider];
          setDetails({provider, name:"", baseUrl, auth, protocol});
          setSecret("");
        }}>
          {Object.entries(providerPresets).map(([key, preset]) => <option key={key} value={key}>{t(preset.label)}</option>)}
        </select>
      </label>
      <label>{t("Connection name")}<input autoFocus value={details.name} onChange={event => set("name", event.target.value)}
        placeholder={t(providerPresets[details.provider].label)} maxLength={100}/></label>
      <label className="ai-wide">{t("API base URL")}
        <input type={custom ? "text" : "url"} inputMode="url" autoComplete="off" required placeholder={details.provider === "azure" ? "https://your-resource.openai.azure.com/openai/v1" : "http://localhost:8000/v1"}
          value={details.baseUrl} onChange={event => set("baseUrl", event.target.value)}/>
        <small>{t(custom ? "Paste the provider’s base URL or full chat endpoint. A domain alone uses /v1." : "Use the API base URL without the chat or embedding path.")}</small>
      </label>
      <label>{t("Authentication")}
        <select value={details.auth} onChange={event => set("auth", event.target.value)}>
          <option value="none">{t("No API key")}</option><option value="bearer">{t("Bearer (OpenAI-compatible)")}</option>
          <option value="api-key">api-key</option><option value="x-api-key">x-api-key</option>
          <option value="x-goog-api-key">x-goog-api-key</option>
        </select>
      </label>
      {details.auth !== "none" && <label>{t("API key")}
        <input type="password" autoComplete="off" value={secret} placeholder={sameEndpoint && hasKey ? t(user ? "Saved API key" : "Key available in this tab") : ""}
          onChange={event => setSecret(event.target.value)}/>
        <small>{t(user ? (sameEndpoint && hasKey ? "Leave blank to keep the saved key." : "Your key is encrypted and saved to your account.")
          : "Keys last until you reload or close this tab.")}</small>
      </label>}
    </div>
    {error && <p role="alert">{t(error)}</p>}
    <div className="ai-actions"><button type="button" className="btn" onClick={close}>{t("Cancel")}</button><button className="btn primary" disabled={saving}>{t("Save connection")}</button></div>
  </form>;
}

function ModelForm({config, connection, model, save, close}) {
  const {t} = useLanguage();
  const [purpose, setPurpose] = useState(model?.purpose || "chat");
  const [modelName, setModelName] = useState(model?.modelName || "");
  const [label, setLabel] = useState(model?.label || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  return <form className="ai-form" onSubmit={async event => {
    event.preventDefault();
    if (saving) return;
    const remote = modelName.trim();
    if (!remote) return;
    if (config.models.some(item => item.id !== model?.id && item.connectionId === connection.id && item.modelName === remote && item.purpose === purpose)) {
      setError("This model is already registered for this connection and type.");
      return;
    }
    const dimensions = model?.modelName === remote ? model.dimensions : undefined;
    setSaving(true);
    setError("");
    try {
      await save({id:model?.id || uid(), connectionId:connection.id, modelName:remote, label:label.trim() || remote,
        purpose, ...(dimensions && {dimensions})});
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }}>
    <h3>{t(model ? "Edit model" : "Add model")}</h3>
    <div className="ai-fields">
      <label>{t("Model type")}<select value={purpose} disabled={Boolean(model)} onChange={event => setPurpose(event.target.value)}>
        {(model ? [model.purpose] : supportedPurposes(connection)).map(key => <option key={key} value={key}>{t(purposeLabels[key])}</option>)}
      </select></label>
      <label>{t("Display name")}<input value={label} maxLength={100} onChange={event => setLabel(event.target.value)}/></label>
      <label className="ai-wide">{t("Model ID")}<input autoFocus required value={modelName}
        onChange={event => setModelName(event.target.value)} maxLength={300}/>
        <small>{t("Use the exact model ID reported by your provider.")}</small>
      </label>
    </div>
    {purpose === "rerank" && <p>{t("This connection must provide a compatible /rerank endpoint.")}</p>}
    {error && <p role="alert">{t(error)}</p>}
    <div className="ai-actions"><button type="button" className="btn" onClick={close}>{t("Cancel")}</button><button className="btn primary" disabled={saving}>{t("Save model")}</button></div>
  </form>;
}

const defaultModels = [
  ["chat", MessageSquare, "Generates replies in chats and Quick Ask."],
  ["embedding", Layers3, "Turns course material and questions into vectors for document retrieval."],
  ["rerank", ArrowDownWideNarrow, "Reorders retrieved passages by relevance before answering."],
];

export function AIModelSettings({user, config, updateConfig, keys, onReady}) {
  const {t} = useLanguage();
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [manage, setManage] = useState(false);
  const embeddingButton = useRef(null);

  return <div className="ai-settings model-overview">
    <section className="model-settings-group" aria-labelledby="default-models-heading">
      <h3 id="default-models-heading">{t("Default models")}</h3>
      <div className="default-models">
        {defaultModels.map(([purpose, Icon, description]) => {
          const model = selectedModel(config, purpose);
          const connection = config.connections.find(item => item.id === model?.connectionId);
          const missingKey = connection && connection.auth !== "none" && !keys[connection.id];
          const open = editing === purpose;
          const title = t(purpose === "embedding" ? "Embedding model (vector)" : purposeLabels[purpose]);
          return <div className="default-model" key={purpose}>
            <div className="default-model-row">
              <Icon size={19} aria-hidden="true"/>
              <div className="default-model-info">
                <h4>{title}{purpose === "rerank" && <span>{t("Optional")}</span>}</h4>
                <p className="ai-help">{t(description)}</p>
                <p className="model-selection">
                  {model && connection ? <>
                    <strong>{model.label || model.modelName}</strong>
                    <span>{t(connection.name)}{missingKey && " · " + t("API key needed")}</span>
                  </> : <span>{t("Not configured")}</span>}
                </p>
              </div>
              <button className="setting-button" type="button" ref={purpose === "embedding" ? embeddingButton : undefined} aria-label={t("{action} {model}", {
                action:t(open ? "Close" : missingKey ? "Enter API key" : model ? "Change" : "Configure"), model:title,
              })} aria-expanded={open} aria-controls={"model-editor-" + purpose}
                onClick={() => {setEditing(open ? null : purpose); setNotice(null);}}>
                {t(open ? "Close" : missingKey ? "Enter API key" : model ? "Change" : "Configure")}
              </button>
            </div>
            <div id={"model-editor-" + purpose} hidden={!open}>
              {open && <ModelSetup user={user} purpose={purpose} active={model} config={config} keys={keys}
                onCancel={() => setEditing(null)} onSave={async (entry, verified, secret) => {
                  await updateConfig(previous => applyModelSetup(previous, entry, {[purpose]:verified}),
                    secret === undefined ? undefined : {connectionId:entry.id, key:secret});
                  setEditing(null);
                  setNotice(purpose);
                  if (purpose === "chat") onReady?.();
                }}/>}
            </div>
            {notice === purpose && <p role="status" className="model-saved">{t("Test passed. Saved as default.")}</p>}
          </div>;
        })}
      </div>
    </section>
    <section className="model-settings-group" aria-labelledby="rag-settings-heading">
      <h3 id="rag-settings-heading">{t("Document retrieval (RAG)")}</h3>
      <RetrievalSettings connected={Boolean(user)} config={config} updateConfig={updateConfig} onConfigureEmbedding={() => {
        setNotice(null);
        setEditing("embedding");
        embeddingButton.current?.focus();
      }}/>
    </section>
    <details className="model-connection-manager" onToggle={event => setManage(event.currentTarget.open)}>
      <summary>{t("Manage providers and models")}</summary>
      {manage && <AdvancedModelSettings user={user} config={config} updateConfig={updateConfig} keys={keys}/>}
    </details>
  </div>;
}

function AdvancedModelSettings({user, config, updateConfig, keys}) {
  const {t} = useLanguage();
  const [editor, setEditor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [tests, setTests] = useState({});
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const inFlight = useRef(new Map());

  useEffect(() => () => {
    for (const controller of inFlight.current.values()) controller.abort();
  }, []);

  function resetTests(ids) {
    for (const id of ids) {
      inFlight.current.get(id)?.abort();
      inFlight.current.delete(id);
    }
    setTests(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => !ids.includes(id))));
  }

  async function runTest(connection, model) {
    if (inFlight.current.has(model.id)) return;
    const controller = new AbortController();
    inFlight.current.set(model.id, controller);
    const setStatus = value => setTests(previous => ({...previous, [model.id]:value}));
    setStatus({label:"Testing model…", busy:true});
    try {
      const result = await testWorkspaceModel(user, connection, model, user ? undefined : keys[connection.id], controller.signal);
      if (controller.signal.aborted) return;
      const dimensions = result.dimensions;
      if (dimensions && dimensions !== model.dimensions) await updateConfig(previous => ({
        ...previous, models:previous.models.map(item => item.id === model.id ? {...item, dimensions} : item),
      }));
      setStatus(dimensions ? {label:"Connection works · {count} dimensions", values:{count:dimensions}} : {label:"Connection works"});
    } catch (error) {
      if (!controller.signal.aborted) setStatus({label:error.message, values:error.values, failed:true});
    } finally {
      if (inFlight.current.get(model.id) === controller) inFlight.current.delete(model.id);
    }
  }

  async function remove(change, ids, credential) {
    if (removing) return;
    setRemoving(true);
    setError("");
    try {
      await updateConfig(change, credential);
      resetTests(ids);
      setEditor(null);
      setConfirm(null);
    } catch (error) {
      setError(error.message);
    } finally {
      setRemoving(false);
    }
  }

  const connection = config.connections.find(item => item.id === editor?.connectionId);
  return <div className="ai-settings">
    <div className="ai-heading">
      <h3>{t("API connections")}</h3>
      <button className="btn primary" onClick={() => {setConfirm(null); setEditor({kind:"connection"});}}><Plus size={16}/>{t("Add connection")}</button>
    </div>
    <p className="ai-help">{t(user ? "Enter a public HTTPS address or a model address reachable by your local deployment." : "Use a cloud provider, a local service or an OpenAI-compatible gateway. Browser access must be allowed by the service.")}</p>
    {error && <p className="account-error" role="alert">{t(error)}</p>}
    {editor?.kind === "connection" && <ConnectionForm key={connection?.id || "new"} user={user} connection={connection}
      hasKey={Boolean(keys[connection?.id])} close={() => setEditor(null)} save={async (record, key) => {
        await updateConfig(previous => ({...previous, connections:upsertRecord(previous.connections, record)}),
          key === undefined ? undefined : {connectionId:record.id, key});
        resetTests(config.models.filter(item => item.connectionId === record.id).map(item => item.id));
        setEditor(connection ? null : {kind:"model",connectionId:record.id});
      }}/>}
    {config.connections.map(item => {
      const models = config.models.filter(model => model.connectionId === item.id);
      return <section key={item.id} className="ai-connection">
        <header>
          <Server size={19} aria-hidden="true"/>
          <div><h3>{item.name}</h3><small title={item.baseUrl}>{item.baseUrl}</small></div>
          <button className="setting-button" onClick={() => {setConfirm(null); setEditor({kind:"connection",connectionId:item.id});}}>{t("Edit")}</button>
          <button className="setting-button" onClick={() => setConfirm({kind:"connection",id:item.id})}>{t("Remove")}</button>
        </header>
        {item.auth !== "none" && !keys[item.id] && <p className="ai-help">{t("Enter the API key before using this connection.")}</p>}
        {confirm?.kind === "connection" && confirm.id === item.id && <div className="ai-confirm">
          <p>{t("Remove this connection and its models? Any defaults using them will be cleared.")}</p>
          <div className="ai-actions"><button className="btn" onClick={() => setConfirm(null)}>{t("Cancel")}</button>
            <button className="btn danger" disabled={removing} onClick={() => {
              const ids = models.map(model => model.id);
              void remove(previous => ({...removeModels(previous, ids), connections:previous.connections.filter(entry => entry.id !== item.id)}),
                ids, user ? undefined : {connectionId:item.id, key:""});
            }}>{t("Remove connection")}</button></div>
        </div>}
        {models.map(model => <div className="ai-model" key={model.id}>
          <div className="ai-model-row">
            <div><strong>{model.label}</strong><small>{t(purposeLabels[model.purpose])}{model.label !== model.modelName && " · " + model.modelName}
              {model.dimensions && " · " + t("{count} dimensions", {count:model.dimensions})}</small></div>
            <div className="ai-actions">
              <button className="setting-button" disabled={tests[model.id]?.busy} onClick={() => runTest(item,model)}>{t("Test model")}</button>
              <button className="setting-button" onClick={() => {setConfirm(null); setEditor({kind:"model",connectionId:item.id, modelId:model.id});}}>{t("Edit")}</button>
              <button className="setting-button" onClick={() => setConfirm({kind:"model",id:model.id})}>{t("Remove")}</button>
            </div>
          </div>
          {tests[model.id]?.busy ? <WorkStatus>{t(tests[model.id].label)}</WorkStatus> : tests[model.id] && <p role={tests[model.id].failed ? "alert" : "status"}>{t(tests[model.id].label,tests[model.id].values)}</p>}
          {confirm?.kind === "model" && confirm.id === model.id && <div className="ai-confirm">
            <p>{t("Remove this model? Any default using it will be cleared.")}</p>
            <div className="ai-actions"><button className="btn" onClick={() => setConfirm(null)}>{t("Cancel")}</button>
              <button className="btn danger" disabled={removing} onClick={() => {
                void remove(previous => removeModels(previous, [model.id]), [model.id]);
              }}>{t("Remove model")}</button></div>
          </div>}
        </div>)}
        {editor?.kind === "model" && editor.connectionId === item.id
          ? <ModelForm key={editor.modelId || "new"} config={config} connection={item} model={models.find(model => model.id === editor.modelId)}
              close={() => setEditor(null)} save={async model => {
                await updateConfig(previous => ({...previous, models:upsertRecord(previous.models, model)}));
                resetTests([model.id]);
                setEditor(null);
              }}/>
          : <button className="setting-button" onClick={() => {setConfirm(null); setEditor({kind:"model",connectionId:item.id});}}><Plus size={15}/>{t("Add model")}</button>}
      </section>;
    })}
  </div>;
}
