import {createCipheriv, createDecipheriv, hkdfSync, randomBytes} from "node:crypto";
import {defaultRetrieval, normalizeBaseUrl, protocolPurposes, providerPresets, validateRetrieval} from "../src/modelSettings.js";
import {transaction} from "./database.mjs";
import {ApiError, requireValue, validKey} from "./values.mjs";

const authModes = new Set(["none", "bearer", "api-key", "x-api-key", "x-goog-api-key"]);
const connectionError = "Check the model connection settings.";
const keyError = "Check the API key.";
const savedKeyError = "The saved API key could not be read. Enter the key again.";

export function modelEndpoint(connection) {
  requireValue(connection && Object.hasOwn(protocolPurposes, connection.protocol) && authModes.has(connection.auth) &&
    typeof connection.baseUrl === "string" && connection.baseUrl.length <= 2048, connectionError);
  try {
    return {protocol:connection.protocol, auth:connection.auth, baseUrl:normalizeBaseUrl(connection.baseUrl)};
  } catch (error) {
    throw new ApiError(422, error.message);
  }
}

export function checkApiKey(key) {
  requireValue(typeof key === "string" && key.length <= 4096 && /^[\x20-\x7e]*$/.test(key), keyError);
}

const endpointId = connection => JSON.stringify([connection.id, connection.protocol, connection.auth, connection.baseUrl]);
const aad = (user, connection) => Buffer.from(JSON.stringify([user, endpointId(connection)]));

function cleanConfiguration(value) {
  requireValue(Array.isArray(value?.connections) && value.connections.length <= 100 &&
    Array.isArray(value.models) && value.models.length <= 300, connectionError);
  const byId = new Map();
  const connections = value.connections.map(connection => {
    const endpoint = modelEndpoint(connection);
    const {id, provider, name} = connection;
    requireValue(validKey(id) && !byId.has(id) && Object.hasOwn(providerPresets, provider) &&
      typeof name === "string" && name.trim() && name.length <= 300, connectionError);
    const entry = {id, provider, name, ...endpoint};
    byId.set(id, entry);
    return entry;
  });
  const ids = new Set();
  const models = value.models.map(row => {
    const {id, connectionId, modelName, label, purpose, dimensions} = row || {};
    const connection = byId.get(connectionId);
    requireValue(validKey(id) && !ids.has(id) && connection && protocolPurposes[connection.protocol].includes(purpose) &&
      typeof modelName === "string" && modelName.trim() && modelName.length <= 300 &&
      typeof label === "string" && label.length <= 300 &&
      (dimensions == null || (Number.isSafeInteger(dimensions) && dimensions > 0)), "Check the model ID and type.");
    ids.add(id);
    return {id, connectionId, modelName:modelName.trim(), label, purpose, ...(dimensions && {dimensions})};
  });
  const chatModelId = models.find(row => row.id === value.chatModelId && row.purpose === "chat")?.id ?? null;
  try {
    const retrieval = validateRetrieval({models}, {...defaultRetrieval, ...value.retrieval,
      enabled:value.retrieval?.enabled === true});
    return {connections, models, chatModelId, retrieval};
  } catch (error) {
    throw new ApiError(422, error.message);
  }
}

export function createAISettings(pool, secret) {
  const encryptionKey = hkdfSync("sha256", secret, "", "AILearner model credentials v1", 32);
  function protect(user, connection, key) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
    cipher.setAAD(aad(user, connection));
    const data = Buffer.concat([cipher.update(key, "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), data].map(item => item.toString("base64url")).join(".");
  }
  function reveal(user, connection, record) {
    const [iv, tag, data] = record.split(".").map(item => Buffer.from(item, "base64url"));
    const cipher = createDecipheriv("aes-256-gcm", encryptionKey, iv);
    cipher.setAuthTag(tag);
    cipher.setAAD(aad(user, connection));
    return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
  }
  async function read(conn, user) {
    const [[row]] = await conn.execute("SELECT revision,configuration,credentials FROM workspace_ai_settings WHERE user_id=?", [user]);
    return row;
  }
  function snapshot(row) {
    return {config:row?.configuration ?? null, revision:row?.revision ?? 0, keyIds:Object.keys(row?.credentials ?? {})};
  }
  return {
    async snapshot(conn, user) {
      return snapshot(await read(conn, user));
    },
    async save(identity, {config, revision, credential}) {
      const user = identity.id;
      requireValue(Number.isSafeInteger(revision) && revision >= 0, connectionError);
      const configuration = cleanConfiguration(config);
      if (credential) {
        requireValue(configuration.connections.some(row => row.id === credential.connectionId), connectionError);
        checkApiKey(credential.key);
      }
      return transaction(pool, async conn => {
        const [[account]] = await conn.execute("SELECT user_id FROM users WHERE user_id=? AND session_version=? FOR UPDATE",
          [user, identity.session_version]);
        if (!account) throw new ApiError(401, "Please sign in again.");
        const prior = await read(conn, user);
        if ((prior?.revision ?? 0) !== revision) throw new ApiError(409, "Another tab changed the AI settings. Reload and try again.");
        const credentials = Object.create(null);
        for (const connection of configuration.connections) {
          if (connection.auth === "none") continue;
          if (credential?.connectionId === connection.id) {
            if (credential.key) credentials[connection.id] = protect(user, connection, credential.key);
          } else if (prior && Object.hasOwn(prior.credentials, connection.id) &&
            prior.configuration.connections.some(row => endpointId(row) === endpointId(connection))) {
            credentials[connection.id] = prior.credentials[connection.id];
          }
        }
        const row = {revision:revision + 1, configuration, credentials};
        const sql = prior
          ? "UPDATE workspace_ai_settings SET revision=?,configuration=?,credentials=? WHERE user_id=?"
          : "INSERT INTO workspace_ai_settings (revision,configuration,credentials,user_id) VALUES (?,?,?,?)";
        await conn.execute(sql, [row.revision, JSON.stringify(configuration), JSON.stringify(credentials), user]);
        return snapshot(row);
      });
    },
    async key(user, id, endpoint) {
      if (!validKey(id) || endpoint.auth === "none") return undefined;
      const row = await read(pool, user);
      if (!row || !Object.hasOwn(row.credentials, id)) return undefined;
      const requested = {...endpoint, id};
      if (!row.configuration.connections.some(connection => endpointId(connection) === endpointId(requested))) return undefined;
      try {
        return reveal(user, requested, row.credentials[id]);
      } catch {
        throw new ApiError(422, savedKeyError);
      }
    },
  };
}
