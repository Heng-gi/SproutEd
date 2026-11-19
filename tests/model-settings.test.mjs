import test from "node:test";
import assert from "node:assert/strict";
import {emptyAI, providerPresets, removeModels, validateRetrieval} from "../src/modelSettings.js";
import {invokeModel, modelRequest} from "../src/modelApi.js";

const chat = {id:"chat",modelName:"example",purpose:"chat"};
const embedding = {id:"embed",modelName:"example-embed",purpose:"embedding"};
const message = [{role:"user",content:"Test"}];

test("native Ollama and OpenAI-compatible APIs use their own paths and auth", () => {
  const local = modelRequest({...providerPresets.ollama,baseUrl:"http://localhost:11434/api"},embedding,"","test");
  assert.equal(local.url,"http://localhost:11434/api/embed");
  assert.deepEqual(local.body,{model:"example-embed",input:"test"});
  assert.equal(local.headers.Authorization,undefined);
  const cloud = modelRequest(providerPresets.openai,chat,"test-key",message);
  assert.equal(cloud.url,"https://api.openai.com/v1/chat/completions");
  assert.equal(cloud.headers.Authorization,"Bearer test-key");
  assert.throws(() => modelRequest(providerPresets.openai,chat,"",message), /API key/);
  assert.throws(() => modelRequest({...providerPresets.openai,baseUrl:"https://example.test/v1?key=hidden"},chat,"test-key",message), /credentials/);
});

test("native adapters translate messages and read results without exposing response errors", async () => {
  const anthropic = modelRequest(providerPresets.anthropic,chat,"test-key",[{role:"system",content:"Study help"},...message]);
  assert.equal(anthropic.body.system,"Study help");
  assert.deepEqual(anthropic.body.messages,message);
  assert.equal(anthropic.headers["x-api-key"],"test-key");

  const vector = await invokeModel(providerPresets.gemini,embedding,"test-key","test",{fetcher:async (url, options) => {
    assert.equal(url,"https://generativelanguage.googleapis.com/v1beta/models/example-embed:embedContent");
    assert.equal(JSON.parse(options.body).model,"models/example-embed");
    assert.equal(options.headers["x-goog-api-key"],"test-key");
    return Response.json({embedding:{values:[0.2,0.4]}});
  }});
  assert.deepEqual(vector,[0.2,0.4]);
  await assert.rejects(
    invokeModel(providerPresets.openai,chat,"test-key",message,{fetcher:async () => new Response("sensitive body",{status:401})}),
    error => error.status === 401 && !error.message.includes("sensitive body"),
  );
});

test("RAG enables only with an embedding model and clears removed dependencies", () => {
  const config = {...emptyAI, chatModelId:chat.id, models:[chat,embedding]};
  assert.throws(() => validateRetrieval(config,{...config.retrieval,enabled:true,embeddingModelId:chat.id}), /embedding model/);
  assert.throws(() => validateRetrieval(config,{...config.retrieval,topN:6,topK:5}), /Top N/);
  const retrieval = validateRetrieval(config,{...config.retrieval,enabled:true,embeddingModelId:embedding.id});
  const next = removeModels({...config,retrieval},[embedding.id]);
  assert.equal(next.retrieval.enabled,false);
  assert.equal(next.retrieval.embeddingModelId,null);
  assert.equal(next.chatModelId,chat.id);
});
