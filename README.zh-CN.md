<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./brand-assets/sprouted-lockup-bilingual-dark.svg" />
  <img src="./brand-assets/sprouted-lockup-bilingual-light.svg" width="370" alt="SproutEd · 学芽" />
</picture>

<p><a href="./README.md">English</a> · <strong>简体中文</strong></p>

<h3>在课件上划一句，问个明白。考前点一下高亮，接着上次的讨论。</h3>

<p>学芽是可自托管的 AI 学习助手。读课件、追问、用笔记出题，最后整理成可打印的 A4 速查表。</p>

<p>
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd-Windows-x64.zip"><strong>下载 Windows x64 完整版 · 免 Docker</strong></a> ·
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd.zip"><strong>下载 Docker 版 ZIP</strong></a> ·
  <a href="#快速开始"><strong>快速开始</strong></a> ·
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest">最新版本</a> ·
  <a href="https://github.com/Heng-gi/SproutEd/releases/latest/download/SHA256SUMS.txt">SHA-256 校验值</a> ·
  <a href="./LICENSE">MIT</a>
</p>

</div>

https://github.com/user-attachments/assets/b12326ae-c9fa-4600-8bd2-07bc8d51509c

## 快速开始

### Windows x64 · 解压即用

1. [**下载 Windows 完整版**](https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd-Windows-x64.zip)，选择「全部解压」，双击 `Start-SproutEd.bat`。包内自带前端、后端、Node.js、嵌入式 PostgreSQL（PGlite）、向量检索和 Office 转换器。
2. 浏览器会自动打开。注册本机账号，在「设置 → AI 模型 → 对话模型」接入自己的模型。安装包不含模型或密钥。
3. 使用时保留启动窗口，退出时回到窗口按回车。升级前先退出，再解压新版到新目录。

默认地址为 http://127.0.0.1:8176/，端口被占用时以窗口显示为准。账号、文件和设置保存在 `%LOCALAPPDATA%\SproutEd`，与 Docker 版分开。退出后可备份整个目录。

### Docker · Windows、macOS 和 Linux

[**下载 Docker 版 SproutEd.zip**](https://github.com/Heng-gi/SproutEd/releases/latest/download/SproutEd.zip) 并解压。包内包含前端、Node.js 后端、数据库初始化脚本，以及 Windows、macOS 和 Linux 的启动脚本。

**1. 启动 Docker。** 需要 Docker Compose v2 或更高版本。首次运行要联网下载依赖，Docker 会自动部署 PostgreSQL 17、pgvector 和用于 Office 文档分页预览的 LibreOffice。

**2. 在解压目录里启动学芽。**

| 系统 | 启动方法 |
| --- | --- |
| Windows | 双击 `start-docker.bat` |
| macOS / Linux | 在解压目录打开终端，运行 `bash start-docker.sh` |

首次启动会生成随机数据库密码并写入 `.env`，请保留这个文件。如果目录里已有 `.env`，脚本会沿用它，请确认 `POSTGRES_PASSWORD` 已填写。

**3. 打开 [学芽](http://127.0.0.1:8175/) 并注册账号。** 进入「设置 → AI 模型 → 对话模型 → 配置」，选好服务商，选择或填写模型 ID，按需填入密钥，点击「测试并保存」。

先上传一份课件，选中一个定义，问「能举个反例吗？」下次读到这里，点一下高亮就能接着聊。

> 支持 OpenAI 兼容接口、DeepSeek，以及本地的 Ollama、LM Studio。只配对话模型就能用关键词检索，[向量模型和重排序](./docs/ai-settings.md)可按需开启。使用云端模型时，问题和相关课程片段会发送给所选服务商。

## 从第一堂课到期末复习

- **读到哪，问到哪。** 左边看 PDF、PPT、Word、图片、Markdown 或纯文本，右边对照回答。选中原文提问，再选中回答里没懂的一句，单独开个分支追问。
- **点一下，找回当时的思路。** 点击课件高亮重看整段讨论，从回答里的引用跳回原页。记得概念却忘了在哪一讲？从知识图谱找回相关笔记和对话。
- **用自己的笔记考自己。** 让 AI 根据笔记出题，也可以导入老师的习题，写完答案再看批改反馈。考前只剩几天时，按 1–30 天安排冲刺计划，每天都有对应的课件、笔记和练习。
- **把重点带到一张 A4 上。** 选中定义或公式，点「加入速查表」。在预览里直接改内容、调栏数和字号，导出可打印的 A4 PDF。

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

<details>
<summary>从源码启动与本地开发</summary>

```sh
git clone --depth 1 https://github.com/Heng-gi/SproutEd.git sprouted
cd sprouted
```

克隆后，在项目根目录运行上面的 Docker 启动脚本即可。如需本地开发，安装 Node.js 22.18 或更高版本（推荐 24），并先[配置 PostgreSQL 与 pgvector](./docs/self-hosting.md#2-local--bare-metal-nodejs--postgresql)。

```sh
npm ci
npm run dev -- --host 127.0.0.1 --open
```

运行 `npm test` 做单元测试，再依次运行 `npm run build` 和 `npm run test:sites` 验证构建产物。

</details>

## 参考与致谢

学芽的设计参考了开源项目 [DeepTutor](https://github.com/HKUDS/DeepTutor) 和 AI 学习平台 [Hyperknow](https://www.hyperknow.io/)。感谢两个团队在 AI 辅助学习方面的探索。

[部署与备份](./docs/self-hosting.md) · [模型与检索配置](./docs/ai-settings.md) · [反馈问题](https://github.com/Heng-gi/SproutEd/issues) · [MIT 开源协议](./LICENSE)
