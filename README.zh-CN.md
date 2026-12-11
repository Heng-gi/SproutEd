<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./brand-assets/sprouted-lockup-bilingual-light.svg" />
  <img alt="学芽 · SproutEd" src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="480" />
</picture>

<h3>面向整门课程的、紧贴原文的开源 AI 学习工作空间</h3>

<p>
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

<p>
  <a href="https://github.com/Heng-gi/AILearner/releases"><img src="https://img.shields.io/badge/Releases-下载压缩包-3CB084?style=flat-square&logo=github" alt="下载压缩包" /></a>
  <a href="./compose.yaml"><img src="https://img.shields.io/badge/Docker-一键部署-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" /></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/Node.js-22.18%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 22.18+" /></a>
  <a href="./db/postgres"><img src="https://img.shields.io/badge/PostgreSQL%2017-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 17 + pgvector" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-4C6694?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="#为什么做-sprouted学芽">产品定位</a> ·
  <a href="#核心亮点">核心亮点</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="./docs/self-hosting.md">自托管指南</a> ·
  <a href="./docs/ai-settings.md">AI 与 RAG 配置</a>
</p>

</div>

---

**SproutEd（学芽）** 把零散的课件、PDF、笔记和习题整合进一个安静、连贯的课程学习空间。

不需要在聊天框和讲义之间反复复制粘贴——你在课件或回答里划下的每一处高亮、批注、分支追问与练习题，都会牢牢锚定在原始页码上，随时可回溯、可沉淀。

<!--
  演示视频预留位：
  1. 在 GitHub 网页编辑本文件时，直接将 .mp4 / .mov 拖入此处即可自动生成内嵌播放器；
  2. 或将下方占位框替换为 Bilibili / YouTube 视频封面链接。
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
        <strong>演示视频 — 预留展位</strong>
        <br />
        <sub>用于展示完整学习闭环：双栏精读 → 划词分支追问 → 考前冲刺规划 → A4 速查表生成。</sub>
        <br /><br />
      </td>
    </tr>
  </table>
</div>

---

## 为什么做 SproutEd（学芽）？

通用 AI 聊天适合单次问答，却很难陪你把一门十几周的硬核课程真正学透、或者高效冲刺期末考。

| 传统 AI 聊天窗口 | **SproutEd（学芽）** |
| :--- | :--- |
| 单线长对话越聊越乱，想顺着某个细节深挖就打断主线 | **树状分支追问**，每一条讨论直接锚定到具体课件页码与原句 |
| 换个窗口就失忆，反复重新上传课件、丢失学习脉络 | 基于 **PostgreSQL + `pgvector`** 的**课程级混合检索与学习记忆** |
| 聊完就散，和刷题、复习、考前整理完全割裂 | **自动提取习题、AI 批改、一键生成可打印 A4 速查表**，全部回溯原页 |
| 绑定单一云端服务，数据难以掌控 | **完全开源自托管**，自由接入公网模型或本地 Ollama / LM Studio |

```mermaid
flowchart LR
  A["1. 导入课程资料<br/>PDF · PPTX · DOCX · 图片"] --> B["2. 双栏精读与分支追问<br/>原页排版 · 高亮 · 批注"]
  B --> C["3. 沉淀知识与记忆<br/>知识图谱 · 混合检索 RAG"]
  C --> D["4. 刷题巩固与考前输出<br/>原页习题 · A4 速查表"]
```

---

## 核心亮点

- **双栏原版精读**：左边看 **PDF、PPT/PPTX、DOC/DOCX、Markdown、TXT 或图片**（保留原页排版与图表），右边同步 AI 对话，告别切屏。
- **划词分支追问与原位标注**：选中课件或回答中的任意一段即可开启子分支追问、添加浅紫批注，点击高亮或引用编号一键跳回原页。
- **对话式课程规划 & 1–30 天考前冲刺**：和 AI 讨论确定学习节奏后再生成计划，冲刺模式按天打包每日笔记、来源课件与配套习题。
- **混合检索（Hybrid RAG）与课程记忆**：默认开箱即用关键词检索，配置 Embedding 后自动升级为 **`pgvector` 关键词 + 向量混合检索与重排序**，按课程沉淀知识图谱与薄弱点记忆。
- **原页溯源刷题 & A4 速查表导出**：自动从课件中提取题目（内置中英文 OCR），支持主观题批改，并可本地实时预览与导出**多栏横版 A4 PDF 复习速查表**。
- **自带模型与隐私可控**：**对话 / 向量 / 重排序**三类模型独立配置，支持 OpenAI 兼容服务及本地私有模型（Ollama、LM Studio、vLLM），密钥按账号服务端加密存储，支持随时导出全部数据。

---

## 快速开始

按你的使用场景任选一种方式：

### 方式一：零安装离线体验（GitHub Releases 直接下载）

前往 **[GitHub Releases](../../releases)** 下载 **`SproutEd-vX.Y.Z-offline-demo.zip`**，解压后直接双击 **`preview.html`** 即可在浏览器里体验完整界面，无需安装任何环境。

### 方式二：Docker Compose 一键自托管（推荐）

开箱内置 **SproutEd 后端与前端**、**PostgreSQL 17 + `pgvector`** 以及 **LibreOffice（含中文字体，支持 PPT/Word 分页预览）**：

```bash
git clone https://github.com/Heng-gi/AILearner.git sprouted
cd sprouted
cp .env.example .env   # 编辑并填写 POSTGRES_PASSWORD
docker compose up -d --build --wait
```

浏览器打开 **`http://127.0.0.1:8175/`** 注册账号，进入「设置 → AI 模型」填好密钥即可开始学习。

> **不想 `git clone`？** 可直接从 **[GitHub Releases](../../releases)** 下载 **`SproutEd-vX.Y.Z-portable.zip`**，解压后运行 `./start-docker.sh`（macOS/Linux）或双击 `start-docker.bat`（Windows）。发布新 Tag 时也会自动构建多架构镜像推送至 `ghcr.io/<owner>/sprouted:latest`。

### 方式三：本地 Node.js 启动（开发 / 免数据库预览）

需要 **Node.js `>= 22.18`**（推荐 Node 24 LTS）：

```bash
# 免数据库快速预览（数据保存在本地浏览器）
npm ci
npm run dev -- --host 127.0.0.1 --open "/?demo=1"
```

```bash
# 连接本机 PostgreSQL 17 + pgvector 完整版（在 .env 中填写 POSTGRES_URL）
npm ci
npm run dev -- --host 127.0.0.1 --open
```

<details>
<summary><strong>更多构建与分发命令</strong>（生产模式、本地打包 Release ZIP、静态站点 / Workers）</summary>

```bash
npm run build            # 服务端类型检查 + 构建生产前端与 Sites 产物
npm start                # 启动生产 Node.js 服务
npm run preview:build    # 重新生成单文件离线版 preview.html
npm run package:release  # 本地一键打包 release/*.zip 与 SHA256SUMS.txt
npm run test:sites       # 校验 Cloudflare Workers / Sites 产物
```

</details>

---

## 技术栈与进阶文档

- **技术栈**：React 19 · Vite 6 · Node.js & TypeScript · PostgreSQL 17 + `pgvector` · PDF.js · LibreOffice · Tesseract.js · PDFKit
- **进阶文档**：[自托管、LibreOffice 与备份恢复指南](./docs/self-hosting.md) · [AI 模型接入、本地模型与 RAG 配置](./docs/ai-settings.md) · [品牌视觉标识与 SVG 资产规范](./brand-assets/sprouted-brand-report.svg)

## 开源协议

基于 [MIT License](./LICENSE) 开源。
