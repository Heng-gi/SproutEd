<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./brand-assets/sprouted-lockup-bilingual-light.svg" />
  <img alt="SproutEd · 学芽" src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="520" />
</picture>

### A quiet, source-anchored AI study workspace for deep course reading, branching discussions, hybrid RAG, and grounded practice.

<p>
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

<p>
  <a href="https://github.com/Heng-gi/AILearner/releases"><img src="https://img.shields.io/badge/Download-Release%20ZIP-3CB084?style=flat-square&logo=github" alt="Download Release ZIP" /></a>
  <a href="./compose.yaml"><img src="https://img.shields.io/badge/Deploy-Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" /></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.18-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 22.18+" /></a>
  <a href="./db/postgres"><img src="https://img.shields.io/badge/PostgreSQL%2017-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 17 + pgvector" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-4C6694?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="#demo-video">Demo Video</a> ·
  <a href="#key-highlights">Key Highlights</a> ·
  <a href="#get-sprouted--deployment-options">Deployment Options</a> ·
  <a href="./docs/self-hosting.md">Self-Hosting Guide</a> ·
  <a href="./docs/ai-settings.md">AI &amp; RAG Setup</a>
</p>

</div>

---

## Demo Video

> **Product Walkthrough Video — Coming Soon**
>
> <!--
>   To embed your demo video on GitHub:
>   1. Drag and drop your .mp4 / .mov file directly into the GitHub editor here (GitHub auto-hosts and renders an inline HTML5 player), OR
>   2. Replace the placeholder block below with a clickable YouTube / Bilibili thumbnail link.
> -->

<div align="center">
  <table>
    <tr>
      <td align="center" width="760" height="220">
        <br />
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-icon-dark.svg" />
          <source media="(prefers-color-scheme: light)" srcset="./brand-assets/sprouted-icon-light.svg" />
          <img alt="SproutEd Icon" src="./brand-assets/sprouted-icon-light.svg" width="54" />
        </picture>
        <br /><br />
        <strong>Video Demo Slot Reserved</strong>
        <br />
        <sub>Drop a GitHub-hosted <code>.mp4</code> or video link here to showcase SproutEd's dual-panel reading, branching Q&amp;A, exam sprint planning, and A4 cheat-sheet generation.</sub>
        <br /><br />
      </td>
    </tr>
  </table>
</div>

---

## Key Highlights

| Capability | What Makes SproutEd Different |
| :--- | :--- |
| **Dual-Panel Source-Anchored Reader** | Read **PDF, PPT/PPTX, DOC/DOCX, Markdown, TXT, and images** side-by-side with AI discussions. Original pagination, figures, and tables are preserved via PDF.js and server-side LibreOffice rendering. |
| **Branching Dialogue Trees & Inline Annotations** | Highlight any passage in a document or AI reply to branch a focused follow-up conversation, add **lavender margin notes**, or quote into your draft. Yellow highlights, purple overlap underlines, overlap counters, and one-click citation jump-back keep every thread anchored to the exact page. |
| **Conversational Course Builder & Exam Sprint** | Plan either a **Regular Course** or a **1–30 Day Exam Sprint** conversationally with AI before committing. Exam mode bundles daily study notes, source documents, and grounded exercises per day with independent day-level retries. |
| **Hybrid Keyword + Vector RAG & Course Memory** | Powered by **PostgreSQL 17 + `pgvector`**. Starts with fast zero-config keyword retrieval and upgrades seamlessly to Hybrid (Keyword + Vector) retrieval with optional Reranking, strictly scoped to your account and active course. Tracks editable learner profiles, concept graphs, and source-linked course memory. |
| **Grounded Practice & Printable A4 Cheat Sheets** | Automatically detects exercises from uploaded slides/handouts (with CJK/EN OCR support), grades objective and written responses, and generates customizable **multi-column landscape A4 PDF cheat sheets** with live local PDF preview, yellow highlights, weak-topic prioritization, and optional 1–4 page budgets. |
| **BYO AI Providers & Privacy-First Self-Hosting** | Configure **Chat, Embedding, and Reranking** models independently across OpenAI-compatible public HTTPS services or local private models (**Ollama, LM Studio, vLLM**). Per-account API keys are encrypted at rest on the server and never leaked in responses or exports. |

---

## Get SproutEd & Deployment Options

Choose the workflow that fits you best — from a **1-second offline preview** to a **full multi-user Docker deployment**.

