<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./brand-assets/sprouted-lockup-bilingual-light.svg" />
  <img alt="学芽 · SproutEd" src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="520" />
</picture>

### 安静专注、紧贴原文的 AI 课程学习空间——双栏精读、分支追问、混合检索与定制化练习

<p>
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

<p>
  <a href="https://github.com/Heng-gi/AILearner/releases"><img src="https://img.shields.io/badge/直接下载-发行压缩包%20ZIP-3CB084?style=flat-square&logo=github" alt="下载发行压缩包" /></a>
  <a href="./compose.yaml"><img src="https://img.shields.io/badge/一键部署-Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" /></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.18-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 22.18+" /></a>
  <a href="./db/postgres"><img src="https://img.shields.io/badge/PostgreSQL%2017-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 17 + pgvector" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/开源协议-MIT-4C6694?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="#演示视频">演示视频</a> ·
  <a href="#核心亮点">核心亮点</a> ·
  <a href="#获取与多种部署方式">获取与部署方式</a> ·
  <a href="./docs/self-hosting.md">自托管指南</a> ·
  <a href="./docs/ai-settings.md">AI 与 RAG 配置</a>
</p>

</div>

---

## 演示视频

> **产品功能演示视频 — 预留展位**
>
> <!--
>   替换演示视频方法：
>   1. 直接在 GitHub 编辑此文件时将本地 .mp4 / .mov 拖入此处（GitHub 会自动托管并生成内嵌播放器）；或
>   2. 将下方占位卡片替换为 Bilibili / YouTube 视频封面链接。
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
        <strong>演示视频预留位</strong>
        <br />
        <sub>在此放入完整演示视频，展示双栏精读、划词分支追问、考前冲刺规划与 A4 速查表生成全流程。</sub>
        <br /><br />
      </td>
    </tr>
  </table>
</div>

---

## 核心亮点

| 核心能力 | 亮点说明 |
| :--- | :--- |
| **双栏原版精读工作区** | 原生支持 **PDF、PPT/PPTX、DOC/DOCX、Markdown、TXT 与图片**。左侧保留课件原页排版、图表与页码（PDF.js + 后端 LibreOffice 分页渲染），右侧沉浸式 AI 对话，支持自由拖拽分栏与深浅双主题。 |
| **树状分支追问与原位标注** | 选中文档或对话中的任意段落即可发起子分支追问、引用到输入框或添加**浅紫批注**；原文以黄色高亮呈现，重叠引用自动聚合计数并支持一键回跳原页与历史分支。 |
| **对话式课程规划与考前冲刺** | 在首页与 AI 多轮讨论后再生成学习计划，支持**正常上课**与 **1–30 天考前冲刺**双模式；冲刺模式将每日笔记、来源讲义与配套习题按天归集，支持单日独立重练。 |
| **PostgreSQL 混合检索与课程学习记忆** | 基于 **PostgreSQL 17 + `pgvector`**。默认即开即用关键词检索，配置向量模型后可开启**关键词 + 向量混合检索**及重排序，严格按账号与课程隔离；沉淀可视化知识点图谱与可编辑的课程学习记忆。 |
| **原页溯源刷题与 A4 速查表导出** | 上传课件自动识别题目（支持中英文 OCR），支持主观题 AI 批改与个性化出题；内置本地 **A4 横版多栏 PDF 速查表生成器**，支持按错题与薄弱点优先排布、实时调列数/字号/页数上限，预览即所印。 |
| **多模型自由接入与隐私自托管** | **Chat、Embedding、Reranking** 三类模型独立配置与测试；支持公网 OpenAI 兼容服务及本地私有模型（**Ollama、LM Studio、vLLM**），API 密钥按账号在服务端加密存储，绝不随接口或导出泄露。 |

---

## 获取与多种部署方式

支持从「**双击即开的离线单文件**」到「**完整多用户 Docker 自托管**」的多种方式：

