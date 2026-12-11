<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./brand-assets/sprouted-lockup-bilingual-light.svg" />
  <img alt="SproutEd · 学芽" src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="480" />
</picture>

<h3>Your source-anchored AI study workspace for entire courses.</h3>

<p>
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

<p>
  <a href="https://github.com/Heng-gi/AILearner/releases"><img src="https://img.shields.io/badge/Releases-Download%20ZIP-3CB084?style=flat-square&logo=github" alt="Download ZIP" /></a>
  <a href="./compose.yaml"><img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" /></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/Node.js-22.18%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 22.18+" /></a>
  <a href="./db/postgres"><img src="https://img.shields.io/badge/PostgreSQL%2017-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 17 + pgvector" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-4C6694?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="#why-sprouted">Why SproutEd</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="./docs/self-hosting.md">Self-Hosting</a> ·
  <a href="./docs/ai-settings.md">AI &amp; RAG</a>
</p>

</div>

---

**SproutEd** (学芽) turns scattered slides, PDFs, notes, and problem sets into one calm, persistent course workspace.

Instead of copy-pasting into stateless chat windows that forget what page you were reading, SproutEd anchors every highlight, note, follow-up branch, and practice question directly back to your original course materials.

<!--
  DEMO VIDEO SLOT
  Drag & drop an .mp4 / .mov directly here in the GitHub editor (GitHub renders an inline player automatically),
  or replace this table with a YouTube / Bilibili thumbnail link.
-->
<div align="center">
  <table>
    <tr>
      <td align="center" width="760" height="210">
        <br />
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-icon-dark.svg" />
          <source media="(prefers-color-scheme: light)" srcset="./brand-assets/sprouted-icon-light.svg" />
          <img alt="SproutEd" src="./brand-assets/sprouted-icon-light.svg" width="52" />
        </picture>
        <br /><br />
        <strong>Demo Video — Coming Soon</strong>
        <br />
        <sub>Reserved space for the product walkthrough video (reading → branching Q&amp;A → exam sprint → A4 cheat sheet).</sub>
        <br /><br />
      </td>
    </tr>
  </table>
</div>

---

## Why SproutEd?

Generic AI chats are built for one-off prompts, not studying a real 16-week course or cramming for finals.

| Typical AI Chat | **SproutEd** |
| :--- | :--- |
| Long, messy linear threads — hard to dig deeper without losing your place | **Branching dialogue trees** anchored to exact passages and slide pages |
| Re-uploading PDFs and losing context across sessions | **Course-scoped Hybrid RAG + Learning Memory** backed by PostgreSQL + `pgvector` |
| Static answers with no tie back to slides or exams | **Auto-extracted exercises, AI grading & printable A4 cheat sheets** linked to source pages |
| Vendor lock-in & cloud-only | **Self-hosted & BYO models** — use OpenAI-compatible APIs or local Ollama / LM Studio |

```mermaid
flowchart LR
  A["1. Upload Materials<br/>PDF · PPTX · DOCX · Images"] --> B["2. Read & Branch<br/>Side-by-side Q&A · Highlights · Notes"]
  B --> C["3. Build Memory<br/>Knowledge Graph · Hybrid RAG"]
  C --> D["4. Master & Print<br/>Grounded Practice · A4 Cheat Sheet"]
```

---

## Highlights

- **Side-by-Side Original Reader**: Read **PDF, PPT/PPTX, DOC/DOCX, Markdown, TXT, and images** right next to AI chat, keeping original slide layouts, figures, and page numbers.
- **Branching Q&A & Inline Annotations**: Select any sentence in a document or AI reply to spawn a child discussion, add a lavender margin note, or jump straight back from yellow highlights and citation badges.
- **Course Builder & 1–30 Day Exam Sprint**: Plan a full semester or an exam countdown conversationally with AI — automatically organizing daily notes, source slides, and practice sets.
- **Hybrid RAG & Persistent Learning Memory**: Starts with zero-config keyword retrieval and upgrades to **PostgreSQL `pgvector` hybrid search + reranking**, tracking your concept graph and weak spots per course.
- **Grounded Practice & A4 Cheat Sheets**: Extract exercises from handouts (with built-in EN/ZH OCR), grade written answers, and export customizable multi-column **A4 landscape PDF cheat sheets** with live preview.
- **Bring Your Own Models & Full Privacy**: Plug in separate **Chat, Embedding, and Reranking** models (OpenAI, DeepSeek, Qwen, OpenRouter, Ollama, LM Studio, vLLM) with encrypted per-account keys and full data export.

---

## Quick Start

Pick whichever way is fastest for you:

### Option 1 — Try Instantly (No Install, Offline ZIP)

Download **`SproutEd-vX.Y.Z-offline-demo.zip`** from **[GitHub Releases](../../releases)**, unzip it, and double-click **`preview.html`** in your browser. Zero dependencies required.

### Option 2 — Docker Compose (Recommended for Self-Hosting)

Includes **SproutEd**, **PostgreSQL 17 + `pgvector`**, and **LibreOffice** (for PPT/Word paged previews) out of the box:

```bash
git clone https://github.com/Heng-gi/AILearner.git sprouted
cd sprouted
cp .env.example .env   # Set POSTGRES_PASSWORD
docker compose up -d --build --wait
```

Open **`http://127.0.0.1:8175/`**, create an account, and add your model key in **Settings → AI Models**.

> **Prefer not to `git clone`?** Download **`SproutEd-vX.Y.Z-portable.zip`** from **[GitHub Releases](../../releases)**, unzip, and run `./start-docker.sh` (macOS/Linux) or double-click `start-docker.bat` (Windows). Pre-built multi-arch images are also published to `ghcr.io/<owner>/sprouted:latest` on release tags.

### Option 3 — Local Node.js (Dev or Bare-Metal)

Requires **Node.js `>= 22.18`** (Node 24 LTS recommended):

```bash
# Quick browser demo (no PostgreSQL needed)
npm ci
npm run dev -- --host 127.0.0.1 --open "/?demo=1"
```

```bash
# Full-stack with your own PostgreSQL 17 + pgvector (configure POSTGRES_URL in .env)
npm ci
npm run dev -- --host 127.0.0.1 --open
```

<details>
<summary><strong>More build &amp; deployment targets</strong> (Production Node, Release ZIP Packaging, Static / Workers)</summary>

```bash
npm run build            # Type-check backend + build production client & Sites bundle
npm start                # Run production Node.js server
npm run preview:build    # Rebuild single-file offline preview.html
npm run package:release  # Build release/*.zip archives + SHA256SUMS.txt locally
npm run test:sites       # Verify Cloudflare Workers / Sites static handoff
```

</details>

---

## Tech Stack & Docs

- **Stack**: React 19 · Vite 6 · Node.js & TypeScript · PostgreSQL 17 + `pgvector` · PDF.js · LibreOffice · Tesseract.js · PDFKit
- **Guides**: [Self-Hosting, Docker & Backup](./docs/self-hosting.md) · [AI Models, Local LLMs & Hybrid RAG](./docs/ai-settings.md) · [Brand Assets](./brand-assets/sprouted-brand-report.svg)

## License

[MIT](./LICENSE)
