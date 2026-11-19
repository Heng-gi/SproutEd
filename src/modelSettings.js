export const providerPresets = {
  custom: {label:"OpenAI-compatible (custom)", protocol:"openai", auth:"none", baseUrl:""},
  openai: {label:"OpenAI", protocol:"openai", auth:"bearer", baseUrl:"https://api.openai.com/v1"},
  ollama: {label:"Ollama", protocol:"ollama", auth:"none", baseUrl:"http://localhost:11434"},
  lmstudio: {label:"LM Studio", protocol:"openai", auth:"none", baseUrl:"http://localhost:1234/v1"},
  vllm: {label:"vLLM / LocalAI", protocol:"openai", auth:"none", baseUrl:"http://localhost:8000/v1"},
  litellm: {label:"LiteLLM Gateway", protocol:"openai", auth:"bearer", baseUrl:"http://localhost:4000"},
  deepseek: {label:"DeepSeek", protocol:"openai", auth:"bearer", baseUrl:"https://api.deepseek.com/v1"},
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

export const defaultRetrieval = {
  enabled:false, embeddingModelId:null, rerankModelId:null, mode:"vector",
  topK:50, topN:5, minScore:0.25, vectorWeight:0.7,
};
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
    mode: draft.mode === "hybrid" ? "hybrid" : "vector",
    topK, topN, minScore:number(draft.minScore, 0, 1), vectorWeight:number(draft.vectorWeight, 0, 1),
  };
}
