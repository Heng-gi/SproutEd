export const providerPresets = {
  custom: {label:"OpenAI-compatible (custom)", protocol:"openai", auth:"bearer", baseUrl:""},
  openai: {label:"OpenAI", protocol:"openai", auth:"bearer", baseUrl:"https://api.openai.com/v1"},
  siliconflow: {label:"SiliconFlow", protocol:"openai", auth:"bearer", baseUrl:"https://api.siliconflow.cn/v1"},
  ollama: {label:"Ollama", protocol:"ollama", auth:"none", baseUrl:"http://localhost:11434"},
  lmstudio: {label:"LM Studio", protocol:"openai", auth:"none", baseUrl:"http://localhost:1234/v1"},
  vllm: {label:"vLLM / LocalAI", protocol:"openai", auth:"none", baseUrl:"http://localhost:8000/v1"},
  litellm: {label:"LiteLLM Gateway", protocol:"openai", auth:"bearer", baseUrl:"http://localhost:4000"},
  deepseek: {label:"DeepSeek", protocol:"openai", auth:"bearer", baseUrl:"https://api.deepseek.com"},
  dashscope: {label:"Qwen / DashScope", protocol:"openai", auth:"bearer", baseUrl:"https://dashscope.aliyuncs.com/compatible-mode/v1"},
  openrouter: {label:"OpenRouter", protocol:"openai", auth:"bearer", baseUrl:"https://openrouter.ai/api/v1"},
  azure: {label:"Azure OpenAI", protocol:"openai", auth:"api-key", baseUrl:""},
  anthropic: {label:"Anthropic Messages", protocol:"anthropic", auth:"x-api-key", baseUrl:"https://api.anthropic.com/v1"},
  gemini: {label:"Gemini API", protocol:"gemini", auth:"x-goog-api-key", baseUrl:"https://generativelanguage.googleapis.com/v1beta"},
};

export const protocolPurposes = {
  openai:["chat","embedding","rerank"], ollama:["chat","embedding"],
  anthropic:["chat"], gemini:["chat","embedding"],
};
export const purposeLabels = {chat:"Chat model", embedding:"Embedding model", rerank:"Reranking model"};

const modelPresets = {
  siliconflow: {
    chat: [["deepseek-ai/DeepSeek-V4-Flash", "DeepSeek V4 Flash"]],
    embedding: [["BAAI/bge-large-zh-v1.5", "BGE Large (zh)"], ["Qwen/Qwen3-Embedding-0.6B", "Qwen3 Embedding 0.6B"]],
    rerank: [["BAAI/bge-reranker-v2-m3", "BGE Reranker v2 M3"], ["Qwen/Qwen3-Reranker-0.6B", "Qwen3 Reranker 0.6B"]],
  },
  deepseek: {chat: [["deepseek-flash", "Flash"], ["deepseek-v4-pro", "Pro"]]},
  openai: {
    chat: [["gpt-4.1-mini", "GPT-4.1 mini"], ["gpt-4.1", "GPT-4.1"]],
    embedding: [["text-embedding-3-small", "Text Embedding 3 Small"], ["text-embedding-3-large", "Text Embedding 3 Large"]],
  },
};

function officialProvider(connection) {
  return Object.keys(modelPresets).find(id => {
    const preset = providerPresets[id];
    const base = connection.baseUrl.replace(/\/+$/, "");
    return connection.auth === preset.auth && connection.protocol === preset.protocol &&
      (base === preset.baseUrl || (id === "deepseek" && base === preset.baseUrl + "/v1"));
  });
}

export function supportedPurposes(connection) {
  const presets = modelPresets[officialProvider(connection)];
  return presets ? Object.keys(presets) : protocolPurposes[connection.protocol] || [];
}

export function modelSources(config) {
  function source(connection, key) {
    const provider = officialProvider(connection);
    const choices = {};
    for (const purpose of supportedPurposes(connection)) {
      const saved = config.models.filter(model => model.connectionId === connection.id && model.purpose === purpose);
      const presets = (modelPresets[provider]?.[purpose] || []).map(([modelName, label]) => ({modelName, label}));
      choices[purpose] = [...saved, ...presets.filter(p => !saved.some(m => m.modelName === p.modelName))];
    }
    return {key, connection, provider, choices};
  }
  const sources = config.connections.map(connection => source(connection, connection.id));
  for (const provider of Object.keys(providerPresets)) {
    if (provider === "custom" || sources.some(item => {
      return (Object.hasOwn(modelPresets, provider) ? item.provider : item.connection.provider) === provider;
    })) continue;
    const {label:name, baseUrl, protocol, auth} = providerPresets[provider];
    sources.push(source({provider, name, baseUrl, protocol, auth}, "new-" + provider));
  }
  sources.push(source({...providerPresets.custom, provider:"custom", name:""}, "new-custom"));
  return sources;
}

