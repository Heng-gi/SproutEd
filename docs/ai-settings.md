# AI Models & Hybrid RAG Configuration

After signing in to **SproutEd**, open **Settings → AI Models** to configure your providers independently:

- **Chat Model** *(required for AI Q&A, course planning, concept extraction, summaries, grading, and cheat sheets)*
- **Embedding Model** *(optional — enables Hybrid Keyword + Vector RAG powered by PostgreSQL `pgvector`)*
- **Reranking Model** *(optional — re-scores retrieved passages before passing them to the Chat model)*

Each model role can be tested independently through its real endpoint. One API key can be shared across models from the same provider, encrypted at rest per account on the server, and never exposed in API responses or workspace exports.

---

## Server-Side Model Calls & Private Local LLMs

In the full-stack workspace, the Node.js backend proxies all model requests so providers do not need browser CORS configuration:

- **Public HTTPS OpenAI-compatible services**: Paste the provider base URL, API key, and model ID, then click **Test & Save** (e.g., OpenAI, DeepSeek, SiliconFlow, Qwen/DashScope, OpenRouter, Azure, or custom gateways).
- **Local / LAN models (Ollama, LM Studio, vLLM)**: When accessing SproutEd via `localhost` or a LAN IP, private addresses such as `http://127.0.0.1:11434/v1` (Ollama) or `http://192.168.1.20:1234/v1` (LM Studio) are supported directly.
- **Trusted reverse-proxy deployments**: Set `AILEARNER_AI_ALLOW_PRIVATE_NETWORK=1` in `.env` and restart the server to allow private-network model URLs behind your own domain.

Outbound URLs are validated on the server to reject cloud metadata endpoints, link-local targets, and unsafe redirects.

### Backend AI Endpoints

| Route | Purpose |
| :--- | :--- |
| `POST /api/ai/chat` | Stream/run Chat completion with account- and course-scoped retrieval |
| `POST /api/ai/test` | Validate Chat, Embedding (returns vector dimension), or Reranking endpoints |
| `POST /api/ai/models` | Fetch available model IDs from an OpenAI-compatible service |
| `PUT /api/ai/settings` | Save per-account model definitions, retrieval policy, and encrypted keys |

---

## Retrieval Modes

- **Keyword Retrieval (Default)**: Matches course document segments directly without requiring an embedding model.
- **Hybrid Retrieval (Keyword + Vector)**: Generates embeddings on demand for course documents, caches vectors in PostgreSQL `pgvector` with content & model fingerprints, and blends lexical + semantic scores.

Open **Advanced Retrieval Settings** to tune `Top K`, `Top N`, similarity threshold, and hybrid weight.
