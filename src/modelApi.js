import {normalizeBaseUrl, protocolPurposes} from "./modelSettings.js";

const authHeaders = {bearer:"Authorization", "api-key":"api-key", "x-api-key":"x-api-key", "x-goog-api-key":"x-goog-api-key"};

export function modelRequest(connection, model, secret, input) {
  if (!protocolPurposes[connection.protocol]?.includes(model.purpose)) {
    throw new Error("This API format does not support the selected model type.");
  }
  if (connection.auth !== "none" && !secret) throw new Error("Enter the API key for this connection.");
  let base = normalizeBaseUrl(connection.baseUrl);
  const headers = {"Content-Type":"application/json"};
  if (authHeaders[connection.auth]) headers[authHeaders[connection.auth]] = connection.auth === "bearer" ? "Bearer " + secret : secret;

  const chat = model.purpose === "chat";
  const modelName = model.modelName;
  let path;
  let body;
  switch (connection.protocol) {
    case "ollama":
      base = base.replace(/\/api$/, "");
      path = chat ? "/api/chat" : "/api/embed";
      body = chat ? {model:modelName, messages:input, stream:false} : {model:modelName, input};
      break;
    case "anthropic": {
      headers["anthropic-version"] = "2023-06-01";
      if (new URL(base).hostname === "api.anthropic.com") headers["anthropic-dangerous-direct-browser-access"] = "true";
      const system = input.filter(message => message.role === "system").map(message => message.content).join("\n\n");
      path = "/messages";
      body = {model:modelName, messages:input.filter(message => message.role !== "system"), max_tokens:2048, ...(system && {system})};
      break;
    }
    case "gemini": {
      const name = encodeURIComponent(modelName.replace(/^models\//, ""));
      path = "/models/" + name + (chat ? ":generateContent" : ":embedContent");
      if (chat) {
        const system = input.filter(message => message.role === "system").map(message => ({text:message.content}));
        const contents = input.filter(message => message.role !== "system").map(message => ({
          role:message.role === "assistant" ? "model" : "user", parts:[{text:message.content}],
        }));
        body = {contents, ...(system.length && {systemInstruction:{parts:system}})};
      } else body = {model:"models/" + modelName.replace(/^models\//, ""), content:{parts:[{text:input}]}};
      break;
    }
    default:
      if (chat) {
        path = "/chat/completions";
        body = {model:modelName, messages:input, stream:false};
      } else if (model.purpose === "embedding") {
        path = "/embeddings";
        body = {model:modelName, input};
      } else {
        path = "/rerank";
        body = {model:modelName, ...input};
      }
  }
  return {url:base + path, headers, body};
}

function unpack(protocol, purpose, data) {
  const join = blocks => Array.isArray(blocks) ? blocks.map(block => block?.text || "").join("") : "";
  if (purpose === "chat") {
    const text = protocol === "ollama" ? data?.message?.content :
      protocol === "anthropic" ? join(data?.content) :
      protocol === "gemini" ? join(data?.candidates?.[0]?.content?.parts) :
      data?.choices?.[0]?.message?.content;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  if (purpose === "embedding") {
    const vector = protocol === "ollama" ? data?.embeddings?.[0] :
      protocol === "gemini" ? data?.embedding?.values : data?.data?.[0]?.embedding;
    if (Array.isArray(vector) && vector.length && vector.every(Number.isFinite)) return vector;
  }
  if (purpose === "rerank" && Array.isArray(data?.results) && data.results.length) return data.results;
  throw new Error("The API returned an unexpected or empty result.");
}

export async function invokeModel(connection, model, secret, input, {signal, fetcher = fetch} = {}) {
  const request = modelRequest(connection, model, secret, input);
  const timeout = AbortSignal.timeout(60000);
  let response;
  try {
    response = await fetcher(request.url, {
      method:"POST", headers:request.headers, body:JSON.stringify(request.body),
      credentials:"omit", redirect:"error", signal:signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new ModelHTTPError(response.status);
    return unpack(connection.protocol, model.purpose, await response.json());
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new Error("The model request timed out.");
    if (error instanceof ModelHTTPError) throw error;
    if (error instanceof SyntaxError) throw new Error("The API returned an unexpected or empty result.");
    if (error instanceof TypeError) throw new Error("Cannot reach this API. Check the address, local service and browser CORS permissions.");
    throw error;
  }
}

export class ModelHTTPError extends Error {
  constructor(status) {
    super("The API rejected the request (HTTP {status}).");
    this.status = status;
    if (status === 401 || status === 403) this.message = "The API denied access (HTTP {status}). Check the key and permissions.";
    if (status === 404) this.message = "The API or model was not found (HTTP {status}). Check the base URL and model ID.";
  }
}

export function testModel(connection, model, secret, signal) {
  let input;
  switch (model.purpose) {
    case "chat": input = [{role:"user",content:"Reply with the single word OK."}]; break;
    case "embedding": input = "Connectivity test."; break;
    default: input = {query:"What is a thread?", documents:["A thread is a unit of execution.","This is a recipe."]};
  }
  return invokeModel(connection, model, secret, input, {signal});
}
