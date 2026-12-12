# Self-Hosting & Deployment Guide

This guide covers self-hosting **SproutEd** with Docker Compose, external PostgreSQL + `pgvector`, Office slide/document preview via LibreOffice, and backup/restore operations.

---

## 1. Docker Compose (Recommended)

The official Docker stack bundles **Node.js 24**, **LibreOffice** (for PPT/PPTX/DOC/DOCX paged previews with CJK fonts), and **PostgreSQL 17 + `pgvector`**.

For a first install, [download SproutEd.zip](https://github.com/Heng-gi/AILearner/releases/latest/download/SproutEd.zip), extract it, and run `start-docker.bat` on Windows or `bash start-docker.sh` on macOS or Linux. The launcher creates `.env` with a random database password if the file is missing. Keep that file for future starts.

For manual setup, follow these steps.

1. From the repository root or the extracted folder, copy the template if you do not already have a `.env` file.

   ```bash
   cp .env.example .env
   ```

2. Edit `.env` and set a strong `POSTGRES_PASSWORD`.
3. Build and start the stack:

   ```bash
   docker compose up -d --build --wait
   ```

4. Open `http://127.0.0.1:8175/` to register your first account.
   - Health check endpoint: `http://127.0.0.1:8175/api/health` → `{"status":"ok","database":"postgresql"}`
   - Default binding is `127.0.0.1:8175` (local loopback only). To expose on a LAN interface or change the port, configure `AILEARNER_BIND` and `AILEARNER_PORT` in `.env`.
   - Daily start/stop: `docker compose start` / `docker compose stop`.

> To use a published image, confirm you have access to the [SproutEd package](https://github.com/users/Heng-gi/packages/container/package/sprouted). Replace the entire `build` block under `app` in `compose.yaml` with `image: ghcr.io/heng-gi/sprouted:latest`.

---

## 2. Local / Bare-Metal Node.js + PostgreSQL

### Prerequisites
- **Node.js** `>= 22.18` (Node 24 LTS recommended)
- **PostgreSQL 17** with the **`pgvector`** extension installed
- *(Optional)* **LibreOffice** (`Writer` + `Impress`) for PPT/PPTX/DOC/DOCX paged rendering

### Setup

```bash
npm ci
cp .env.example .env
```

Set `POSTGRES_URL` (or `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`) in `.env`. The database schema in `db/postgres/` is applied automatically on first startup.

- **Development mode** (Vite HMR + API server):

  ```bash
  npm run dev -- --host 127.0.0.1 --open
  ```

- **Production mode** (prebuilt static client + Node.js API):

  ```bash
  npm run build
  npm start
  ```

---

## 3. Optional: Office (PPT/PPTX/DOC/DOCX) Paged Preview

PDF, Markdown, TXT, and image uploads work out of the box. To render Office slides and documents with their original pagination, install LibreOffice on the machine running the Node.js backend (already included in the Docker image):

- **macOS**: Install from [libreoffice.org](https://www.libreoffice.org/download/) into `/Applications`.
- **Windows**: Install from [libreoffice.org](https://www.libreoffice.org/download/) (default path is detected automatically).
- **Debian / Ubuntu**:

  ```bash
  sudo apt update && sudo apt install -y libreoffice-writer libreoffice-impress fonts-noto-cjk
  ```

For custom installation paths, set `AILEARNER_SOFFICE` in `.env`, e.g.:

```dotenv
AILEARNER_SOFFICE="C:/Program Files/LibreOffice/program/soffice.com"
```

---

## 4. Web-Grounded Practice Search (Optional)

Set `BRAVE_SEARCH_API_KEY` in `.env` and restart the app container/server to allow Personalized Practice to search broader public problem sources beyond Wikibooks. Only extracted public keywords are sent; original source links are preserved.

---

## 5. Backup & Restore

Backups must include **both** the PostgreSQL database and the file storage directory/volume (which stores original uploads, rendered previews, and `session.key` used to encrypt per-account AI API keys).

```bash
# Briefly stop the app so DB and file snapshots stay consistent
docker compose stop app

docker compose exec -T postgres pg_dump -U ailearner -d ailearner -Fc -f /tmp/sprouted.dump
docker compose cp postgres:/tmp/sprouted.dump ./sprouted.dump
docker compose cp app:/var/lib/ailearner ./sprouted-files-backup

docker compose start app
```

Keep `./sprouted.dump` and `./sprouted-files-backup/session.key` strictly private. For routine restarts, avoid `docker compose down -v`, as `-v` deletes persistent volumes.

---

## 6. Verification & Tests

```bash
npm run typecheck:server   # Type-check Node.js TypeScript backend
npm test                   # Unit & frontend logic tests
npm run build              # Production frontend build + Sites handoff artifacts
npm run test:sites         # Verify static Sites worker output
npm run test:db            # Full HTTP + PostgreSQL integration suite (use a dedicated test DB)
```
