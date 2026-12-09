import type { DatabasePool } from "./database-types.ts";
import type { JsonObject } from "./api-contracts.ts";
import type { ModelEndpoint, ModelMessage, ModelPurpose, ModelTarget } from "./model-types.ts";
import type { ModelFetcher } from "./model-network.ts";

import {invokeModel, listServiceModels, ModelHTTPError, testModel} from "../src/modelApi.js";
import {defaultRetrieval, protocolPurposes, retrievalMode, validateRetrieval} from "../src/modelSettings.js";
import {checkApiKey, modelEndpoint} from "./ai-settings.ts";
import {createModelFetcher} from "./model-network.ts";
import {addCourseContext, retrieveCourse} from "./retrieval.ts";
import {queryTreeMemory} from "./treemem-store.ts";
import {ApiError, errorCode, requireValue, validKey} from "./values.ts";

type AIOptions = {fetcher?: ModelFetcher; savedKey?: (user: string, id: unknown, endpoint: ModelEndpoint) => Promise<string | undefined>};

export function createAI(pool: DatabasePool, {fetcher, savedKey}: AIOptions = {}) {
  const activeRetrieval = new Set();

  async function serviceTarget(user: string, input: JsonObject) {
    const {connection, key} = input;
    const entry = modelEndpoint(connection);
    if (key != null) checkApiKey(key);
    const secret = key || await savedKey?.(user, (connection as JsonObject).id, entry);
    return {connection:entry, key:secret};
  }

  async function target(user: string, input: unknown, purpose: ModelPurpose): Promise<ModelTarget> {
    const body = (input || {}) as JsonObject;
    const service = await serviceTarget(user, body);
    const model = body.model as JsonObject | undefined;
    requireValue(protocolPurposes[service.connection.protocol].includes(purpose) && model?.purpose === purpose &&
      typeof model.modelName === "string" && model.modelName.trim() && model.modelName.length <= 300,
      "Check that the model ID supports the selected model type.");
    return {...service, model:{purpose, modelName:model.modelName.trim()}};
  }

  return async function runAI(action: string | undefined, user: string, body: JsonObject, signal: AbortSignal, allowPrivate = false) {
    signal = AbortSignal.any([signal, AbortSignal.timeout(180000)]);
    const options = {fetcher:fetcher || createModelFetcher(allowPrivate), signal};
    try {
      if (action === "models") {
        const {connection, key} = await serviceTarget(user, body);
        requireValue(connection.protocol === "openai", "This connection does not support listing models.");
        return {result:await listServiceModels(connection, key, options)};
      }
      if (action === "test") {
        const purpose = (body.model as JsonObject | undefined)?.purpose;
        requireValue(purpose === "chat" || purpose === "embedding" || purpose === "rerank", "Choose a model type.");
        const {connection, model, key} = await target(user, body, purpose);
        const result = await testModel(connection, model, key, signal, options.fetcher);
        return {result:model.purpose === "embedding" ? {dimensions:(result as number[]).length} : true};
      }
      const {connection, model, key} = await target(user, body, "chat");
      const raw = body.messages;
      const validImageUrl = (v: unknown) => typeof v === "string" &&
        v.length <= 320000 && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v);
      requireValue(Array.isArray(raw) && raw.length > 0 && raw.length <= 100 &&
        raw.every(row => ["user", "assistant", "system"].includes(row?.role) &&
          typeof row.content === "string" && row.content.length <= 150000 &&
          (row.images === undefined || (Array.isArray(row.images) && row.images.length <= 4 && row.images.every(validImageUrl)))) &&
        raw.at(-1).role === "user",
        "The conversation request is invalid or too large.");
      let messages: ModelMessage[] = raw.map(({role, content, images}) => ({
        role, content, ...(Array.isArray(images) && images.length && {images}),
      }));
      if (body.retrieval) {
        const {courseId, scope, query, embedding, rerank, policy, documents} = body.retrieval as JsonObject;
        const workspace = scope === "workspace" && courseId === undefined;
        requireValue((workspace || validKey(courseId)) && typeof query === "string" && query.trim() && query.length <= 4000,
          "Check the course and question for retrieval.");
        requireValue(documents === undefined || Array.isArray(documents) && documents.length <= 100 && documents.every(validKey),
          "Check the document retrieval scope.");
        const models: {embedding?: ModelTarget; rerank?: ModelTarget} = {};
        const retrievalPolicy = policy as JsonObject | undefined;
        const mode = retrievalMode(retrievalPolicy?.mode);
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
        const settings = validateRetrieval({models:[]}, {...defaultRetrieval, ...retrievalPolicy, mode, enabled:false});
        const job = JSON.stringify([user,workspace ? null : courseId]);
        if (activeRetrieval.has(job)) throw new ApiError(409, "A retrieval request is already running for this course.");
        activeRetrieval.add(job);
        try {
          const passages = await retrieveCourse(pool, user, workspace ? null : courseId as string, query.trim(), settings, models, options, documents);
          messages = addCourseContext(messages, passages);
        } finally {
          activeRetrieval.delete(job);
        }
      }
      if (body.treeMemory && typeof body.treeMemory === "object") {
        const tm = body.treeMemory as JsonObject;
        const asParent = !validKey(tm.conversationId) && validKey(tm.parentId);
        const targetId = validKey(tm.conversationId)
          ? (tm.conversationId as string)
          : (asParent ? (tm.parentId as string) : null);
        if (targetId) {
          const tmQuery = typeof tm.query === "string" ? tm.query.slice(0, 2000) : String(messages.at(-1)?.content || "").slice(0, 2000);
          const rawBudget = Number(tm.tokenBudget ?? 1200);
          const tokenBudget = Number.isFinite(rawBudget) ? Math.min(4000, Math.max(200, Math.round(rawBudget))) : 1200;
          const packed = await queryTreeMemory(pool, user, targetId, tmQuery, {
            tokenBudget,
            includeSiblings: tm.includeSiblings !== false,
            asParent,
          });
          if (packed && (packed.kvPrefixBlock || packed.adaptiveSuffixBlock)) {
            const prefixMessages: ModelMessage[] = [];
            if (packed.kvPrefixBlock) {
              // Deterministic KV-Cacheable ancestor prefix placed at the leading system boundary
              prefixMessages.push({ role: "system", content: packed.kvPrefixBlock });
            }
            if (packed.adaptiveSuffixBlock) {
              prefixMessages.push({ role: "system", content: packed.adaptiveSuffixBlock });
            }
            messages = [...prefixMessages, ...messages];
          }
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
      if (!(error instanceof Error)) throw error;
      if (error.name === "TimeoutError") throw new ApiError(504, "The model request timed out.");
      if (error.message === "Cannot reach this API. Check the address, local service and browser CORS permissions.")
        throw new ApiError(502, "The backend could not reach the model provider. Check the API URL and server network.");
      if (error.name === "AbortError" || errorCode(error)) throw error;
      throw new ApiError(422, error.message);
    }
  };
}
