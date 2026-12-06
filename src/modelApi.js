import {normalizeBaseUrl, protocolPurposes} from "./modelSettings.js";

const authHeaders = {bearer:"Authorization", "api-key":"api-key", "x-api-key":"x-api-key", "x-goog-api-key":"x-goog-api-key"};

function requestHeaders(auth, secret) {
  const headers = {"Content-Type":"application/json"};
  if (auth === "none") return headers;
  if (!Object.hasOwn(authHeaders, auth)) throw new Error("Choose an authentication method in connection settings.");
  let token = (secret || "").trim();
  if (auth === "bearer") token = token.replace(/^(?:Authorization:\s*)?Bearer(?:\s+|$)/i, "").trim();
  if (!token) throw new Error("Enter the API key for this connection.");
  if (/\s/.test(token)) throw new Error("Paste only the API key, without spaces or line breaks.");
  headers[authHeaders[auth]] = auth === "bearer" ? "Bearer " + token : token;
  return headers;
}

const IMAGE_DATA_URL_RE = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

export function parseImageDataUrl(url) {
  if (typeof url !== "string") return null;
  const m = IMAGE_DATA_URL_RE.exec(url.trim());
  if (!m) return null;
  const mime = m[1] === "image/jpg" ? "image/jpeg" : m[1];
  return {mime, data: m[2], url: `data:${mime};base64,${m[2]}`};
}

/**
 * Returns false for well-known text-only models (such as deepseek-chat / deepseek-reasoner)
 * to avoid wasted 400 round-trips. Vision-capable and unknown models return true and are
 * additionally protected by automatic text+OCR retry on HTTP 400/415/422.
 */
export function supportsVisionInput(protocol, modelName = "") {
  const id = String(modelName || "").toLowerCase();
  if (protocol === "anthropic" || protocol === "gemini") return true;
  if (/(?:vision|vl|omni|llava|pixtral|minicpm-v|glm-4v|gpt-4o|gpt-4\.1|gpt-4\.5|gpt-5|claude-3|claude-4|gemini|grok-2-vision|grok-3|grok-4|kimi-latest)/i.test(id)) {
    return true;
  }
  if (/(?:deepseek-(?:chat|reasoner|r1|v3|coder)|o1-mini|o3-mini|gpt-3\.5|qwen-(?:turbo|plus|max|long)|moonshot-v1|glm-4-(?:flash|air|plus))/i.test(id)) {
    return false;
  }
  return true;
}

function validMessageImages(message) {
  if (!Array.isArray(message?.images) || !message.images.length) return [];
  return message.images.map(parseImageDataUrl).filter(Boolean).slice(0, 4);
}

