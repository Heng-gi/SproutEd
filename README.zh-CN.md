<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <img src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="370" alt="SproutEd · 学芽" />
</picture>

<p><a href="./README.md">English</a> · <strong>简体中文</strong></p>

<h3>在课件上划一句，问个明白。考前点一下高亮，接着上次的讨论。</h3>

<p>学芽是可自托管的 AI 学习助手。读课件、追问、用笔记出题，最后整理成可打印的 A4 速查表。</p>

<p>
  <a href="https://github.com/Heng-gi/AILearner/releases/download/v1.0.1/SproutEd-v1.0.1-offline-demo.zip"><strong>下载离线体验版</strong></a> ·
  <a href="#用-docker-部署"><strong>Docker 部署</strong></a> ·
  <a href="https://github.com/Heng-gi/AILearner/releases/latest">最新版本</a> ·
  <a href="./LICENSE">MIT</a>
</p>

</div>

https://github.com/user-attachments/assets/b12326ae-c9fa-4600-8bd2-07bc8d51509c

## 不用安装，先试一道题

[下载离线体验包](https://github.com/Heng-gi/AILearner/releases/download/v1.0.1/SproutEd-v1.0.1-offline-demo.zip)，解压后用浏览器打开 `preview.html`。看示例课程无需注册，也不用配置数据库或 API 密钥。

打开 **「数据库系统 · 示例」** 里的 **「示例问答 · 这条 SQL 会返回哪些行和列？」**。把 `SELECT name` 改成 `SELECT id, name`，查到的学生会变吗？点回答里的出处，跳回讲义，看看决定保留哪些学生的 `WHERE` 条件有没有变。

## 从第一堂课到期末复习

- **读到哪，问到哪。** 左边看 PDF、PPT、Word、图片、Markdown 或纯文本，右边对照回答。选中原文提问，再选中回答里没懂的一句，单独开个分支追问。
- **点一下，找回当时的思路。** 点击课件高亮重看整段讨论，从回答里的引用跳回原页。记得概念却忘了在哪一讲？从知识图谱找回相关笔记和对话。
- **用自己的笔记考自己。** 让 AI 根据笔记出题，也可以导入老师的习题，写完答案再看批改反馈。考前只剩几天时，按 1–30 天安排冲刺计划，每天都有对应的课件、笔记和练习。
- **把重点带到一张 A4 上。** 选中定义或公式，点「加入速查表」。在预览里直接改内容、调栏数和字号，导出可打印的 A4 PDF。

## 用 Docker 部署

要保存自己的课程、账号和上传资料，请安装 **Docker 和 Docker Compose v2 或更高版本**。部署时会一并安装 PostgreSQL 17、pgvector 和用于 Office 文档分页预览的 LibreOffice。首次构建需要联网。

**1. 获取项目。** [下载并解压完整部署包](https://github.com/Heng-gi/AILearner/releases/download/v1.0.1/SproutEd-v1.0.1-portable.zip)，或用 Git 克隆仓库。

```sh
git clone --depth 1 https://github.com/Heng-gi/AILearner.git sprouted
cd sprouted
```

**2. 启动 Docker。** 在解压或克隆得到的项目目录里运行启动脚本。

| 系统 | 启动方法 |
| --- | --- |
| Windows | 双击 `start-docker.bat` |
| macOS / Linux | 在终端运行 `bash start-docker.sh` |

首次启动会生成随机数据库密码并写入 `.env`，请保留这个文件。如果目录里已有 `.env`，脚本会沿用它，请确认 `POSTGRES_PASSWORD` 已填写。

**3. 打开 [学芽](http://127.0.0.1:8175/) 并注册账号。** 进入「设置 → AI 模型 → 对话模型 → 配置」，选好服务商，填写模型 ID 和所需的密钥，点击「测试并保存」。

支持 OpenAI 兼容接口、DeepSeek，以及本地的 Ollama、LM Studio。只配对话模型就能用关键词检索，[向量模型和重排序](./docs/ai-settings.md)可按需开启。使用云端模型时，问题和相关课程片段会发送给所选服务商。

<details>
<summary>手动部署、修改端口和启动排查</summary>

如需自行配置，首次启动前将 `.env.example` 复制为 `.env`，为 `POSTGRES_PASSWORD` 设置独立密码。然后在项目目录运行以下命令。

```sh
docker compose up -d --build --wait
docker compose ps
```

- **检查服务。** 打开[健康检查页](http://127.0.0.1:8175/api/health)，应能看到 `ok` 和 `postgresql`。启动失败时用 `docker compose logs --tail=80 app postgres` 查看日志。
- **端口被占用。** 在 `.env` 里添加 `AILEARNER_PORT=8176`，重新运行启动命令，访问 [8176 端口](http://127.0.0.1:8176/)。默认只允许本机访问。
- **日常启停。** 用 `docker compose stop` 停止，`docker compose start` 恢复。迁移前请[同时备份数据库和上传文件](./docs/self-hosting.md#5-backup--restore)。

</details>

## 本地开发

只体验浏览器版，安装 Node.js 22.18 或更高版本即可，推荐使用 Node.js 24。

```sh
npm ci
npm run dev -- --host 127.0.0.1 --open "/?demo=1"
```

运行 `npm test` 做单元测试，再依次运行 `npm run build` 和 `npm run test:sites` 验证构建产物。完整后端配置见 [Node.js 和 PostgreSQL 部署指南](./docs/self-hosting.md#2-local--bare-metal-nodejs--postgresql)。

[部署与备份](./docs/self-hosting.md) · [模型与检索配置](./docs/ai-settings.md) · [反馈问题](https://github.com/Heng-gi/AILearner/issues) · [MIT 开源协议](./LICENSE)
