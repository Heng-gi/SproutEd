import type {ModelFetcher} from "./model-network.ts";
import type {protocolPurposes, defaultRetrieval} from "../src/modelSettings.js";

export type ModelPurpose = "chat" | "embedding" | "rerank";
export type ModelEndpoint = {protocol: keyof typeof protocolPurposes; auth: string; baseUrl: string};
export type ModelTarget = {connection: ModelEndpoint; key?: string; model: {purpose: ModelPurpose; modelName: string}};
export type ModelMessage = {role: string; content: string; images?: string[]};
export type ModelCallOptions = {fetcher: ModelFetcher; signal: AbortSignal};
export type RetrievalPolicy = typeof defaultRetrieval;