export function modelRequest(connection, model, secret, input, {includeImages = true} = {}) {
  if (!protocolPurposes[connection.protocol]?.includes(model.purpose)) {
    throw new Error("This API format does not support the selected model type.");
  }
  let base = normalizeBaseUrl(connection.baseUrl);
  const headers = requestHeaders(connection.auth, secret);

  const chat = model.purpose === "chat";
  const modelName = model.modelName;
  const useVision = chat && includeImages && supportsVisionInput(connection.protocol, modelName);
  let path;
  let body;
  switch (connection.protocol) {
    case "ollama":
      base = base.replace(/\/api$/, "");
      path = chat ? "/api/chat" : "/api/embed";
      body = chat
        ? {
            model: modelName,
            messages: input.map(message => {
              const imgs = useVision ? validMessageImages(message) : [];
              return {role: message.role, content: message.content, ...(imgs.length && {images: imgs.map(i => i.data)})};
            }),
            stream: false,
          }
        : {model: modelName, input};
      break;
    case "anthropic": {
      headers["anthropic-version"] = "2023-06-01";
      if (new URL(base).hostname === "api.anthropic.com") headers["anthropic-dangerous-direct-browser-access"] = "true";
      const system = input.filter(message => message.role === "system").map(message => message.content).join("\n\n");
      path = "/messages";
      body = {
        model: modelName,
        messages: input.filter(message => message.role !== "system").map(message => {
          const imgs = useVision ? validMessageImages(message) : [];
          if (!imgs.length) return {role: message.role, content: message.content};
          return {
            role: message.role,
            content: [
              ...imgs.map(img => ({type: "image", source: {type: "base64", media_type: img.mime, data: img.data}})),
              {type: "text", text: message.content},
            ],
          };
        }),
        max_tokens: 2048,
        ...(system && {system}),
      };
      break;
    }
    case "gemini": {
      const name = encodeURIComponent(modelName.replace(/^models\//, ""));
      path = "/models/" + name + (chat ? ":generateContent" : ":embedContent");
      if (chat) {
        const system = input.filter(message => message.role === "system").map(message => ({text: message.content}));
        const contents = input.filter(message => message.role !== "system").map(message => {
          const imgs = useVision ? validMessageImages(message) : [];
          return {
            role: message.role === "assistant" ? "model" : "user",
            parts: [
              {text: message.content},
              ...imgs.map(img => ({inlineData: {mimeType: img.mime, data: img.data}})),
            ],
          };
        });
        body = {contents, ...(system.length && {systemInstruction: {parts: system}})};
      } else body = {model: "models/" + modelName.replace(/^models\//, ""), content: {parts: [{text: input}]}};
      break;
    }
    default:
      if (chat) {
        path = "/chat/completions";
        body = {
          model: modelName,
          messages: input.map(message => {
            const imgs = useVision ? validMessageImages(message) : [];
            if (!imgs.length) return {role: message.role, content: message.content};
            return {
              role: message.role,
              content: [
                {type: "text", text: message.content},
                ...imgs.map(img => ({type: "image_url", image_url: {url: img.url}})),
              ],
            };
          }),
          stream: false,
        };
      } else if (model.purpose === "embedding") {
        path = "/embeddings";
        body = {model: modelName, input};
      } else {
        path = "/rerank";
        body = {model: modelName, ...input};
      }
  }
  return {url: base + path, headers, body};
}

function unpack(protocol, purpose, data, batchSize) {
  const join = blocks => Array.isArray(blocks) ? blocks.map(block => block?.text || "").join("") : "";
  if (purpose === "chat") {
    const text = protocol === "ollama" ? data?.message?.content :
      protocol === "anthropic" ? join(data?.content) :
      protocol === "gemini" ? join(data?.candidates?.[0]?.content?.parts) :
      data?.choices?.[0]?.message?.content;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  if (purpose === "embedding") {
    if (batchSize) {
      const vectors = protocol === "ollama" ? data?.embeddings :
        Array.isArray(data?.data) && data.data.length === batchSize &&
          data.data.every(row => Number.isInteger(row?.index) && row.index >= 0 && row.index < batchSize) &&
          new Set(data.data.map(row => row.index)).size === batchSize
          ? [...data.data].sort((a, b) => a.index - b.index).map(row => row.embedding) : null;
      if (Array.isArray(vectors) && vectors.length === batchSize && vectors.every(validVector)) return vectors;
      throw new Error("The API returned an unexpected or empty result.");
    }
    const vector = protocol === "ollama" ? data?.embeddings?.[0] :
      protocol === "gemini" ? data?.embedding?.values : data?.data?.[0]?.embedding;
    if (validVector(vector)) return vector;
  }
  if (purpose === "rerank" && Array.isArray(data?.results) && data.results.length &&
      data.results.every(row => Number.isInteger(row?.index) && row.index >= 0 && Number.isFinite(row.relevance_score ?? row.score))) {
    return data.results;
  }
  throw new Error("The API returned an unexpected or empty result.");
}

function validVector(vector) {
  return Array.isArray(vector) && vector.length && vector.every(Number.isFinite);
}

async function fetchModelJSON(url, options, connection, {signal, fetcher = fetch} = {}) {
  const timeout = AbortSignal.timeout(60000);
  let response;
  try {
    response = await fetcher(url, {
      ...options,
      credentials:"omit", redirect:"error", signal:signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new ModelHTTPError(response.status, connection);
    return await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new Error("The model request timed out.");
    if (error instanceof ModelHTTPError) throw error;
    if (error instanceof SyntaxError) throw new Error("The API returned an unexpected or empty result.");
    if (error instanceof TypeError) throw new Error("Cannot reach this API. Check the address, local service and browser CORS permissions.");
    throw error;
  }
}

export async function invokeModel(connection, model, secret, input, options) {
  const hasImages = model.purpose === "chat" && Array.isArray(input) &&
    input.some(message => validMessageImages(message).length > 0);
  const tryVision = hasImages && supportsVisionInput(connection.protocol, model.modelName);
  const send = async (includeImages) => {
    const {url, headers, body} = modelRequest(connection, model, secret, input, {includeImages});
    const data = await fetchModelJSON(url, {method:"POST", headers, body:JSON.stringify(body)}, connection, options);
    return unpack(connection.protocol, model.purpose, data, model.purpose === "embedding" && Array.isArray(input) ? input.length : 0);
  };
  if (!tryVision) return send(false);
  try {
    return await send(true);
  } catch (error) {
    // Graceful automatic fallback to text + OCR when an unrecognized model rejects multimodal image parts
    if (error instanceof ModelHTTPError && [400, 415, 422].includes(error.status)) {
      return send(false);
    }
    throw error;
  }
}

function catalogPurpose(text) {
  if (/rerank/i.test(text)) return "rerank";
  if (/embed|feature-extraction|bge[-/](?:m3|large|base|small)|e5[-/]/i.test(text)) return "embedding";
  if (/chat|instruct|\bllm\b/i.test(text)) return "chat";
  return null;
}

export async function listServiceModels(connection, secret, options) {
  const url = normalizeBaseUrl(connection.baseUrl) + "/models";
  let data;
  try {
    data = await fetchModelJSON(url, {method:"GET", headers:requestHeaders(connection.auth, secret)}, connection, options);
  } catch (err) {
    if (err.status === 404 || err.status === 405)
      throw new Error("Check the service address, or enter the model IDs below.");
    throw err;
  }
  const models = new Map();
  for (const item of Array.isArray(data?.data) ? data.data : []) {
    if (typeof item?.id !== "string" || !item.id.trim() || models.has(item.id)) continue;
    // A gateway may publish its task; many compatible lists contain only an ID.
    const purpose = catalogPurpose([item.sub_type, item.task, item.type, item.pipeline_tag].join(" ")) || catalogPurpose(item.id);
    models.set(item.id, {modelName:item.id, purpose});
  }
  if (!models.size) throw new Error("This service did not return a model list. Enter the model IDs below.");
  return [...models.values()];
}

export class ModelHTTPError extends Error {
  constructor(status, connection) {
    super("The API rejected the request (HTTP {status}).");
    this.status = status;
    this.values = {status, host:new URL(connection.baseUrl).host};
    if (status === 400 || status === 422) this.message = "The API could not accept this request (HTTP {status}). Check that the model ID supports this type of request.";
    if (status === 401) this.message = connection.auth === "none"
      ? "{host} requires an API key (401). Enter a key issued by this service."
      : "{host} rejected the API key (401). Use a key issued by this service and check the authentication method.";
    if (status === 403) this.message = "{host} denied access (403). Check your key’s permissions for this service.";
    if (status === 404) this.message = "The API or model was not found (HTTP {status}). Check the base URL and model ID.";
    if (status === 429) this.message = "The provider rate limit or quota was reached (429). Check your usage and try again.";
  }
}

export function testModel(connection, model, secret, signal, fetcher) {
  let input;
  switch (model.purpose) {
    case "chat": input = [{role:"user",content:"Reply with the single word OK."}]; break;
    case "embedding": input = "Connectivity test."; break;
    default: input = {query:"What is a thread?", documents:["A thread is a unit of execution.","This is a recipe."]};
  }
  return invokeModel(connection, model, secret, input, {signal, fetcher});
}
