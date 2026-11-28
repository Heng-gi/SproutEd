import {invokeModel, listServiceModels, ModelHTTPError, testModel} from "../src/modelApi.js";
import {defaultRetrieval, protocolPurposes, retrievalMode, validateRetrieval} from "../src/modelSettings.js";
import {checkApiKey, modelEndpoint} from "./ai-settings.mjs";
import {createModelFetcher} from "./model-network.mjs";
import {addCourseContext, retrieveCourse} from "./retrieval.mjs";
import {ApiError, requireValue, validKey} from "./values.mjs";

export function createAI(pool, {fetcher, savedKey} = {}) {
  const activeRetrieval = new Set();

  async function target(user, input, purpose) {
    const {connection, model, key} = input || {};
    const entry = modelEndpoint(connection);
    if (key != null) checkApiKey(key);
    const secret = key || await savedKey?.(user, connection.id, entry);
    if (!purpose) return {connection:entry, key:secret};
    requireValue(protocolPurposes[entry.protocol].includes(purpose) && model?.purpose === purpose &&
      typeof model.modelName === "string" && model.modelName.trim() && model.modelName.length <= 300,
      "Check that the model ID supports the selected model type.");
    return {connection:entry, model:{purpose, modelName:model.modelName.trim()}, key:secret};
  }

  return async function runAI(action, user, body, signal, allowPrivate = false) {
    signal = AbortSignal.any([signal, AbortSignal.timeout(180000)]);
    const options = {fetcher:fetcher || createModelFetcher(allowPrivate), signal};
    try {
      if (action === "models") {
        const {connection, key} = await target(user, body);
        requireValue(connection.protocol === "openai", "This connection does not support listing models.");
        return {result:await listServiceModels(connection, key, options)};
      }
      if (action === "test") {
        requireValue(["chat", "embedding", "rerank"].includes(body.model?.purpose), "Choose a model type.");
        const {connection, model, key} = await target(user, body, body.model.purpose);
        const result = await testModel(connection, model, key, signal, options.fetcher);
        return {result:model.purpose === "embedding" ? {dimensions:result.length} : true};
      }
      const {connection, model, key} = await target(user, body, "chat");
      let messages = body.messages;
      requireValue(Array.isArray(messages) && messages.length > 0 && messages.length <= 100 &&
        messages.every(row => ["user", "assistant", "system"].includes(row?.role) &&
          typeof row.content === "string" && row.content.length <= 150000) && messages.at(-1).role === "user",
        "The conversation request is invalid or too large.");
      messages = messages.map(({role, content}) => ({role, content}));
      if (body.retrieval) {
        const {courseId, query, embedding, rerank, policy} = body.retrieval;
        requireValue(validKey(courseId) && typeof query === "string" && query.trim() && query.length <= 4000,
          "Check the course and question for retrieval.");
        const models = {};
        const mode = retrievalMode(policy?.mode);
        if (mode === "hybrid") {
          requireValue(embedding, "Choose an embedding model to use hybrid retrieval.");
          models.embedding = await target(user, embedding, "embedding");
          requireValue(models.embedding.connection.auth === "none" || models.embedding.key?.trim(),
            "Enter the embedding model API key to use hybrid retrieval.");
        }
        if (rerank) {
          models.rerank = await target(user, rerank, "rerank");
          requireValue(models.rerank.connection.auth === "none" || models.rerank.key?.trim(),
            "Enter the reranking model API key or remove the default reranking model.");
        }
        const settings = validateRetrieval({models:[]}, {...defaultRetrieval, ...policy, mode, enabled:false});
        const job = user + ":" + courseId;
        if (activeRetrieval.has(job)) throw new ApiError(409, "A retrieval request is already running for this course.");
        activeRetrieval.add(job);
        try {
          const passages = await retrieveCourse(pool, user, courseId, query.trim(), settings, models, options);
          messages = addCourseContext(messages, passages);
        } finally {
          activeRetrieval.delete(job);
        }
      }
      signal.throwIfAborted();
      return {result:await invokeModel(connection, model, key, messages, options)};
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof ModelHTTPError) {
        const issue = new ApiError(422, error.message);
        issue.values = error.values;
        throw issue;
      }
      if (error.name === "TimeoutError") throw new ApiError(504, "The model request timed out.");
      if (error.message === "Cannot reach this API. Check the address, local service and browser CORS permissions.")
        throw new ApiError(502, "The backend could not reach the model provider. Check the API URL and server network.");
      if (error.name === "AbortError" || error.code) throw error;
      throw new ApiError(422, error.message);
    }
  };
}
