import React, {useEffect, useRef, useState} from "react";
import {Plus, Server} from "lucide-react";
import {uid} from "./data";
import {useLanguage} from "./language";
import {testModel} from "./modelApi";
import {QuickModelSetup} from "./QuickModelSetup";
import {RetrievalSettings} from "./RetrievalSettings";
import {normalizeBaseUrl, supportedPurposes, providerPresets, purposeLabels, removeModels, upsertRecord} from "./modelSettings";

function ConnectionForm({connection, hasKey, save, close}) {
  const {t} = useLanguage();
  const [details, setDetails] = useState(connection || {provider:"custom", name:"", ...providerPresets.custom});
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const sameEndpoint = details.baseUrl.trim().replace(/\/+$/, "") === connection?.baseUrl && details.auth === connection?.auth;
  const set = (key, value) => setDetails(previous => ({...previous, [key]:value}));

  function submit(event) {
    event.preventDefault();
    try {
      const baseUrl = normalizeBaseUrl(details.baseUrl);
      const name = details.name.trim() || t(providerPresets[details.provider].label);
      const keepKey = details.auth !== "none" && sameEndpoint;
      save({...details, id:connection?.id || uid(), name, baseUrl}, details.auth !== "none" && secret.trim() || (keepKey ? undefined : ""));
    } catch (error) {
      setError(error.message);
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
        <input type="url" autoComplete="off" required placeholder={details.provider === "azure" ? "https://your-resource.openai.azure.com/openai/v1" : "http://localhost:8000/v1"}
          value={details.baseUrl} onChange={event => set("baseUrl", event.target.value)}/>
        <small>{t("Use the API base URL without the chat or embedding path.")}</small>
      </label>
      <label>{t("Authentication")}
        <select value={details.auth} onChange={event => set("auth", event.target.value)}>
          <option value="none">{t("No API key")}</option><option value="bearer">{t("Bearer (OpenAI-compatible)")}</option>
          <option value="api-key">api-key</option><option value="x-api-key">x-api-key</option>
          <option value="x-goog-api-key">x-goog-api-key</option>
        </select>
      </label>
      {details.auth !== "none" && <label>{t("API key")}
        <input type="password" autoComplete="off" value={secret} placeholder={sameEndpoint && hasKey ? t("Key available in this tab") : ""}
          onChange={event => setSecret(event.target.value)}/>
        <small>{t("Keys last until you reload or close this tab.")}</small>
      </label>}
    </div>
    {error && <p role="alert">{t(error)}</p>}
    <div className="ai-actions"><button type="button" className="btn" onClick={close}>{t("Cancel")}</button><button className="btn primary">{t("Save connection")}</button></div>
  </form>;
}

function ModelForm({config, connection, model, save, close}) {
  const {t} = useLanguage();
  const [purpose, setPurpose] = useState(model?.purpose || "chat");
  const [modelName, setModelName] = useState(model?.modelName || "");
  const [label, setLabel] = useState(model?.label || "");
  const [error, setError] = useState("");

  return <form className="ai-form" onSubmit={event => {
    event.preventDefault();
    const remote = modelName.trim();
    if (!remote) return;
    if (config.models.some(item => item.id !== model?.id && item.connectionId === connection.id && item.modelName === remote && item.purpose === purpose)) {
      setError("This model is already registered for this connection and type.");
      return;
    }
    const dimensions = model?.modelName === remote ? model.dimensions : undefined;
    save({id:model?.id || uid(), connectionId:connection.id, modelName:remote, label:label.trim() || remote,
      purpose, ...(dimensions && {dimensions})});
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
    <div className="ai-actions"><button type="button" className="btn" onClick={close}>{t("Cancel")}</button><button className="btn primary">{t("Save model")}</button></div>
  </form>;
}

export function AIModelSettings({advanced, setAdvanced, onReady, ...props}) {
  const {t} = useLanguage();
  return <div className="ai-settings">
    {advanced ? <>
      <button className="setting-button setup-switch" onClick={() => setAdvanced(false)}>{t("Back to quick setup")}</button>
      <AdvancedModelSettings {...props}/>
      <details className="retrieval-options"><summary>{t("Retrieval parameters")}</summary>
        <RetrievalSettings config={props.config} updateConfig={props.updateConfig}/>
      </details>
    </> : <>
      <QuickModelSetup {...props} onReady={onReady}/>
      <button className="setting-button setup-switch" onClick={() => setAdvanced(true)}>{t("Advanced settings")}</button>
    </>}
  </div>;
}

function AdvancedModelSettings({config, updateConfig, keys, setKey}) {
  const {t} = useLanguage();
  const [editor, setEditor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [tests, setTests] = useState({});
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
      const result = await testModel(connection, model, keys[connection.id], controller.signal);
      if (controller.signal.aborted) return;
      const dimensions = model.purpose === "embedding" ? result.length : null;
      if (dimensions) updateConfig(previous => ({
        ...previous, models:previous.models.map(item => item.id === model.id ? {...item, dimensions} : item),
      }));
      setStatus(dimensions ? {label:"Connection works · {count} dimensions", values:{count:dimensions}} : {label:"Connection works"});
    } catch (error) {
      if (!controller.signal.aborted) setStatus({label:error.message, values:error.values, failed:true});
    } finally {
      if (inFlight.current.get(model.id) === controller) inFlight.current.delete(model.id);
    }
  }

  const connection = config.connections.find(item => item.id === editor?.connectionId);
  return <div className="ai-settings">
    <div className="ai-heading">
      <h3>{t("API connections")}</h3>
      <button className="btn primary" onClick={() => {setConfirm(null); setEditor({kind:"connection"});}}><Plus size={16}/>{t("Add connection")}</button>
    </div>
    <p className="ai-help">{t("Use a cloud provider, a local service or an OpenAI-compatible gateway. Browser access must be allowed by the service.")}</p>
    {editor?.kind === "connection" && <ConnectionForm key={connection?.id || "new"} connection={connection}
      hasKey={Boolean(keys[connection?.id])} close={() => setEditor(null)} save={(record, key) => {
        resetTests(config.models.filter(item => item.connectionId === record.id).map(item => item.id));
        updateConfig(previous => ({...previous, connections:upsertRecord(previous.connections, record)}));
        if (key !== undefined) setKey(record.id, key);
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
            <button className="btn danger" onClick={() => {
              const ids = models.map(model => model.id);
              resetTests(ids);
              updateConfig(previous => ({...removeModels(previous, ids), connections:previous.connections.filter(entry => entry.id !== item.id)}));
              setKey(item.id, "");
              setEditor(null);
              setConfirm(null);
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
          {tests[model.id] && <p role={tests[model.id].failed ? "alert" : "status"}>{t(tests[model.id].label,tests[model.id].values)}</p>}
          {confirm?.kind === "model" && confirm.id === model.id && <div className="ai-confirm">
            <p>{t("Remove this model? Any default using it will be cleared.")}</p>
            <div className="ai-actions"><button className="btn" onClick={() => setConfirm(null)}>{t("Cancel")}</button>
              <button className="btn danger" onClick={() => {
                resetTests([model.id]);
                updateConfig(previous => removeModels(previous, [model.id]));
                setEditor(null);
                setConfirm(null);
              }}>{t("Remove model")}</button></div>
          </div>}
        </div>)}
        {editor?.kind === "model" && editor.connectionId === item.id
          ? <ModelForm key={editor.modelId || "new"} config={config} connection={item} model={models.find(model => model.id === editor.modelId)}
              close={() => setEditor(null)} save={model => {
                resetTests([model.id]);
                updateConfig(previous => ({...previous, models:upsertRecord(previous.models, model)}));
                setEditor(null);
              }}/>
          : <button className="setting-button" onClick={() => {setConfirm(null); setEditor({kind:"model",connectionId:item.id});}}><Plus size={15}/>{t("Add model")}</button>}
      </section>;
    })}
  </div>;
}
