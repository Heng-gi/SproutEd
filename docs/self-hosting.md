# Docker 自托管

## 启动新实例

在 `learning-assistant` 目录执行。安装并启动 Docker 后，复制 `.env.example` 为 `.env`，填写独立的 `POSTGRES_PASSWORD`，然后运行：

```sh
docker compose up -d --build --wait
```

打开 [本机学习空间](http://127.0.0.1:4175/) 创建账号。[健康检查](http://127.0.0.1:4175/api/health) 返回 `{"status":"ok","database":"postgresql"}` 后可用。默认只在本机发布应用端口，数据库只在 Compose 网络内可访问。可通过 `AILEARNER_PORT` 设置宿主机端口，通过 `AILEARNER_BIND` 设置监听地址。

应用镜像带有 LibreOffice，原件、分页预览和用于登录及解密 AI 密钥的 `session.key` 存在 `ailearner-files` 卷，数据库存在 `ailearner-postgres` 卷。服务启动时自动执行尚未应用的迁移。更新代码后再次执行启动命令即可构建新版本并复用卷。

Office 转换使用应用内的有界队列和独立的 LibreOffice 进程。重启后，已完成的预览仍可打开，未完成的预览可从原件重新请求。练习导入草稿由当前浏览器标签页管理。混合检索按需生成向量并保存到 PostgreSQL，向量缓存有独立的内容和模型校验。

## 联网题源

在服务器环境或 Compose 的 `.env` 中设置 `BRAVE_SEARCH_API_KEY`，并重新创建应用服务。登录后，在「课堂练习 → 添加练习 → 个性化出题」用自然语言要求 AI 查找官方题源。AI 会整理相关公开关键词并交给 Brave Search，结果显示原始链接，也可作为原创出题参考。

## 备份与恢复

备份需要同时包含数据库和文件卷。短暂停止应用可避免数据库转储和原件副本落在不同的写入时点。下面的命令生成数据库归档和文件副本：

```sh
docker compose stop app
docker compose exec -T postgres pg_dump -U ailearner -d ailearner -Fc -f /tmp/ailearner.dump
docker compose cp postgres:/tmp/ailearner.dump ./ailearner.dump
docker compose cp app:/var/lib/ailearner ./ailearner-files-backup
docker compose start app
```

请限制数据库归档和文件副本的访问权限。恢复演练应使用独立的 Compose 项目和空卷，先仅启动数据库，使用 `pg_restore` 写入空库，再把整个文件副本恢复到文件卷。文件应由应用容器的 `node` 用户可读写。应用启动后核对账号登录、打开原件和调用已保存的模型。日常停机或重启请保留卷，`docker compose down -v` 会删除卷。

## 宿主机开发和外部数据库

本机开发可使用 [开发与联调](后端联调.md) 中的独立 PostgreSQL 实例。外部部署通过 `POSTGRES_URL`，或 `POSTGRES_HOST`、`POSTGRES_PORT`、`POSTGRES_DB`、`POSTGRES_USER`、`POSTGRES_PASSWORD` 设置连接。数据库需要安装 pgvector，启动账号需要执行迁移的权限。用 `AILEARNER_DATA_DIR` 指定宿主机的文件存储目录。

## 后端结构与验证

- `server/start.ts` 启动 Node.js HTTP 服务并分发静态页面和 API。
- `server/api.ts` 连接现有业务模块。 `api-contracts.ts` 定义会话、工作区保存、预览和错误等接口类型。
- `server/document-files.ts` 处理原件传输和预览权限。 `office-preview.ts` 负责后台转换。
- `server/connection.ts` 管理数据库选择和事务。 `postgres.ts` 负责 PostgreSQL 连接和迁移，`postgres-embeddings.ts` 负责向量缓存和相似度查询。工作区映射、账号和模型配置也由 TypeScript 模块处理。

`npm run test:db` 通过 HTTP 测试当前配置的数据库。请专门使用测试库和独立的 `AILEARNER_DATA_DIR`。`npm run build` 包括 TypeScript 后端检查，也会生成供 Sites 使用的静态演示包。
