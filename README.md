# AILearner · 个人学习助手

AILearner 是一个课程学习助手。阅读课件时可以选中原文提问，再从高亮处找回相关对话。前端使用 React，后端使用 Node.js 和 TypeScript。数据存储和向量检索使用 PostgreSQL + pgvector。界面支持中文和英文。

[产品原型设计](docs/design.md) · [Docker 自托管](docs/self-hosting.md) · [开发与联调](docs/后端联调.md) · [36 张表的建表 SQL](db/postgres/001_initial.sql) · [AI 设置与课程检索数据库变更说明](docs/ai-database-migration.md)

**升级或修改数据库前，请先阅读 [数据库变更说明](docs/ai-database-migration.md)。** 开发者如需新增、修改或删除表、字段、索引或约束，须在同一提交中更新该说明，写清改动内容、对已有数据的影响及迁移和回退步骤。

## 部署和启动

### Docker 自托管（新部署）

在 `learning-assistant` 目录把 `.env.example` 复制为 `.env`，填写 `POSTGRES_PASSWORD`，然后运行：

```sh
docker compose up -d --build --wait
```

打开 [本机学习空间](http://127.0.0.1:4175/) 创建账号。Compose 同时启动应用和 PostgreSQL，自动初始化 pgvector，分别持久化数据库、上传文件和加密密钥。应用镜像已包含 LibreOffice。备份和端口设置见 [Docker 自托管指南](docs/self-hosting.md)。

### 在宿主机安装 Office 预览依赖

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

### 日常重启和更新

- **重启**　运行 `docker compose restart app`。
- **更新**　运行 `docker compose up -d --build --wait`，沿用原有数据卷。
- **开发**　按照 [开发与联调](docs/后端联调.md) 启动独立的 PostgreSQL 开发库。
- **离线看原型**　双击 `preview.html`。记录保存在当前浏览器。运行 `npm run preview:build` 可重新生成单文件。

## 页面与操作

1. **Home**：课程列表、创建课程、课程菜单、继续学习（只显示本人实际打开过的内容）。
2. **Course overview**：轻量课程概览、课程总结、知识入口、最近文档、四个快捷操作。
3. **Documents**：搜索、一级文件夹、类型筛选、列表/网格、上传/拖放、重命名、移动、归档、删除。
4. **Reading workspace**：默认等宽双栏、独立滚动、拖动/键盘调整分隔线、页码、缩放、最大化、对话历史。
5. **Conversation branches**：右栏显示当前对话，左栏默认显示直接上一级，可点「查看文档」右侧的箭头按对话名跳转，也可临时查看原文后返回。
6. **选中文字**可添加笔记、引用到当前输入框或发起追问。悬停在带笔记的原文上可以预览内容。仅有笔记时为浅紫色，笔记与高亮重合时为黄色加紫色下划线。
7. **Source references**：点击来源保留右侧聊天、切换左侧文档；每份示例文档分别保存页码。
8. **高亮**可关联多条对话。点重叠的文字可查看每条对话和原句。移除一处高亮时可保留对话，或将相关对话和追问一起移入回收站。
9. **Conversations**：按课程/文档分组、关键词搜索消息、展开子分支、重命名、归档、删除。
10. **Knowledge**：文档和对话标题下可添加、编辑、移除知识点关联。配置默认对话模型后，文档上传会生成可编辑、可勾选的知识点建议，对话结束一轮后会关联提及的知识点。
11. **Practice**：支持 PDF、PPT/PPTX、DOC/DOCX、TXT、Markdown、JPG/JPEG、PNG、WebP、BMP 和 GIF。扫描件和图片可用中英文 OCR。登录版用 LibreOffice 保留 Office 原页排版，并把提取的文字交给已配置的对话模型配对题目和原参考答案。用户可校对题目、答案和页码，保存后可展开原题资料查看图片和表格。也可手动录入、编辑单题、重命名题集或删除单题及题集，练习历史会继续保留。
12. **Summary**：编辑后保存新版本、版本查看、锁定、示例更新。
13. **Quick Ask**：用当前模型临时提问，支持多轮问答，也可转为正式聊天。
14. **Global search**：课程/文档/对话/知识搜索，支持 Ctrl/Cmd + K。
15. **Archive & Trash**：恢复已归档或删除的对象。
16. **Settings**：浅色/深色/跟随系统、文字尺寸、数据说明、ZIP + JSON 导出。
17. **Mobile**：基本导航，阅读与聊天按标签切换。

## 演示边界

- 用用户名和密码注册、登录。点侧栏底部的用户名，可以改名、改密码、退出登录或注销账号。注销需输入当前密码，确认后会删除该账号的学习记录和上传文件。首次提问可直接进入模型配置，选服务商、填写该平台的密钥并点「连接并使用」。问答和知识点提取会调用选中的模型。总结更新与主观题反馈仍为示例。
- 新账号有一门「数据库系统 · 示例」，包含一页 SQL 讲义、一条示例问答和一个知识点。每个账号单独保存自己的修改。
- 上传的 PDF 由内置的 PDF.js 阅读。登录版将原件保存在后端，重新打开可恢复页码和页内位置。原生文字页支持笔记、引用、追问和高亮，扫描页可提取文字供知识点与附件使用。
- 登录版用后端的 LibreOffice 将 PPT、PPTX、DOC 和 DOCX 转为分页预览，并保留可下载的原件。TXT 和 Markdown 在阅读区显示文字。
- 登录版按账号保存 AI 模型配置，API 密钥加密存放。备份数据库时请单独安全备份数据目录下的 `session.key`，默认路径为 `.local/session.key`。
- 输入框加号可以选择各课程的文档或添加本地附件，每条消息最多 4 份。本地附件仅保存在对话中，其他课程的资料以文字摘录随消息保存。模型会收到文档文字摘录。
- 高亮按文档和页码或对话和消息保存，并记录原文和起止位置。
- 历史对话支持按关键词、消息时间、课程和知识点检索。课程文档可开启混合检索，也可用已配置的聊天模型更新课程摘要。
- 上传课程文档后自动检测题目，审核后加入课堂练习。通过「添加练习 → 个性化出题」可用自然语言描述想练的题目，或请 AI 查找官方题源。联网题源需要配置 Brave Search。
- 回收站展示 30 天规则；原型不运行自动过期清理，不提供永久删除。
- ZIP 包含结构化 JSON，不包含上传文档二进制。
- 右上角可切换中英文，设置的“外观”可更改侧栏选中色。登录版将阅读字号和主题色随账号保存，界面语言保存在当前浏览器。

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
