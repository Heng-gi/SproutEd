# AI 模型与 RAG 配置

打开「设置 → AI 模型」，选服务商，填一次密钥，点「验证并保存」。硅基流动预选了聊天、向量和重排序三个模型，各自可以更换或选「暂不使用」。DeepSeek 官方提供聊天选项。自定义服务可以读取模型列表，也可以手动填写 ID。应用逐项发送固定测试内容，所选项目全部通过后才保存。

已有模型选择保存在当前浏览器，登录版按账号区分。密钥只在当前标签页有效。高级设置可管理连接和检索参数。课程资料的向量索引尚未接入问答。

## 数据库映射

| 建议表 | 主要字段 | 关系 |
|---|---|---|
| `model_connections` | `id`, `workspace_id`, `name`, `provider`, `protocol`, `base_url`, `auth_mode`, `credential_ref` | 一个工作区可有多个连接。`provider` 用于识别供应商预设，`protocol` 决定实际请求格式。 |
| `models` | `id`, `connection_id`, `model_name`, `label`, `purpose`, `dimensions` | `connection_id` 指向连接。`(connection_id, model_name, purpose)` 唯一。用途为 `chat`、`embedding` 或 `rerank`。维数仅适用于向量模型。 |
| `workspace_model_defaults` | `workspace_id`, `chat_model_id` | 默认模型指向同一工作区的对话模型。对话回复也可记录实际使用的模型 ID。 |
| `retrieval_profiles` | `workspace_id`, `enabled`, `embedding_model_id`, `rerank_model_id`, `mode`, `top_k`, `top_n`, `min_score`, `vector_weight` | 启用时必须指定向量模型。重排序可选。`top_n ≤ top_k`，阈值与权重为 0 到 1。 |

当前前端将非敏感配置保存在工作区的 `ai` 对象。密钥仅保留在页面内存，工作区导出也只包含配置。后端实现时，`credential_ref` 指向服务端凭据存储。移除模型时事务性地清理默认引用。删除正在使用的向量模型时，同时关闭检索策略。

## 请求与索引

- 适配 OpenAI 兼容、Ollama 原生、Anthropic Messages 和 Gemini API。LM Studio、vLLM、LiteLLM 等使用兼容格式。自定义连接填写基础地址及认证方式。重排序需要支持 `/rerank` 的兼容服务。
- 原型由浏览器直连，服务需允许应用来源的 CORS 请求。外部供应商的长效凭据可以放在受控网关中，由前端连接该网关。配置页的测试只发送固定样例。实际问答会向默认模型发送当前对话和用户选中的引用。
- 目前可以保存检索策略，数据库已有文档文本分段。全课程的向量索引和问答时的向量检索、重排序仍需接入。索引应记录课程、向量模型 ID、维数和构建版本，便于更换模型后重新构建。
- 向量模式使用向量相似度。混合模式按配置组合关键词与向量得分，关键词权重为 `1 - vector_weight`。先召回 Top K，再应用阈值和可选重排，最后将最多 Top N 个片段传给对话模型。

界面结构参考 [RAGFlow 模型配置](https://ragflow.io/docs#configure-models)、[RAGFlow 检索参数](https://ragflow.io/docs/http_api_reference) 与 [Open WebUI 的本地和云端连接](https://docs.openwebui.com/getting-started/quick-start/connect-a-provider/)。
