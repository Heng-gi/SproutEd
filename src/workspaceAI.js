import {invokeModel, listServiceModels, testModel} from "./modelApi.js";
import {api, jsonOptions} from "./workspaceClient.js";

async function callAI(user, action, input, signal) {
  const {result} = await api("ai/" + action, {...jsonOptions("POST", input), signal}, user);
  return result;
}

export function askWorkspaceModel(user, connection, model, key, messages, signal, retrieval, treeMemory) {
  return user ? callAI(user, "chat", {connection, model, key, messages, retrieval, ...(treeMemory && {treeMemory})}, signal)
    : invokeModel(connection, model, key, messages, {signal});
}

export function listWorkspaceModels(user, connection, key, signal) {
  return user ? callAI(user, "models", {connection, key}, signal)
    : listServiceModels(connection, key, {signal});
}

export async function testWorkspaceModel(user, connection, model, key, signal) {
  if (user) return callAI(user, "test", {connection, model, key}, signal);
  const result = await testModel(connection, model, key, signal);
  return model.purpose === "embedding" ? {dimensions:result.length} : true;
}
