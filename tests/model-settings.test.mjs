import test from "node:test";
import assert from "node:assert/strict";
import {applyModelSetup, emptyAI, modelSources, normalizeCustomModelBaseUrl, providerPresets, removeModels, selectedModel, validateRetrieval} from "../src/modelSettings.js";
import {invokeModel, listServiceModels, modelRequest} from "../src/modelApi.js";
import {readingSize} from "../src/theme.js";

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

test("quick setup reuses official connections, keeps custom gateways separate and accepts a copied Bearer header", () => {
  const ds = {...providerPresets.deepseek, id:"official", name:"My DeepSeek", baseUrl:"https://api.deepseek.com/v1"};
  const gateway = {...ds, id:"gateway", baseUrl:"https://example.test/v1"};
  const saved = {...chat, id:"old-flash", connectionId:ds.id, modelName:"deepseek-flash", label:"My Flash"};
  const sources = modelSources({...emptyAI, connections:[ds, gateway], models:[saved]});
  assert.deepEqual(sources.find(s => s.key === ds.id).choices.chat.map(m => m.modelName), ["deepseek-flash","deepseek-v4-pro"]);
  assert.deepEqual(Object.keys(sources.find(s => s.key === ds.id).choices), ["chat"]);
  assert.deepEqual(sources.find(s => s.key === gateway.id).choices, {chat:[],embedding:[],rerank:[]});
  assert.equal(sources.filter(s => s.provider === "deepseek").length, 1);
  assert.equal(modelRequest(ds, saved, " Authorization: Bearer test-key ", message).headers.Authorization, "Bearer test-key");
  assert.throws(() => modelRequest(ds, saved, "Bearer ", message), /API key/);
  assert.throws(() => modelRequest(ds, saved, "a\nb", message), /without spaces/);
});

test("custom setup uses the selected endpoint and distinguishes rejected credentials from anonymous requests", async () => {
  const connection = {...providerPresets.custom, baseUrl:"https://gateway.example.test/v1"};
  const listed = await listServiceModels(connection, "test-key", {fetcher:async (url, options) => {
    assert.equal(url, connection.baseUrl + "/models");
    assert.equal(options.method, "GET");
    assert.equal(options.headers.Authorization, "Bearer test-key");
    assert.equal(options.redirect, "error");
    return Response.json({data:[{id:"first",sub_type:"embedding"},{id:"local-rerank"}, {id:"first"}, {id:"local-chat"}, {id:"untyped"}]});
  }});
  assert.deepEqual(listed.map(m => [m.modelName,m.purpose]), [["first","embedding"],["local-rerank","rerank"],["local-chat","chat"],["untyped",null]]);
  await assert.rejects(listServiceModels(connection, "test-key", {fetcher:async () => new Response(null,{status:405})}), /enter the model IDs/);
  const reject = async () => new Response("private upstream text", {status:401});
  for (const auth of ["none","bearer"]) {
    await assert.rejects(invokeModel({...connection,auth}, chat, "test-key", message, {fetcher:reject}), err => {
      assert.equal(err.status, 401);
      assert.equal(err.values.host, "gateway.example.test");
      assert.match(err.message, auth === "none" ? /requires an API key/ : /rejected the API key/);
      assert.ok(!JSON.stringify(err).includes("test-key") && !err.message.includes("private upstream text"));
      return true;
    });
  }
});

test("custom setup accepts a domain, provider base path, or complete chat endpoint", () => {
  const addresses = [
    ["gateway.example.test", "https://gateway.example.test/v1"],
    ["https://gateway.example.test/", "https://gateway.example.test/v1"],
    ["https://gateway.example.test/api/v1/chat/completions/", "https://gateway.example.test/api/v1"],
    ["https://gateway.example.test/compatible-mode/v1", "https://gateway.example.test/compatible-mode/v1"],
    ["https://gateway.example.test/chat/completions", "https://gateway.example.test"],
    ["localhost:8000", "http://localhost:8000/v1"],
    ["192.168.1.20:1234", "http://192.168.1.20:1234/v1"],
  ];
  for (const [address, baseUrl] of addresses) {
    const connection = {...providerPresets.custom, baseUrl:normalizeCustomModelBaseUrl(address)};
    assert.equal(connection.baseUrl, baseUrl);
    assert.equal(modelRequest(connection, chat, "test-key", message).url, baseUrl + "/chat/completions");
  }
  assert.throws(() => normalizeCustomModelBaseUrl("https://gateway.example.test/v1?key=hidden"), /credentials/);
  assert.throws(() => normalizeCustomModelBaseUrl("ftp://gateway.example.test/v1"), /base URL/);
});

test("existing text size settings map to the three reading sizes", () => {
  assert.deepEqual([15,16,17,18,20,undefined].map(readingSize), [15,15,17,17,20,17]);
});

test("one service supplies three typed defaults and keeps earlier selections when only chat changes", () => {
  const service = modelSources(emptyAI).find(s => s.provider === "siliconflow");
  const connection = {...service.connection, id:"shared"};
  const models = {};
  for (const [purpose, choices] of Object.entries(service.choices)) {
    assert.ok(choices.length > 0);
    models[purpose] = {...choices[0], purpose, id:purpose, connectionId:connection.id};
    const input = purpose === "chat" ? message : purpose === "embedding" ? "test" : {query:"test", documents:["a","b"]};
    const req = modelRequest(connection, models[purpose], "one-test-key", input);
    assert.equal(req.headers.Authorization, "Bearer one-test-key");
    assert.equal(req.url, connection.baseUrl + {chat:"/chat/completions", embedding:"/embeddings", rerank:"/rerank"}[purpose]);
  }
  const first = applyModelSetup(emptyAI, connection, models);
  const second = applyModelSetup(first, {...providerPresets.deepseek, id:"chat-only"}, {chat:{...chat, id:"ds",connectionId:"chat-only"}});
  assert.equal(selectedModel(second,"embedding").id, "embedding");
  assert.equal(selectedModel(second,"rerank").id, "rerank");
  assert.equal(selectedModel(second,"chat").id, "ds");
  const disabled = applyModelSetup({...second, retrieval:{...second.retrieval,enabled:true}}, connection, {embedding:null});
  assert.equal(disabled.retrieval.enabled, false);
  assert.equal(selectedModel(disabled,"embedding"), undefined);
  assert.equal(applyModelSetup(first,connection,models).models.length, 3);
  assert.ok(!JSON.stringify(first).includes("one-test-key"));
});