| Option | Best For | Prerequisites | Default URL |
| :--- | :--- | :--- | :--- |
| **[1. Direct Download (ZIP)](#1-direct-download-github-releases-zip)** | Zero-clone quick start or offline trial | Browser (Demo) or Docker / Node.js | `preview.html` or `http://127.0.0.1:8175/` |
| **[2. Docker Compose](#2-docker-compose-recommended)** | Full self-hosting with Office previews & pgvector | Docker & Docker Compose | `http://127.0.0.1:8175/` |
| **[3. Local Node.js + PostgreSQL](#3-local-nodejs--postgresql)** | Local development or bare-metal servers | Node.js `>=22.18`, PostgreSQL 17 + `pgvector` | `http://127.0.0.1:5173/` |
| **[4. Instant Demo Mode](#4-instant-browser-demo-no-database)** | Exploring the UI without a database | Node.js `>=22.18` | `http://127.0.0.1:5173/?demo=1` |
| **[5. Static / Workers Preview](#5-static-bundle--cloudflare-workers)** | Static demo hosting / Sites handoff | Node.js `>=22.18` | `dist/client/` + `worker/index.js` |

---

### 1. Direct Download (GitHub Releases ZIP)

Download pre-packaged `.zip` archives directly from **[GitHub Releases](../../releases)** (automatically built and checksummed by GitHub Actions on every version tag):

- **`SproutEd-vX.Y.Z-offline-demo.zip`** — Unzip and double-click `preview.html` to try the workspace immediately in your browser with zero installation.
- **`SproutEd-vX.Y.Z-portable.zip`** — Complete pre-built full-stack bundle (client, Node.js API, PostgreSQL schema, Docker files, and launcher scripts). Unzip and run:
  - **macOS / Linux**: `./start-docker.sh`
  - **Windows**: Double-click `start-docker.bat`

You can also build the release archives locally at any time:

```bash
npm ci
npm run package:release
# Outputs release/SproutEd-v*-portable.zip, release/SproutEd-v*-offline-demo.zip, and SHA256SUMS.txt
```

---

### 2. Docker Compose (Recommended)

Includes **SproutEd** (Node.js 24 + pre-installed LibreOffice & CJK fonts for PPT/Word pagination) and **PostgreSQL 17 + `pgvector`**:

```bash
git clone https://github.com/Heng-gi/AILearner.git sprouted
cd sprouted
cp .env.example .env
# Edit .env and set a secure POSTGRES_PASSWORD
docker compose up -d --build --wait
```

Open **`http://127.0.0.1:8175/`** in your browser to create your account and connect your AI model in **Settings → AI Models**.

- Health check: `http://127.0.0.1:8175/api/health`
- Stop / resume without losing data: `docker compose stop` / `docker compose start`
- Pre-built multi-arch images (`linux/amd64`, `linux/arm64`) are also published to `ghcr.io/<owner>/sprouted:latest` on release tags.
- See [docs/self-hosting.md](./docs/self-hosting.md) for custom ports, LAN exposure, reverse proxies, and database/file backup instructions.

---

### 3. Local Node.js + PostgreSQL

Requires **Node.js `>= 22.18`** (Node 24 LTS recommended) and **PostgreSQL 17** with the **`pgvector`** extension:

```bash
npm ci
cp .env.example .env
# Configure POSTGRES_URL (or POSTGRES_HOST / POSTGRES_DB / POSTGRES_USER / POSTGRES_PASSWORD) in .env
```

- **Development (HMR + API)**:
  ```bash
  npm run dev -- --host 127.0.0.1 --open
  ```
- **Production**:
  ```bash
  npm run build
  npm start
  ```

> **Optional Office Previews**: Install LibreOffice (`Writer` + `Impress`) on the host machine to enable paged PPT/PPTX/DOC/DOCX previews (already included in the Docker image). See [docs/self-hosting.md](./docs/self-hosting.md#3-optional-office-pptpptxdocdocx-paged-preview).

---

### 4. Instant Browser Demo (No Database)

Try the full interface immediately without PostgreSQL — data stays locally in your browser:

```bash
npm ci
npm run dev -- --host 127.0.0.1 --open "/?demo=1"
```

Or generate a standalone single-file offline HTML bundle (`preview.html`):

```bash
npm run preview:build
```

---

### 5. Static Bundle / Cloudflare Workers

Build the static demo bundle and verify the worker handoff artifacts (`dist/client/index.html`, `dist/server/index.js`, `dist/.openai/hosting.json`):

```bash
npm run build
npm run test:sites
```

---

## Architecture & Tech Stack

- **Frontend**: React 19, Vite 6, Geist & Noto Sans SC typography, Lucide icons, PDF.js, Tesseract.js (OCR), PDFKit (local A4 cheat-sheet generation), KaTeX + Highlight.js Markdown renderer.
- **Backend**: Native Node.js + TypeScript (`server/`), encrypted per-account credential storage, bounded LibreOffice preview queue, server-side SSRF-safe AI proxy.
- **Database**: PostgreSQL 17 + `pgvector` (`db/postgres/`) with automated migrations, content-addressed file deduplication, and vector embedding caching.

## Documentation

- [Self-Hosting, Docker & Backup Guide](./docs/self-hosting.md)
- [AI Models, Local LLMs & Hybrid RAG Configuration](./docs/ai-settings.md)
- [Brand Identity & SVG Asset Showcase](./brand-assets/sprouted-brand-report.svg)

## License

Released under the [MIT License](./LICENSE).
