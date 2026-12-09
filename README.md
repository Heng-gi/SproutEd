# AILearner · 个人学习助手

AILearner 是一个课程学习助手。阅读课件时可以选中原文提问，再从高亮处找回相关对话。前端使用 React，后端使用 Node.js 和 TypeScript。数据存储和向量检索使用 PostgreSQL + pgvector。界面支持中文和英文。

## 快速启动

在项目根目录打开终端。

| 启动方式 | 环境要求 | 默认地址 |
| --- | --- | --- |
| [预览版](#预览版) | Node.js | [示例课程](http://127.0.0.1:5173/?demo=1) |
| [Mac 本机版](#mac-版) | Node.js、Postgres.app | [本机登录页](http://127.0.0.1:5173/) |
| [Docker 版](#docker-版) | Docker Compose | [Docker 登录页](http://127.0.0.1:8175/) |

预览版免登录，记录保存在浏览器里。Mac 本机版和 Docker 版支持注册登录，课程和对话保存在 PostgreSQL 中。

### 预览版

需要 [Node.js](https://nodejs.org/) 22.18 或更高版本，推荐 24。首次启动或依赖更新后，先执行 `npm ci`。

```sh
npm run dev -- --host 127.0.0.1 --open "/?demo=1"
```

手动访问时保留网址末尾的 `?demo=1`。按 `Ctrl+C` 停止服务。

离线预览可双击 `preview.html`。这个文件只包含上次打包的内容，更新源码后可运行 `npm run preview:build` 重新生成。

### Mac 版

第一次运行登录版，需要先完成 [Mac 首次配置](docs/后端联调.md#mac-首次配置)：安装并初始化 Postgres.app，创建 `ailearner_local` 数据库，在项目根目录的 `.env` 中设置 `POSTGRES_URL`。应用首次连接时自动建表。

如果已经通过 Homebrew 配好了 PostgreSQL 17、与 17 匹配的 pgvector 扩展和项目库，可用 `brew services start postgresql@17` 启动数据库。它会随当前 Mac 用户登录自动运行。项目默认连接本机 5432 端口，数据库名和用户名均为 `ailearner`。使用这组默认值且本机认证允许连接时，可跳过 `.env` 配置。

日常使用时，确认所用数据库已运行（Postgres.app 用户先打开应用），然后在项目目录执行：

```sh
npm run dev -- --host 127.0.0.1 --open
```

前后端同时启动，访问地址以终端的 `Local` 为准。注册后，在「设置 → AI 模型」配置问答服务。按 `Ctrl+C` 停止应用。

**网页显示「无法连接后端」时**，在终端显示的 `Local` 地址后加上 `/api/health`。如果返回「无法连接项目数据库」，说明 API 已经启动。检查 Postgres.app 是否运行，以及 `.env` 中的库名和端口是否正确。修改 `.env` 后需要重启 npm 命令。只体验界面时，在同一地址后加上 `/?demo=1` 即可。

### Docker 版

启动 Docker。首次部署时将 `.env.example` 复制为 `.env`，填写 `POSTGRES_PASSWORD`。

```sh
docker compose up -d --build --wait
```

更新代码后重新执行上述命令。日常启停使用 `docker compose start` 和 `docker compose stop`。端口设置和备份步骤见 [Docker 自托管](docs/self-hosting.md)。

**从旧版升级**　当前版本使用全量建表脚本，旧版的 PostgreSQL 数据库需要单独迁移。请保留旧库、上传文件和密钥，用新的空库启动。旧版 Docker 项目名和卷名也有变化，具体见 [升级说明](docs/self-hosting.md#从旧版升级)。

## 项目文档

[产品原型设计](docs/design.md) · [开发与联调](docs/后端联调.md) · [建表与迁移 SQL（42 张表和 1 个视图）](db/postgres) · [数据库表结构对比与演进说明](docs/数据库表结构对比与演进说明.md)

修改数据库前请先阅读表结构说明。新增、修改或删除表、字段、索引或约束时，在同一提交中更新说明，写清对已有数据的影响、迁移和回退步骤。

## 页面与操作

1. **首页** 在「打造课程」上传资料或选择已有课程，选择正常上课或考前冲刺（1–30 天）。点「和 AI 讨论计划」后可以继续追问或调整安排，确认后才生成课程。返回首页可以继续讨论，刷新页面会清除未确认的草稿。未配置模型时可用本地大纲。「即时协助」的对话只有保存到课程后才会进入历史记录。
2. **我的课程** 点击课程卡片进入概览。按天或按章打开课件、做自测题、查看参考答案并勾选完成。下次打开时从第一个未完成的任务继续。
3. **Documents**：搜索、一级文件夹、类型筛选、列表/网格、上传/拖放、重命名、移动、归档、删除。
4. **Reading workspace**：默认等宽双栏、独立滚动、拖动/键盘调整分隔线、页码、缩放、最大化、对话历史。
5. **Conversation branches**：右栏显示当前对话，左栏默认显示直接上一级，可点「查看文档」右侧的箭头按对话名跳转，也可临时查看原文后返回。
6. **选中文字**可添加笔记、引用到当前输入框或发起追问。悬停在带笔记的原文上可以预览内容。仅有笔记时为浅紫色，笔记与高亮重合时为黄色加紫色下划线。
7. **参考来源**　点击回答里能匹配到课件的引用编号，左侧跳到原文页，右侧保留对话。
8. **高亮**可关联多条对话。点重叠的文字可查看每条对话和原句。移除一处高亮时可保留对话，或将相关对话和追问一起移入回收站。
9. **Conversations**：按课程/文档分组、关键词搜索消息、展开子分支、重命名、归档、删除。
10. **Knowledge**：文档和对话标题下可添加、编辑、移除知识点关联。配置默认对话模型后，文档上传会生成可编辑、可勾选的知识点建议，对话结束一轮后会关联提及的知识点。
11. **Practice**：支持 PDF、PPT/PPTX、DOC/DOCX、TXT、Markdown、JPG/JPEG、PNG、WebP、BMP 和 GIF。扫描件和图片可用中英文 OCR。登录版用 LibreOffice 保留 Office 原页排版，并把提取的文字交给已配置的对话模型配对题目和原参考答案。用户可校对题目、答案和页码，保存后可展开原题资料查看图片和表格。也可手动录入、编辑单题、重命名题集或删除单题及题集，练习历史会继续保留。
12. **课程总结**　手动编辑当前总结，或连接模型后根据课件重新生成。
13. **Quick Ask**：用当前模型临时提问，支持多轮问答，也可转为正式聊天。
14. **Global search**：课程/文档/对话/知识搜索，支持 Ctrl/Cmd + K。
15. **Archive & Trash**：恢复已归档或删除的对象。
16. **设置**　调整主题和字号，配置 AI 模型，导出数据。登录后可在「隐私与数据」查看文件去重、检索缓存和对话记忆的使用情况。
17. **Mobile**：基本导航，阅读与聊天按标签切换。

## 演示边界

- 用用户名和密码注册、登录。点侧栏底部的用户名，可以改名、改密码、退出登录或注销账号。注销需输入当前密码，确认后会删除该账号的学习记录和上传文件。首次提问可直接进入模型配置，选服务商、填写该平台的密钥并点「连接并使用」。问答、知识点提取、课程总结和主观题反馈会调用选中的模型。
- 新账号有一门「数据库系统 · 示例」，包含一页 SQL 讲义、一条示例问答和一个知识点。每个账号单独保存自己的修改。
- 上传的 PDF 由内置的 PDF.js 阅读。登录版将原件保存在后端，重新打开可恢复页码和页内位置。原生文字页支持笔记、引用、追问和高亮，扫描页可提取文字供知识点与附件使用。
- 登录版用后端的 LibreOffice 将 PPT、PPTX、DOC 和 DOCX 转为分页预览，并保留可下载的原件。TXT 和 Markdown 在阅读区显示文字。
- 登录版按账号保存 AI 模型配置，API 密钥加密存放。备份数据库时请单独安全备份数据目录下的 `session.key`，默认路径为 `.local/session.key`。
- 输入框加号可以选择课程文档或本地附件，也可以直接粘贴截图。每条消息最多 4 份附件。模型会收到文档文字摘录，支持图片的模型还可以接收图片内容。
- 高亮按文档和页码或对话和消息保存，并记录原文和起止位置。
- 历史对话支持按关键词、消息时间、课程和知识点检索。课程文档可开启混合检索，也可用已配置的聊天模型更新课程摘要。
- 上传课程文档后自动检测题目，审核后加入课堂练习。通过「添加练习 → 个性化出题」可用自然语言描述想练的题目，或请 AI 查找官方题源。默认从维基教科书搜题。服务器配置 `BRAVE_SEARCH_API_KEY` 后可搜索更多公开题源。冲刺计划缺题时，AI 根据当天笔记补题。
- 回收站支持恢复，也可以选中项目并确认彻底删除。
- ZIP 包含结构化 JSON，不包含上传文档二进制。
- 右上角可切换中英文，设置的“外观”可更改侧栏选中色。登录版将阅读字号和主题色随账号保存，界面语言保存在当前浏览器。

## 可选功能： PPT 和 Word 分页预览

LibreOffice 只需装在**运行 Node.js 后端的机器或容器**。浏览器用户无需安装。宿主机开发时在宿主机安装 LibreOffice，自托管应用镜像已包含它。

- **Windows** 从官网下载并安装 LibreOffice。安装在默认位置时可用下方命令确认。[LibreOffice 下载](https://www.libreoffice.org/download/) [Windows 命令行说明](https://help.libreoffice.org/latest/en-GB/text/shared/guide/start_parameters.html?System=WIN)
- **macOS** 从官网下载，将 LibreOffice 放入「应用程序」。[LibreOffice 下载](https://www.libreoffice.org/download/)
- **Debian 或 Ubuntu** 安装 Writer 和 Impress，然后运行 `soffice --version` 确认。[Debian 软件包说明](https://packages.debian.org/stable/libreoffice)

```powershell
# Windows PowerShell
& "$env:ProgramFiles\LibreOffice\program\soffice.com" --version
```

```sh
# macOS
/Applications/LibreOffice.app/Contents/MacOS/soffice --version
```

```sh
# Debian 或 Ubuntu
sudo apt update
sudo apt install libreoffice-writer libreoffice-impress
soffice --version
```

默认安装位置通常无需额外配置。自定义安装位置可在 `.env` 设置 `AILEARNER_SOFFICE`，填写实际可执行文件的完整路径：

```dotenv
AILEARNER_SOFFICE="C:/Program Files/LibreOffice/program/soffice.com"
```

应用启动和 PDF 阅读无需 LibreOffice。它用于生成 PPT、PPTX、DOC 和 DOCX 的分页预览。缺少 LibreOffice 时，页面会显示预览提示，原件仍可下载。

Office 文档上传后在后台排队生成分页预览。大型课件首次生成可能需要几十秒。成功后后端会保存预览，下次可以直接打开。

预览生成期间可返回文档列表。右下角「后台任务」显示进度，点击完成通知可打开原文档。练习导入时点「转到后台继续」，提取完成后可从同一入口返回校对。练习草稿和提取进度保留在当前标签页，保存到课程后才会随账号同步。

## 视觉依据

- 桌面阅读页采用双栏布局。左侧显示课件或上一级对话，右侧显示当前对话。
- 排版参考开源项目 DeepTutor，使用本地 Geist 字体、Lucide 图标和浅灰色分隔线。主按钮随浅色或深色主题使用黑白配色。
- 主对话正文 17px、约 1.85 行高；可在设置中调整。
- DeepTutor 源码参考：
  - https://github.com/HKUDS/DeepTutor/blob/main/web/app/layout.tsx
  - https://github.com/HKUDS/DeepTutor/blob/main/web/app/globals.css
  - https://github.com/HKUDS/DeepTutor/blob/main/web/package.json
- 本项目是独立实现，没有复制 DeepTutor 组件源码，也不使用其标识。
- 课程首页的邮票/票券式课程封面卡片视觉创意参考了 [Hyperknow](https://agent.hyperknow.io/)，由本项目独立编写 `src/components/CourseTicketCard.jsx` 与自定义 SVG 学科插画，未复制任何第三方前端代码或素材。

## 验证

`npm test` 检查前端逻辑和静态演示包；`npm run test:db` 通过 HTTP 调用后端，在所选数据库中核对关联、进度、成绩、账号隔离和混合检索。 `npm run typecheck:server` 单独检查 TypeScript 后端。原型视觉记录见 `qa/` 与 `design-qa.md`。

模型连接、默认模型和 RAG 参数的操作说明与数据库字段映射见 [AI 模型与 RAG 配置](docs/ai-settings.md)。