| 部署 / 获取方式 | 适用场景 | 环境要求 | 默认访问地址 |
| :--- | :--- | :--- | :--- |
| **[1. GitHub Releases 直接下载压缩包](#1-直接下载打包压缩包github-releases)** | 免 Clone 快速上手或离线体验 | 浏览器（离线版）或 Docker / Node.js | `preview.html` 或 `http://127.0.0.1:8175/` |
| **[2. Docker Compose 一键部署](#2-docker-compose-一键部署推荐)** | 完整自托管（内置数据库与 Office 预览） | Docker & Docker Compose | `http://127.0.0.1:8175/` |
| **[3. 本地 Node.js + PostgreSQL](#3-本地-nodejs--postgresql-部署)** | 本机开发或宿主机独立部署 | Node.js `>=22.18`、PostgreSQL 17 + `pgvector` | `http://127.0.0.1:5173/` |
| **[4. 免数据库快速预览模式](#4-免数据库快速预览模式)** | 无需配置数据库，立即体验全部界面 | Node.js `>=22.18` | `http://127.0.0.1:5173/?demo=1` |
| **[5. 静态站点 / Cloudflare Workers](#5-静态演示包与-cloudflare-workers)** | 静态演示托管 / Sites 发布 | Node.js `>=22.18` | `dist/client/` + `worker/index.js` |

---

### 1. 直接下载打包压缩包（GitHub Releases）

前往 **[GitHub Releases](../../releases)** 直接下载打包好的 `.zip` 压缩包（每次发布 Tag 均由 GitHub Actions 自动构建并附带 `SHA256SUMS.txt` 校验文件）：

- **`SproutEd-vX.Y.Z-offline-demo.zip`（零安装离线体验包）**：解压后直接双击 `preview.html`，无需安装任何环境即可在浏览器中体验完整界面。
- **`SproutEd-vX.Y.Z-portable.zip`（完整预构建便携包）**：内含预构建前端、Node.js 服务端、PostgreSQL 建表脚本、Docker 编排文件及一键启动脚本。解压后：
  - **macOS / Linux**：运行 `./start-docker.sh`
  - **Windows**：双击 `start-docker.bat`

也可以在本地源码目录自行一键打包发行版压缩包：

```bash
npm ci
npm run package:release
# 生成 release/SproutEd-v*-portable.zip、release/SproutEd-v*-offline-demo.zip 及 SHA256SUMS.txt
```

---

### 2. Docker Compose 一键部署（推荐）

内置 **Node.js 24、LibreOffice（含中文字体，支持 PPT/Word 原版分页预览）** 以及 **PostgreSQL 17 + `pgvector`**：

```bash
git clone https://github.com/Heng-gi/AILearner.git sprouted
cd sprouted
cp .env.example .env
# 编辑 .env，设置你的 POSTGRES_PASSWORD
docker compose up -d --build --wait
```

启动完成后打开浏览器访问 **`http://127.0.0.1:8175/`** 注册账号，并在「设置 → AI 模型」中接入你的大模型即可使用。

- 健康检查：`http://127.0.0.1:8175/api/health`
- 日常停启（保留数据卷）：`docker compose stop` / `docker compose start`
- 发布新 Tag 时同时自动构建多架构镜像（`linux/amd64`、`linux/arm64`）至 `ghcr.io/<owner>/sprouted:latest`。
- 自定义端口、局域网暴露、反向代理及数据备份恢复详见 [docs/self-hosting.md](./docs/self-hosting.md)。

---

### 3. 本地 Node.js + PostgreSQL 部署

需要 **Node.js `>= 22.18`**（推荐 Node 24 LTS）及已安装 **`pgvector`** 扩展的 **PostgreSQL 17**：

```bash
npm ci
cp .env.example .env
# 在 .env 中配置 POSTGRES_URL（或 POSTGRES_HOST / POSTGRES_DB / POSTGRES_USER / POSTGRES_PASSWORD）
```

- **开发模式（前后端同时启动，热更新）**：
  ```bash
  npm run dev -- --host 127.0.0.1 --open
  ```
- **生产模式**：
  ```bash
  npm run build
  npm start
  ```

> **可选 Office 分页预览**：宿主机运行后端时，安装 LibreOffice（Writer + Impress）即可启用 PPT/PPTX/DOC/DOCX 分页预览（Docker 镜像已内置）。详见 [docs/self-hosting.md](./docs/self-hosting.md)。

---

### 4. 免数据库快速预览模式

无需安装 PostgreSQL，记录保存在浏览器本地，适合快速体验：

```bash
npm ci
npm run dev -- --host 127.0.0.1 --open "/?demo=1"
```

如需生成最新单文件离线版 `preview.html`：

```bash
npm run preview:build
```

---

### 5. 静态演示包与 Cloudflare Workers

构建生产静态包并验证 Workers 产物（`dist/client/index.html`、`dist/server/index.js`、`dist/.openai/hosting.json`）：

```bash
npm run build
npm run test:sites
```

---

## 技术栈

- **前端**：React 19、Vite 6、Geist & Noto Sans SC 字体、Lucide 图标、PDF.js、Tesseract.js（OCR）、PDFKit（本地 A4 速查表生成）、KaTeX + Highlight.js。
- **后端**：Node.js + TypeScript（`server/`）、按账号加密的模型密钥管理、LibreOffice 后台分页转换队列、防 SSRF 校验的 AI 代理层。
- **数据库**：PostgreSQL 17 + `pgvector`（`db/postgres/`），自动建表迁移、文件内容去重与向量缓存。

## 相关文档

- [自托管部署、LibreOffice 与备份恢复指南](./docs/self-hosting.md)
- [AI 模型接入、本地模型与混合检索（RAG）说明](./docs/ai-settings.md)
- [品牌视觉标识与 SVG 资产规范](./brand-assets/sprouted-brand-report.svg)

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