export function selectedModel(config, purpose) {
  const id = purpose === "chat" ? config.chatModelId : config.retrieval?.[purpose + "ModelId"];
  return config.models.find(model => model.id === id && model.purpose === purpose);
}

// A missing purpose keeps its current default. A null selection explicitly clears it.
export function applyModelSetup(config, connection, selected) {
  let models = config.models;
  let chatModelId = config.chatModelId;
  const retrieval = {...defaultRetrieval, ...config.retrieval};
  for (const [purpose, model] of Object.entries(selected)) {
    if (model) models = upsertRecord(models, model);
    const id = model?.id || null;
    if (purpose === "chat") chatModelId = id;
    else retrieval[purpose + "ModelId"] = id;
  }
  if (!retrieval.embeddingModelId) retrieval.enabled = false;
  return {...config, connections:upsertRecord(config.connections, connection), models, chatModelId, retrieval};
}

export const defaultRetrieval = {
  enabled:false, embeddingModelId:null, rerankModelId:null, mode:"keyword",
  topK:50, topN:5, minScore:0.25, vectorWeight:0.7,
};
export const retrievalMode = value => value === "hybrid" ? "hybrid" : "keyword";
export const emptyAI = {connections:[], models:[], chatModelId:null, retrieval:defaultRetrieval};

export function normalizeBaseUrl(value) {
  let url;
  try { url = new URL(value.trim()); }
  catch { throw new Error("Enter a valid HTTP or HTTPS base URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("Use a base URL without credentials, query parameters or fragments.");
  }
  return url.origin + url.pathname.replace(/\/+$/, "");
}

export function normalizeCustomModelBaseUrl(value) {
  const text = value.trim();
  if (!text) throw new Error("Enter a valid HTTP or HTTPS base URL.");
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(text);
  const base = normalizeBaseUrl(hasScheme ? text : "https://" + text);
  const url = new URL(base);
  const localName = /^(?:localhost\.?|.+\.local\.?)$/i.test(url.hostname);
  const localIPv4 = /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)\d+(?:\.\d+)*$/.test(url.hostname);
  const localIPv6 = /^\[(?:::1|f[cd][\da-f]{2}:.*)\]$/i.test(url.hostname);
  if (!hasScheme && (localName || localIPv4 || localIPv6)) url.protocol = "http:";
  const path = url.pathname.replace(/\/+$/, "");
  return url.origin + (path ? path.replace(/\/(?:chat\/completions|embeddings|rerank|models)$/i, "") : "/v1");
}

export function upsertRecord(records, entry) {
  return records.some(record => record.id === entry.id)
    ? records.map(record => record.id === entry.id ? entry : record)
    : [...records, entry];
}

export function removeModels(config, ids) {
  const removed = new Set(ids);
  const retrieval = {...config.retrieval};
  if (removed.has(retrieval.embeddingModelId)) {
    retrieval.embeddingModelId = null;
    retrieval.enabled = false;
  }
  if (removed.has(retrieval.rerankModelId)) retrieval.rerankModelId = null;
  return {
    ...config, models:config.models.filter(model => !removed.has(model.id)),
    chatModelId:removed.has(config.chatModelId) ? null : config.chatModelId, retrieval,
  };
}

export function validateRetrieval(config, draft) {
  const available = (id, purpose) => config.models.some(model => model.id === id && model.purpose === purpose);
  if (draft.enabled && !available(draft.embeddingModelId, "embedding")) {
    throw new Error("Select an embedding model to enable RAG.");
  }
  const number = (value, min, max, integer = false) => {
    const parsed = Number(value);
    if (value === "" || !Number.isFinite(parsed) || parsed < min || parsed > max || (integer && !Number.isInteger(parsed))) {
      throw new Error("Check the allowed ranges for retrieval settings.");
    }
    return parsed;
  };
  const topK = number(draft.topK, 1, 1000, true);
  const topN = number(draft.topN, 1, 100, true);
  if (topN > topK) throw new Error("Top N cannot exceed Top K.");
  return {
    enabled: draft.enabled,
    embeddingModelId: available(draft.embeddingModelId,"embedding") ? draft.embeddingModelId : null,
    rerankModelId: available(draft.rerankModelId,"rerank") ? draft.rerankModelId : null,
    mode: retrievalMode(draft.mode),
    topK, topN, minScore:number(draft.minScore, 0, 1), vectorWeight:number(draft.vectorWeight, 0, 1),
  };
}
