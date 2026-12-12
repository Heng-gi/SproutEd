<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <img src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="370" alt="SproutEd · 学芽" />
</picture>

<p><strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a></p>

<h3>Ask a question on a slide. Click the highlight weeks later to pick up where you left off.</h3>

<p>SproutEd is a self-hosted AI study workspace. Read with your slides open, quiz yourself on your notes, and print an A4 study sheet.</p>

<p>
  <a href="https://github.com/Heng-gi/AILearner/releases/download/v1.0.1/SproutEd-v1.0.1-offline-demo.zip"><strong>Download the offline demo</strong></a> ·
  <a href="#self-host-with-docker"><strong>Self-host with Docker</strong></a> ·
  <a href="https://github.com/Heng-gi/AILearner/releases/latest">Latest release</a> ·
  <a href="./LICENSE">MIT</a>
</p>

</div>

https://github.com/user-attachments/assets/b12326ae-c9fa-4600-8bd2-07bc8d51509c

## Try it without installing anything

[Download the demo ZIP](https://github.com/Heng-gi/AILearner/releases/download/v1.0.1/SproutEd-v1.0.1-offline-demo.zip), extract it, and open `preview.html` in a browser. You can explore the sample course without an account, a database, or an API key. Use the language switch in the top bar for English. The sample handout is in Chinese.

Open **Database Systems · Example** and the conversation **Which rows and columns does this query return?** The student asks whether changing `SELECT name` to `SELECT id, name` changes which students appear. Click the source in the reply to see the original query and check the `WHERE` clause for yourself.

## From the first lecture to the final exam

- **Read and ask side by side.** Open a PDF, slide deck, Word document, image, Markdown file, or plain text. Select a passage to ask a question, then select part of the answer to explore a follow-up in its own branch.
- **Find the explanation again.** Reopen a discussion from its highlight, jump from a citation to the source page, or follow a concept in the knowledge graph to related notes and conversations.
- **Practice what you studied.** Generate questions from notes or import an exercise sheet. Get feedback on written answers. For a close deadline, plan a 1–30 day exam sprint with readings, notes, and exercises for each day.
- **Take one page with you.** Select a definition or formula and choose **Add to cheat sheet**. Edit entries in the preview, adjust columns and font size, and export an A4 PDF.

## Self-host with Docker

For your own courses, accounts, and saved uploads, install **Docker with Compose v2 or later**. The stack includes PostgreSQL 17 with pgvector and LibreOffice for paginated Office previews. The first build needs internet access.

**1. Get the app.** [Download and extract the portable ZIP](https://github.com/Heng-gi/AILearner/releases/download/v1.0.1/SproutEd-v1.0.1-portable.zip) or clone the repository.

```sh
git clone --depth 1 https://github.com/Heng-gi/AILearner.git sprouted
cd sprouted
```

**2. Start Docker and run the launcher** in the extracted or cloned folder.

| System | Start SproutEd |
| --- | --- |
| Windows | Double-click `start-docker.bat` |
| macOS / Linux | Run `bash start-docker.sh` |

The launcher creates `.env` with a random database password on first use. Keep this file. If you already have one, make sure `POSTGRES_PASSWORD` is set.

**3. Open [SproutEd](http://127.0.0.1:8175/)** and create an account. In **Settings → AI models → Chat model → Configure**, choose a provider, enter the model ID and any required key, then select **Test and save**.

You can use OpenAI-compatible APIs, DeepSeek, Ollama, or LM Studio. Keyword search works without an embedding model. [Embeddings and reranking](./docs/ai-settings.md) are optional. When you use a cloud model, your prompt and relevant course excerpts go to that provider.

<details>
<summary>Manual Compose setup, ports, and troubleshooting</summary>

To configure the stack yourself, copy `.env.example` to `.env` and set a unique `POSTGRES_PASSWORD` before the first run. Then run these commands from the project folder.

```sh
docker compose up -d --build --wait
docker compose ps
```

- **Check the server.** [Health status](http://127.0.0.1:8175/api/health) should report `ok` and `postgresql`. For startup errors, run `docker compose logs --tail=80 app postgres`.
- **Port already in use?** Set `AILEARNER_PORT=8176` in `.env`, rerun the start command, and open [port 8176](http://127.0.0.1:8176/). The default bind address is local to your machine.
- **Stop and resume** with `docker compose stop` and `docker compose start`. [Back up both the database and uploaded files](./docs/self-hosting.md#5-backup--restore) before moving to another machine.

</details>

## Develop locally

For a browser-only preview, use Node.js 22.18+ (24 recommended).

```sh
npm ci
npm run dev -- --host 127.0.0.1 --open "/?demo=1"
```

Run `npm test` for unit tests, then `npm run build` and `npm run test:sites` to verify the production build. For the full API, follow the [Node.js and PostgreSQL guide](./docs/self-hosting.md#2-local--bare-metal-nodejs--postgresql).

[Deployment and backups](./docs/self-hosting.md) · [Model setup](./docs/ai-settings.md) · [Report an issue](https://github.com/Heng-gi/AILearner/issues) · [MIT license](./LICENSE)
