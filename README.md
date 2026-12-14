<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <img src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="370" alt="SproutEd · 学芽" />
</picture>

<p><strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a></p>

<h3>Ask a question on a slide. Click the highlight weeks later to pick up where you left off.</h3>

<p>SproutEd is a self-hosted AI study workspace. Read with your slides open, quiz yourself on your notes, and print an A4 study sheet.</p>

<p>
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd-Windows-x64.zip"><strong>Windows x64 ZIP · No Docker</strong></a> ·
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd.zip"><strong>Docker ZIP</strong></a> ·
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest">Latest release</a> ·
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest/download/SHA256SUMS.txt">SHA-256</a> ·
  <a href="./LICENSE">MIT</a>
</p>

</div>

https://github.com/user-attachments/assets/b12326ae-c9fa-4600-8bd2-07bc8d51509c

## Quick start

### Windows x64 · No Docker required

1. [**Download the Windows ZIP**](https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd-Windows-x64.zip), choose **Extract All**, then double-click `Start-SproutEd.bat`. The package includes the web app, Node.js server, embedded PostgreSQL (PGlite), vector search, and Office converter.
2. When your browser opens, create a local account. Switch to English in the top bar and connect your own model under **Settings → AI models → Chat model**. Models and API keys are not included.
3. Keep the console open while studying. Press Enter there to stop. To upgrade, stop the app and extract the new ZIP to a fresh folder.

The app uses http://127.0.0.1:8176/ by default. If the port is busy, use the address shown in the console. Accounts, files, and settings live in `%LOCALAPPDATA%\SproutEd`, separate from Docker data. Back up that folder while the app is stopped.

### Docker · Windows, macOS, and Linux

[**Download the Docker ZIP**](https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd.zip) and extract it. The ZIP includes the web app, Node.js server, database setup, and launchers for Windows, macOS, and Linux.

**1. Start Docker** with Compose v2 or later. The first run needs internet access to fetch dependencies. Docker sets up PostgreSQL 17 with pgvector and LibreOffice for paginated Office previews.

**2. Run the launcher** from the extracted folder.

| System | Start SproutEd |
| --- | --- |
| Windows | Double-click `start-docker.bat` |
| macOS / Linux | Open a terminal in the folder and run `bash start-docker.sh` |

The launcher creates `.env` with a random database password. Keep this file. If you already have one, make sure `POSTGRES_PASSWORD` is set.

**3. Open [SproutEd](http://127.0.0.1:8175/) and create an account.** Use the language switch in the top bar for English. In **Settings → AI models → Chat model → Configure**, choose a provider, select or enter a model ID, add a key if required, and click **Test and save**.

Try it with a PDF from your course. Select a definition, ask *“What’s a counterexample?”*, then click the highlight to reopen the discussion.

> You can use OpenAI-compatible APIs, DeepSeek, Ollama, or LM Studio. Keyword search works with just a chat model. [Embeddings and reranking](./docs/ai-settings.md) are optional. When you use a cloud model, your prompt and relevant course excerpts go to that provider.

## From the first lecture to the final exam

- **Read and ask side by side.** Open a PDF, slide deck, Word document, image, Markdown file, or plain text. Select a passage to ask a question, then select part of the answer to explore a follow-up in its own branch.
- **Find the explanation again.** Reopen a discussion from its highlight, jump from a citation to the source page, or follow a concept in the knowledge graph to related notes and conversations.
- **Practice what you studied.** Generate questions from notes or import an exercise sheet. Get feedback on written answers. For a close deadline, plan a 1–30 day exam sprint with readings, notes, and exercises for each day.
- **Take one page with you.** Select a definition or formula and choose **Add to cheat sheet**. Edit entries in the preview, adjust columns and font size, and export an A4 PDF.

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

<details>
<summary>Run from source or develop locally</summary>

```sh
git clone --depth 1 https://github.com/Heng-gi/SproutEd.git sprouted
cd sprouted
```

Run the same Docker launcher from the repository root. For local development with Node.js 22.18+ (24 recommended), [configure PostgreSQL and pgvector](./docs/self-hosting.md#2-local--bare-metal-nodejs--postgresql) first.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --open
```

Run `npm test` for unit tests, then `npm run build` and `npm run test:sites` to verify the production build.

</details>

## Acknowledgments

SproutEd draws inspiration from [DeepTutor](https://github.com/HKUDS/DeepTutor) and [Hyperknow](https://www.hyperknow.io/). We thank both teams for their work on AI-assisted learning.

[Deployment and backups](./docs/self-hosting.md) · [Model setup](./docs/ai-settings.md) · [Report an issue](https://github.com/Heng-gi/SproutEd/issues) · [MIT license](./LICENSE)
