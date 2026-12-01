# 数据库迁移与历史变更说明

本文汇总此前的数据库变更和当前迁移步骤，便于数据库维护人员核对。部署或升级当前版本，请使用 [PostgreSQL + pgvector 迁移说明](#当前版本--postgresql--pgvector-数据库迁移)。如需补查此前未同步的表结构变化，请查看 [MySQL 历史变更记录](#mysql-历史变更记录)。

## 当前版本 · PostgreSQL + pgvector 数据库迁移

AILearner 已从 MySQL 迁移到 **PostgreSQL + pgvector**。自托管默认使用 PostgreSQL 17 和 pgvector 0.8.2。使用外部 PostgreSQL 时，数据库服务器需要安装 pgvector，并允许迁移账号在目标库中启用 `vector` 扩展。编号 SQL 只适用于 PostgreSQL。应用启动时执行的迁移不会搬运旧 MySQL 实例的数据。

应用启动时，在同一个事务和数据库锁内按文件名顺序执行 [迁移目录](../db/postgres/) 中的 SQL 文件。成功执行的版本记录在 `ailearner_migrations`，重启时跳过已记录的版本。

### 迁移清单

- [001_initial.sql](../db/postgres/001_initial.sql) 创建 36 张业务表，启用 pgvector，定义主键、外键、唯一约束和检查约束。应用将时间按 UTC 保存。
- [002_defer_message_parent.sql](../db/postgres/002_defer_message_parent.sql) 允许批量导入显式延迟消息父链的外键检查。正常事务按语句立即检查。已有消息及其关联保持有效。
- [003_question_provenance.sql](../db/postgres/003_question_provenance.sql) 为现有的 `question_sources` 增加可空的 `ui_meta JSONB` 列。业务表总数仍为 36。

### 003 · 课堂练习题源与答案溯源

新增的 `question_sources.ui_meta` 记录参考题 ID、网页原始链接、发布机构、检索时间、生成模型、答案来源类别，以及可以定位时的答案页码。题目来源文档和题目页码继续保存在 `document_id` 和 `page_number`。旧来源记录的新增列可以为 `NULL`，无需回填。此次未新增表、索引或约束，也无需重建已有向量索引。

已确认的课程记忆写入现有的 `courses.ui_meta`，文档提取进度与页码偏移写入 `documents.ui_meta`，父级对话摘要写入 `conversations.ui_meta`。检索分段的页码和幻灯片编号使用 `document_chunks` 的现有列。上传文档统一自动检测题目，之前保存的课程检测开关可留在 `courses.ui_meta` 中，无需清理。这些变更无需额外 DDL。

### 工作区全文搜索、学习记忆与 AI 判题

本次沿用现有 36 张业务表，扩展 JSONB 内容和既有列的写入逻辑。迁移清单仍到 `003_question_provenance.sql`，升级时无需执行额外 SQL。

| 现有表与列 | 本次数据变更 |
| --- | --- |
| `users.preferences` | `learningProfile` 保存跨课程的学习偏好、理解习惯和个性化要求。用户编辑的值优先于对话中提取的偏好。 |
| `courses.ui_meta` | `learningNotes` 保存课程学习笔记，`masteryNotes` 保存用户对掌握情况、遗漏点和难点的补充。沿用 `summaries`，应用读取首条，新生成或手动保存时写入一份当前摘要。 |
| `documents.ui_meta`、`document_chunks` | `fullTextIndexed` 标记已完成全文提取，`summaryPending` 标记等待纳入课程摘要的文档，`studyStatus` 保存用户设置的学习状态。正文仍按段写入 `document_chunks.content`，页码使用已有列。 |
| `conversations.ui_meta` | `learningConclusion` 保存对话形成的结论，`conclusionEdited` 标记手动编辑，`conclusionThrough` 记录已归纳到的消息。 |
| `question_attempts`、`mistake_records` | 主观题使用现有的 `feedback`、`score` 和 `is_correct` 列。正确、部分正确、有误分别记 100、50、0 分，无法判定的作答保留反馈且分数为空。低于 100 分的已评分作答进入错题记录。 |

**已有数据。** 新增 JSONB 键可以缺省。旧课程继续读取原有摘要的首条，旧文档在原件可用时由应用重新提取已识别为截断的正文。历史对话可在打开课程学习记忆后用已配置的 Chat 模型补充结论。历史作答沿用已保存的评分，无需批量回填。

**升级与回退。** 按 [自托管备份流程](self-hosting.md#备份与恢复) 备份后更新应用即可。回退应用时沿用同一数据库，旧版修改相关记录时可能覆盖它无法识别的元数据。需要完整恢复到升级前状态时，使用升级前的数据库和文件卷备份。

### 模型配置与检索

`workspace_ai_settings` 为每个账号保存一行配置。更新时检查 `revision`，防止旧页面覆盖已保存的配置。密钥以加密后的记录保存在 `credentials`，工作区接口只返回已保存密钥的连接 ID。备份时应同时保留数据目录中的 `session.key`，恢复时用它解密原有密钥。

`rag_chunk_embeddings.embedding` 用 pgvector 的 `vector` 类型存储文档分段向量。缓存保存模型指纹、分段文本的 SHA-256、维数和最近索引时间。检索先按账号和课程过滤候选，文档对话还限定在当前文档及明确附加的同课程文档。混合检索核对模型指纹和文本哈希后在 PostgreSQL 中计算向量相似度。关键词检索直接使用已提取的正文。向量按需生成，分段永久删除时相应缓存被级联清除。

### 变更与核对

表、列、索引或约束发生变化时新增一个编号迁移，并在本页记录影响及回退步骤。升级前按 [自托管备份流程](self-hosting.md#备份与恢复) 保存 PostgreSQL 和文件卷。

已有 PostgreSQL 实例启动新版后会自动执行尚未应用的迁移。升级后应在迁移记录中看到 `003_question_provenance.sql`，确认 `vector` 扩展已启用，且新增列显示为可空的 `jsonb`。

```sql
SELECT version FROM ailearner_migrations ORDER BY version;
SELECT extversion FROM pg_extension WHERE extname = 'vector';
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name = 'question_sources'
  AND column_name = 'ui_meta';
SELECT count(*) AS indexed_chunks FROM rag_chunk_embeddings;
```

新库的向量缓存初始为空。仅回退到上一版 PostgreSQL 应用时，可以保留新增列和迁移记录，后续重新升级仍能读取已保存的题源信息。若需要恢复到升级前的完整状态，在独立实例中恢复数据库与文件卷备份，并验证登录、原件与模型配置后再切换流量。

## MySQL 历史变更记录

以下保留旧 MySQL 版本的完整变更说明，包括当时的建表、核对与回退 SQL。文中的表数变化（34 → 35 → 36）对应当时的版本。示例 SQL 及旧版建表脚本仅适用于相应的 MySQL 实例，请勿在当前 PostgreSQL 库执行。

### 练习导入与管理

练习导入沿用现有 36 张表，无 DDL 迁移。每次导入的原件在课程的 `documents` 中登记一次，文件和 Office PDF 预览沿用文件目录。每题通过现有 `question_sources.document_id` 和 `page_number` 引用原件和页码，题目与答案仍分别写入 `questions` 和 `question_answers`。题集名称沿用 `question_collections.name`。删除题目或题集使用已有的 `questions.deleted_at`，同时移除题目的收藏关系。已完成的会话和作答记录原样保留，原始文档仍可在课程文档中查看。此次没有新增、删除或重命名表、列、索引或约束。

### 本次变更 · AI 设置与密钥

数据库从 **35 张表增加到 36 张表**。本次只新增 `workspace_ai_settings`。旧表、旧列、旧索引、旧约束和数据均无需修改、删除或回填。已部署过混合检索的实例只需执行此次新增表 DDL。下面的 `rag_chunk_embeddings` 是上一轮 34 → 35 张表的变更。

| 字段 | MySQL 类型与约束 | 内容 |
| --- | --- | --- |
| `user_id` | `CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY` | 账号主键，同时外键关联 `users.user_id`。一个账号最多一行，注销账号时 `ON DELETE CASCADE` |
| `revision` | `INT UNSIGNED NOT NULL` | 首次保存为 1，每次保存加 1，用于拒绝旧页面覆盖最新模型设置 |
| `configuration` | `JSON NOT NULL` | 服务连接、模型及用途、默认模型和 RAG 参数。每条连接保存一次服务地址和认证方式，关联模型只保存连接 ID |
| `credentials` | `JSON NOT NULL` | 以连接 ID 为键存储密文，每个连接最多一个密钥。无密钥时为 `{}`。密文使用 AES-256-GCM，版本 v1 采用 `nonce.tag.ciphertext` 三段 Base64URL |
| `updated_at` | `DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | 最近一次实际写入的时间，数据库连接使用 UTC |

新表使用 InnoDB、utf8mb4。除账号主键外没有额外索引，主键也满足外键的索引要求。配置和密文在同一事务中写入。修改连接地址、协议或认证方式时，如果没有同时保存新密钥，原密钥会被移除。删除连接移除该连接的密文，注销账号删除整行。应用从部署目录的 `session.key` 通过 HKDF 派生加密密钥，密文校验绑定账号、连接 ID、规范化地址、协议和认证方式。工作区接口只返回配置和已保存密钥的连接 ID，导出不包含密钥。请备份 MySQL 的同时单独安全备份 `AILEARNER_DATA_DIR/session.key`（默认 `.local/session.key`），在迁移部署或恢复时使用原文件。失去该文件后，用户需要重新填写密钥。

后端启动时自动执行 [schema.sql](https://github.com/Heng-gi/AILearner/blob/58e382f7b5f80b6a76b2dac804bea189d5ed6dfb/db/schema.sql)，已有库也可由数据库负责人单独执行 `CREATE TABLE IF NOT EXISTS workspace_ai_settings`。旧登录版仍可从原浏览器读取旧配置，在首次保存 AI 设置时写入服务端。旧版仅保存在页面内存的密钥需重新填写一次。PPTX 预览缓存保存在原件目录，预览改动不涉及数据库。

```sql
SHOW CREATE TABLE workspace_ai_settings;
SELECT COUNT(*) AS configured_accounts FROM workspace_ai_settings;
SELECT COUNT(*) AS orphan_settings
FROM workspace_ai_settings AS a
LEFT JOIN users AS u ON u.user_id = a.user_id
WHERE u.user_id IS NULL;
```

升级后初始 `configured_accounts` 为 0。保存模型设置后可核对计数和重登后的模型调用，`orphan_settings` 应为 0。回退应用版本可保留新表，供以后升级恢复设置。确需移除表时，先备份表和原加密文件，再由数据库负责人在停用新版后执行 `DROP TABLE workspace_ai_settings`。清除该表会丢失服务端模型设置和密钥。

### 上一次变更 · 混合检索向量

本次迁移将项目的业务表从 **34 张增加到 35 张**。新增 `rag_chunk_embeddings` 一张表，承载混合检索使用的文档分段向量。已存在的 34 张表不执行 `ALTER`、`DROP`、`DELETE` 或数据回填。关键词检索直接读取现有 `document_chunks`。

### 变更对照

| 类别 | 变更 | 对旧数据的影响 |
| --- | --- | --- |
| 新增表 | `rag_chunk_embeddings` | 初始为空，首次使用混合检索时按需写入 |
| 新增列 | 新表内的 `chunk_id`、`model_fingerprint`、`content_sha256`、`dimensions`、`embedding`、`indexed_at` | 旧表没有新增列 |
| 新增索引 | 新表的主键 `PRIMARY KEY (chunk_id)` | 旧表索引保持原样，关键词检索无需安装分词插件或增加全文索引 |
| 新增约束 | `fk_rag_embedding_chunk` 外键、`chk_rag_embedding_size` 检查约束 | 原有分段仍可独立存在 |
| 修改、删除、重命名 | 本次迁移无此类数据库操作 | 登录账号、课程、文档、聊天、笔记及原有关系数据均保留 |

### 新表字段

| 字段 | MySQL 类型与约束 | 含义 |
| --- | --- | --- |
| `chunk_id` | `VARCHAR(128) BINARY PRIMARY KEY` | 与 `document_chunks.chunk_id` 同类型。现有物理 ID 为 `账号 UUID:分段 ID`。一段最多保留一条当前向量缓存 |
| `model_fingerprint` | `BINARY(32) NOT NULL` | 将协议、规范化 API 基础地址、模型 ID 和实测维数编码为 JSON 数组后取 SHA-256。更换这些参数时会重新生成该分段的缓存 |
| `content_sha256` | `BINARY(32) NOT NULL` | 分段文本的 SHA-256。修改内容但沿用同一分段 ID 时，旧向量不会命中 |
| `dimensions` | `SMALLINT UNSIGNED NOT NULL` | 实际向量维数，范围 1–8192 |
| `embedding` | `BLOB NOT NULL` | 归一化向量，每维存为 4 字节的小端 Float32。例如 768 维的载荷为 3,072 字节，检查约束要求总字节数等于维数乘以 4 |
| `indexed_at` | `DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)` | 缓存写入时间。应用连接使用 UTC，新生成向量替换缓存时更新时间 |

表使用 InnoDB 和 utf8mb4。外键通过 `ON DELETE CASCADE` 处理物理删除。归档、放入回收站等软删除会在检索时排除对应课程和文档。恢复后可复用仍与当前模型、文本一致的缓存。账号删除沿用现有工作区清理流程，物理删除文档分段时连带删除向量。

### 数据来源与生命周期

1. 后端按会话用户核对课程归属，并通过 `courses → folders → documents → document_chunks` 读取该门课中未归档、未删除、文本就绪的文档分段。课程和文档的归属都参与数据库过滤。
2. 关键词检索在 Node.js 中对这些文本分词并计算 BM25 分数。此模式无需 Embedding 模型，也不会写向量表。
3. 混合检索先生成问题向量，再按分段 ID、内容摘要和模型指纹读取有效缓存。缺失或失效的分段通过 Embedding 接口重新生成。写入使用带内容摘要条件的 `INSERT … SELECT`，防止把编辑前的向量写到新文本上。已有缓存以主键更新，不产生重复行。
4. 每次请求最多生成 96 个分段向量。更大的首次索引会保存本次进度，应用提示继续发送以构建剩余分段。单门课程当前最多检索 2,000 个就绪分段。向量缓存只保留每个分段最近一次使用的模型版本。
5. 按配置融合关键词分数和余弦相似度，应用阈值和 Top K。配置了重排序模型时对候选再排序，随后最多将 Top N 条和 20,000 字符的检索上下文交给 Chat 模型。

向量表只保存文档分段向量及其校验信息。旧的 `vector` 模式读取时按 `keyword` 处理，旧的 `hybrid` 仍按混合检索处理。这是配置兼容逻辑，无 SQL 数据迁移。

### 应用迁移与核对

后端启动时在现有数据库迁移锁内执行 [db/schema.sql](https://github.com/Heng-gi/AILearner/blob/58e382f7b5f80b6a76b2dac804bea189d5ed6dfb/db/schema.sql)。新表使用 `CREATE TABLE IF NOT EXISTS`，可重复启动。空库执行完整建表脚本。已有库如果由数据库同学管理 DDL，可从该文件复制 `CREATE TABLE IF NOT EXISTS rag_chunk_embeddings` 这一整条语句单独执行，前提是 `document_chunks` 已存在。

```sql
SHOW TABLES LIKE 'rag_chunk_embeddings';
SHOW CREATE TABLE rag_chunk_embeddings;

SELECT COUNT(*) AS indexed_chunks FROM rag_chunk_embeddings;

SELECT COUNT(*) AS orphan_embeddings
FROM rag_chunk_embeddings AS e
LEFT JOIN document_chunks AS c ON c.chunk_id = e.chunk_id
WHERE c.chunk_id IS NULL;

SELECT COUNT(*) AS invalid_vector_lengths
FROM rag_chunk_embeddings
WHERE dimensions NOT BETWEEN 1 AND 8192
   OR OCTET_LENGTH(embedding) <> dimensions * 4;
```

升级后首次使用混合检索前，`indexed_chunks` 应为 0。其余两项正常应为 0。旧文档已有文本分段时可直接参与检索。只保存了原件且尚未有可读文本的文档，需要先通过现有阅读或导入流程提取文本。

### 回退

回退到旧版本时可以保留空表或已有缓存，旧代码不读该表。需要移除新增结构时，在停止新版本并确认只需清理可重建缓存后，由数据库负责人执行 `DROP TABLE rag_chunk_embeddings`。这一操作只删除缓存表，文档和分段仍在原表中。重新升级后可按需重建缓存。
