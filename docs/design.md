# 个人学习助手（Personal Learning Assistant）

## 产品需求文档 PRD + UI/UX 原型规格 + 数据设计指导

**版本：** V1.0 讨论整合稿
**产品语言：** 第一版英文 UI，未来增加简体中文
**目标平台：** 优先桌面端 Web 应用
**设计风格：** ChatGPT / DeepTutor / NotebookLM 式极简、克制、留白
**文档用途：** 产品评审、Figma 原型、前后端开发、数据库与 AI 系统设计

# 第一部分：产品总纲

## 1. 项目背景

大语言模型已经广泛应用于大学课程学习、阅读论文、理解课件、解决习题等活动。

但传统的通用 AI 聊天工具存在以下问题：

1. 对话与学习资料分离，用户需要不断复制文档内容。
2. 历史问答通常以线性聊天记录保存，知识点难以组织。
3. 同一个知识点可能在多份文档和多次对话中重复出现，但缺乏关联。
4. 对 AI 回答中的局部疑问继续追问，容易使原对话越来越长、主题越来越混乱。
5. 历史对话很难精确追溯到最初的 PDF 页面、PPT 幻灯片和原始段落。
6. 学习资料、对话、知识点、练习题和学习历史互相割裂。
7. 通用 AI 出题质量不稳定，缺乏真实课程资料、公开题库和答案验证。

本项目以大学课程学习为主要应用场景，开发一个能够长期保存、组织和关联个人学习活动的 AI 学习工作空间。

## 2. 产品定位

产品英文暂定名称：**Personal Learning Assistant**。

产品不是简单的 ChatGPT 套壳，也不是传统文档管理器或笔记应用。

它的核心是：

> 以课程组织学习，以文档承载内容，以层次化对话支持探索，以知识点建立关联，以真实题目和练习记录促进巩固。

五个主要功能域：

- **Courses**：组织课程及其学习空间。
- **Documents**：管理、阅读、标注学习资料。
- **Conversations**：进行课程问答、文档问答和层次化追问。
- **Knowledge**：自动沉淀知识点并建立联系。
- **Practice**：搜索真实题目，管理题库并进行针对性练习。

此外提供统一的 Search、Quick Ask 和 Settings。

## 3. 产品设计原则

### 3.1 内容优先

阅读和对话是最重要的操作。管理按钮、统计信息和 AI 功能不应喧宾夺主。

### 3.2 极简 UI

尽量使用少量必要按钮。低频功能收纳在 `...`、下拉菜单或详情抽屉中。

避免大量小字、说明标签、彩色卡片、徽章和复杂 Dashboard。

### 3.3 低操作成本

用户不应为了提问而手动创建标签、整理知识点或配置检索参数。

AI 自动执行适合自动化的工作，用户主要负责学习与必要的纠正。

### 3.4 保留上下文和来源

每段对话应尽可能追溯到原始选区、文档、页面及其祖先对话。

### 3.5 独立与关联并存

不同学习对话应能独立管理，但可以通过父子关系、引用和知识点关联。

### 3.6 不过度智能化

只有 AI 能实质改善体验时才使用 AI。

例如：

- 自动知识点识别：使用 AI。
- Course Summary：使用 AI。
- RAG 问答：使用 AI。
- 最近打开的内容：不使用 AI，按访问记录处理。
- 文档排序、日期筛选、删除：使用普通程序逻辑。

### 3.7 尽量复用成熟开源能力

PDF/PPT 阅读、模型 Provider 适配、检索、练习题处理等优先评估成熟开源方案。

项目开发重点放在独特的层次化对话交互与学习数据关联上。

# 第二部分：信息架构

## 4. 整体层级

```
Personal Learning Assistant
│
├── Home
│   ├── Courses
│   ├── Recent Activity
│   ├── Global Search
│   └── Create Course
│
├── Course
│   ├── Overview / Course Home
│   │   ├── Course Summary
│   │   ├── Continue Learning
│   │   ├── Quick Actions
│   │   ├── Learning Overview
│   │   └── Recent Activity
│   │
│   ├── Documents
│   │   ├── Document List / Grid
│   │   ├── Folder Filter
│   │   ├── Upload
│   │   ├── Document Details
│   │   └── Document Workspace
│   │       ├── Document Reader
│   │       ├── Highlights
│   │       ├── References
│   │       ├── Conversations
│   │       ├── Nested Conversations
│   │       └── Branch Navigation
│   │
│   ├── Conversations
│   │   ├── Course Conversations
│   │   ├── Document Conversations
│   │   ├── Conversation Trees
│   │   └── Conversation Search
│   │
│   ├── Knowledge
│   │   ├── Knowledge Overview
│   │   ├── Knowledge Detail
│   │   ├── Related Knowledge
│   │   └── Graph View [后续]
│   │
│   ├── Practice
│   │   ├── Find Questions
│   │   ├── My Question Bank
│   │   │   ├── Collections
│   │   │   └── Question Inbox
│   │   ├── Personalized Practice
│   │   ├── Practice Session
│   │   ├── Practice History
│   │   └── Mistake Review
│   │
│   └── Course Settings
│       ├── General
│       └── Learning Preferences
│
├── Global Search
├── Archive / Trash
└── Global Settings
    ├── Appearance
    ├── Language
    ├── AI Models
    ├── Retrieval
    ├── Personalization
    ├── Privacy & Data [建议]
    └── About
```

## 5. 核心对象之间的关系

一门 Course 可以包含多份 Document、多个 Conversation、多个 Knowledge Point、多个 Practice Session。

一个 Conversation 可以：

- 属于某门课程；
- 以某份文档为主要来源；
- 引用多份文档中的内容；
- 拥有一个父对话；
- 拥有多个子对话；
- 关联多个 Knowledge Point；
- 关联多个 Highlight；
- 关联练习题。

一个 Knowledge Point 可以关联多个文档、对话、高亮和题目。

一个 Question 可以拥有多个来源、多个答案版本、多个知识点关联和多次作答记录。

**设计原则：同一个对象在不同页面出现时，使用关联视图，不创建重复的数据副本。**

# 第三部分：全局视觉与导航规范

## 6. 视觉风格

### 6.1 整体风格【已确认】

- 极简、干净、克制。
- 参考 ChatGPT、DeepTutor、NotebookLM 和 Obsidian 的简洁体验。
- 以内容为中心。
- 避免传统后台管理系统的密集界面。
- 避免大量装饰性图标和颜色。

### 6.2 主题【已确认】

支持：

- Light
- Dark
- System

浅色主题以白色、浅灰、深灰文本为主。

深色主题以近黑色、深灰色、浅色文本为主。

建议高亮使用低饱和度的半透明颜色；危险操作使用必要的警示色。

### 6.3 字体与尺寸【建议】

- 默认字体：Inter 或等效系统无衬线字体。
- 普通正文：14–16px。
- 主聊天内容：15–16px。
- 页面标题：24–28px。
- 一级区块标题：16–18px。
- 辅助信息：12–13px，仅在必要时使用。
- 按钮文字：13–14px。
- 阅读器中的文档字体保持原始排版。

不应因追求极简而大量使用过小字号。

### 6.4 布局宽度【建议】

- 普通管理页采用居中内容容器。
- 最大正文宽度建议约 960–1120px。
- 文档工作区充分利用浏览器宽度。
- Settings 使用双栏设置布局。
- 主内容区保留适度边距和留白。

### 6.5 动画【建议】

- 层叠对话使用轻量横向滑动。
- 抽屉使用平滑滑入、滑出动画。
- 普通页面切换避免复杂动画。
- 尊重系统的减少动态效果偏好。

动画时长、速度曲线及响应式断点待前端实现阶段确定。

## 7. 全局导航

### 7.1 左侧主导航【已确认方向】

采用可折叠侧边栏：

- 默认折叠，只显示图标。
- 点击展开后显示文字。
- Hover 显示 Tooltip。
- 同一时刻只保留必要的导航入口。

### 7.2 课程内部导航

建议排列：

```
[Home]

[Overview]
[Documents]
[Conversations]
[Knowledge]
[Practice]

----------------
[Settings]
```

顶部 Home 返回课程列表。

中间五个入口属于当前课程。

底部 Settings 进入全局设置。

不额外放一套常驻课程导航。

### 7.3 课程切换【建议】

点击当前课程标题或顶部路径，可以返回课程列表或选择其他课程。

切换课程后保持各课程各自最近的工作区状态。

### 7.4 导航与工作区的关系

进入文档阅读器时，左侧主导航仍可折叠或完全隐藏，给双栏文档工作区提供最大宽度。

需要明确区分：

- 应用主导航栏；
- Document Workspace 的左文档面板；
- 对话层叠窄条。

这三者不能在界面或数据结构中混为一谈。

# 第四部分：Home — 全局首页

## 8. 全局首页定位

【已确认】采用精简学习工作台，而不是 ChatGPT 的纯空白聊天首页。

用户打开产品，应能够：

- 查看已有课程；
- 创建新课程；
- 进入某门课程；
- 查看最近学习活动；
- 搜索课程、文档、历史对话。

## 9. 建议布局

```
┌──────────────────────────────────────────────────┐
│ Logo / Product Name                  Search  ⚙  │
│                                                  │
│ My Courses                         + New Course  │
│                                                  │
│ ┌────────────────┐  ┌────────────────┐           │
│ │ Parallel       │  │ Database       │           │
│ │ Programming    │  │ Systems        │           │
│ │ 12 documents   │  │ 8 documents    │           │
│ └────────────────┘  └────────────────┘           │
│                                                  │
│ Recent Activity                                  │
│ 7_pthreads.pdf                                   │
│ MPI Collective Communication                     │
└──────────────────────────────────────────────────┘
```

### 9.1 页面顶部

左侧：产品 Logo / 名称。

右侧建议保留：

- Global Search
- Settings
- 用户菜单（如果支持账号系统）

### 9.2 Courses 区域

每张课程卡展示：

- Course Name
- 可选简短描述
- Document Count
- 最近访问时间

课程卡点击后进入 Course Home。

卡片右上角 `...` 包含：

- Edit Course
- Archive Course
- Delete Course

课程不必强制选择封面和颜色。

### 9.3 New Course

点击 `+ New Course` 弹出轻量创建窗口。

建议字段：

- Course Name：必填。
- Description：可选。
- Icon：可选。

创建完成后进入该课程主页。

不要求先上传文档。

### 9.4 Recent Activity

【建议】展示最近访问的课程、文档、对话等记录。

点击后恢复对应页面。

### 9.5 空状态

首次使用时：

```
Welcome to Your Learning Workspace

Create your first course to get started.

[+ Create Course]
```

不展示大量功能宣传。

# 第五部分：Course Home — 课程主页

## 10. 页面定位

【已确认】采用极简纵向布局。

主要作用：

- 了解当前课程；
- 查看课程总结；
- 继续上次学习；
- 快速进入必要功能；
- 查看少量学习指标和最近活动。

不采用复杂统计 Dashboard。

## 11. 页面结构

建议从上到下：

```
Course Header
    ↓
Learning Overview（极轻量）
    ↓
Course Summary
    ↓
Continue Learning / Recently Opened
    ↓
Quick Actions
    ↓
Recent Activity
```

其中 Learning Overview 的最终位置尚未确认。

## 12. Course Header

内容：

- Course Name
- Description（可选）
- `...` 菜单

菜单建议包含：

- Course Settings
- Edit Course
- Archive Course
- Delete Course

Course Settings 不包含复杂模型配置。

## 13. Course Summary

### 13.1 总体功能【已确认】

由 AI 根据课程学习资料自动生成。

包含：

1. Course Introduction
2. Chapter Structure
3. Core Knowledge Points
4. Knowledge Relationships
5. Key Topics

### 13.2 首页展示

【已确认】

- 摘要以可展开卡片呈现。
- 默认展示简短介绍和少量主要知识点。
- `View Full Summary` 打开完整总结页面。

### 13.3 完整总结页面

建议结构：

```
Course Summary

Introduction
[AI-generated text]

Chapter Structure
[Chapter list]

Core Knowledge
[Knowledge point links]

Knowledge Relationships
[Relationship summaries]

Key Topics
[Important concepts]

[Ask AI] [Edit] [Update Summary]
```

### 13.4 编辑权限【已确认】

- AI 自动生成。
- 用户可以编辑。
- 用户可以锁定某个部分。
- 锁定部分不会被 AI 更新覆盖。

### 13.5 更新机制【已确认】

新增课程资料后：

- 系统提示 Summary 有可用更新。
- 不立即重写现有总结。
- 用户点击 `Update Summary`。
- AI 依据新资料更新受影响部分。
- 保留锁定内容。

【建议】更新前展示变更摘要，必要时支持恢复上一个版本。

### 13.6 AI 交互【已确认】

Summary 提供 `Ask AI`，同时保留独立 Course Assistant。

【建议】在 Summary 中选中文字提问时，把对应文本作为引用传入 Quick Ask 或课程对话，具体承载方式待确认。

### 13.7 可靠性要求

AI 只能根据已有资料组织课程结构。

如果课程资料不完整，不应声称已经覆盖整门课程。

所有主要总结部分应能追溯到相关资料。

## 14. Continue Learning / Recently Opened

### 14.1 已确认行为

不使用 AI 推荐算法。

根据最近访问记录展示：

- 最近打开的文档；
- 最近访问的对话；
- 相应时间；
- 可恢复的学习状态。

### 14.2 展示数量【建议】

- 1 条突出展示的最近记录。
- 另外 2 条普通记录。
- `View All` 查看更多。

### 14.3 点击行为

打开文档时恢复：

- 文档页码；
- 缩放和阅读位置；
- 最近活动对话；
- 对话层级和滚动位置（若有记录）。

但在已有工作区中切换对话时，不自动跳转文档位置。

这两个规则并不冲突：

**恢复历史工作区**可以恢复保存的位置；**当前工作区内切换对话**则保持文档当前位置。

## 15. Quick Actions

【已确认】最终四个入口：

- Add Documents
- Course Assistant
- Search
- Practice

此前的 `New Chat` 快捷入口已与 Course Assistant 合并，不再并列出现。

### 15.1 Add Documents

打开当前课程的 Upload 窗口。

### 15.2 Course Assistant

打开课程级正式对话中心。

内部可以新建多个独立正式对话。

### 15.3 Search

打开当前课程范围的搜索界面。

### 15.4 Practice

进入当前课程 Practice 首页。

## 16. Learning Overview

【已确认】只保留少量核心指标，不做复杂图表。

建议指标：

- Knowledge Points
- Practice Accuracy

注意：

- Knowledge Point Count 是知识点数量，不代表掌握程度。
- Practice Accuracy 应基于实际可判分题目的作答数据。
- 没有足够练习数据时显示 `Not enough data`，不显示虚构百分比。

## 17. Recent Activity

【已确认】包含：

- Documents
- Conversations
- Knowledge
- Practice

建议时间倒序显示最近 5 条，提供 `View All`。

每条记录包括：

- 类型图标；
- 对象标题；
- 最近活动时间；
- 点击后打开对应对象。

不强制展示冗长的活动描述。

## 18. Course Assistant 与 Quick Ask

### 18.1 Course Assistant【已确认】

是课程级正式对话中心。

- 可以访问课程内的文档、历史对话和知识数据。
- 可以创建多个独立课程对话。
- 正式对话进入 Conversations。
- 每个对话拥有独立消息历史。
- 可以重命名、归档和删除。

### 18.2 New Chat

是 Course Assistant 内部的操作，不是 Course Home 上额外的同级入口。

点击后创建新的课程级对话草稿。

建议第一条消息发送后再正式保存。

### 18.3 Quick Ask【已确认】

专门服务于临时提问。

- 居中弹窗。
- 支持继续追问。
- 默认不进入正式历史。
- 点击 `Open Full Chat` 后转为正式对话。
- 关闭后结束临时会话。

课程问答和临时问答属于同一 AI 能力体系，但生命周期不同。

### 18.4 Quick Ask 建议布局

```
            ┌─────────────────────────────┐
            │ Quick Ask                 ×  │
            │                             │
            │ User Question               │
            │                             │
            │ AI Response                 │
            │ Sources                     │
            │                             │
            │ [Ask a follow-up...]        │
            │                             │
            │             Open Full Chat  │
            └─────────────────────────────┘
```

建议居中、限制最大宽高、内容区可滚动、底部固定输入框。

# 第六部分：Documents — 文档管理

## 19. Documents 页面定位

既是课程资料入口，也是文档相关历史对话的入口。

不做成复杂文件管理器。

## 20. 主界面

【已确认】

- 默认 List View。
- 支持 Grid View 切换。
- 顶部 Upload。
- 支持拖拽上传。
- 可选文件夹。
- 默认按照最近打开排序。
- 文档对话默认折叠，点击后展示最近 2–3 条。

## 21. 布局

```
Documents                           [+ Upload]

[Search Documents...]      [All Folders ▾]

[All] [PDF] [PPT]           [List] [Grid] [Sort]

7_pthreads.pdf                3 chats       ...
  ▸ Recent Conversations

6_MPI.pdf                     5 chats       ...
  ▸ Recent Conversations

Computer Architecture.pptx    2 chats       ...
  ▸ Recent Conversations
```

### 21.1 顶部按钮

- Upload
- Search
- Folder Filter
- File Type Filter
- Sort
- List/Grid Toggle

不需要每个操作都占据一行文字。

### 21.2 列表项

默认展示：

- 文件图标；
- 文件名；
- 文件类型；
- 最近访问时间；
- 关联对话数量；
- 展开箭头；
- `...` 操作。

文件大小、页数、上传日期等可以放入详情。

### 21.3 展开最近对话

点击箭头：

- 展开 2–3 条最近的文档顶级对话；
- 点击某条直接进入对应工作区；
- `View All` 查看文档所有对话。

不默认展开所有子对话树。

## 22. Folders

【已确认方向】

采用顶部 Folder 筛选器，而不是常驻文件夹树。

文件夹可选。

一个文档只属于一个文件夹。

### 22.1 Folder 下拉菜单

建议包含：

- All Documents
- Uncategorized
- 已有文件夹
- Create New Folder
- Manage Folders

### 22.2 创建文件夹

点击 `Create New Folder`：

- 输入名称；
- 可选择父文件夹（如支持嵌套）；
- Create / Cancel。

顶部也可以提供 `folder-plus` 快捷入口，但是否保留常驻加号尚未最终确认。

### 22.3 文件夹嵌套

【建议】支持有限层级嵌套。

### 22.4 文件夹删除

【已确认方向】

删除文件夹时不删除其文档。

文档移动到 Uncategorized 或上级文件夹。

### 22.5 文件移动

文档通过 `Move to Folder` 更改归属。

文档 ID 不变。

关联对话、高亮和知识点不受影响。

## 23. 上传

### 23.1 入口

- 顶部 Upload；
- 文件拖入 Documents 内容区。

### 23.2 支持格式

首版重点：

- PDF
- PPT
- PPTX

其他格式是否支持待确认。

### 23.3 上传流程

1. 文件选择。
2. 文件类型与大小校验。
3. 上传。
4. 文件保存。
5. 文档解析。
6. 文本提取。
7. 可用时生成阅读器文本映射。
8. 分块。
9. Embedding。
10. 索引建立。
11. 可选题目检测。
12. 状态更新。

### 23.4 状态

- Uploading
- Uploaded
- Processing
- Ready
- Failed
- Indexing
- Indexed
- Index Failed

上传成功不等于 RAG 索引已经完成。

### 23.5 上传页面

建议支持：

- 多文件上传；
- 进度；
- 失败重试；
- 重复文件提醒；
- 目标文件夹；
- 上传时新建文件夹。

## 24. 文档操作

文档 `...` 菜单：

- Rename
- Move to Folder
- View Details
- Archive
- Delete

### 24.1 Document Details

使用轻量侧边抽屉。

内容：

- Name
- Type
- Size
- Page/Slide Count
- Uploaded At
- Last Opened
- Folder
- Conversation Count
- Processing Status
- Index Status

### 24.2 Archive

归档后默认不出现在普通 Documents 列表中，但可以恢复。

### 24.3 Delete

【已确认】

默认删除文档，不自动删除关联对话。

用户明确选择 `Delete Associated Conversations` 时，才执行关联对话的级联删除。

普通删除优先进入 Trash，支持恢复。

文档删除后保留的对话中，原始来源不可用时应显示 `Source unavailable`。

# 第七部分：Document Workspace — 核心阅读与对话工作区

## 25. 核心定位

整个产品的首要创新。

默认：

**左侧 Document，右侧完整 GPT 式 Conversation。**

右侧不是临时小聊天框，而是完整的长对话区域。

## 26. 已确认的十项核心规则

1. 默认 50% / 50%，可拖动分隔线。
2. New Chat 创建当前文档下的新顶级对话。
3. All Conversations 从右侧打开历史对话抽屉。
4. 点击已有高亮，打开关联对话；多个关联时选择。
5. 点击 AI 回答中的文档引用，左侧直接定位。
6. 页码和缩放工具在文档底部悬浮。
7. 目录和缩略图默认隐藏。
8. 左右面板可独立最大化。
9. AI 根据第一条消息生成对话标题，支持重命名。
10. 切换对话时保持文档当前位置，点击来源引用才跳转。

## 27. 基础布局

```
┌───────────────────────────────────────────────────┐
│ Course / Document Name                            │
├─────────────────────────┬─────────────────────────┤
│ Document                │ Current Conversation    │
│                         │              [History] [+]│
│                         │                         │
│ PDF / PPT               │ User Message            │
│                         │                         │
│ Page content            │ AI Response             │
│                         │                         │
│ Highlighted passages    │ More messages...        │
│                         │                         │
│                         │                         │
│                         │ [References]            │
│                         │ [Ask anything...]   ↑   │
│                         │                         │
│       [32 / 52] [-][+]  │                         │
└─────────────────────────┴─────────────────────────┘
```

页面结构细节：

### 左侧

- 文档内容；
- 目录按钮；
- 缩略图按钮；
- 搜索文档；
- 可选择文字；
- 高亮；
- 底部悬浮翻页和缩放；
- 文档内独立滚动。

### 右侧

- 当前对话标题或层级导航；
- All Conversations；
- New Chat；
- 消息流；
- 文档引用；
- 输入框；
- 独立滚动。

聊天消息支持：

- Markdown；
- 代码；
- 数学公式；
- 表格；
- 引用；
- 来源定位；
- 多轮连续对话。

## 28. 右侧顶部功能

建议最多常驻两个图标：

- History / All Conversations
- New Chat

其他操作放入 `...` 或对话上下文菜单。

避免长期显示大量功能按钮。

## 29. 首次打开文档

如果没有历史对话：

- 左侧显示文档。
- 右侧显示简洁聊天空状态。
- 用户可以直接提问。
- 可以先选中文档创建引用。

如果存在历史对话：

- 默认恢复最近一次打开的对话及其层级。
- 保留阅读与聊天状态。
- 如果最近对话已删除，回退到最近可用对话或空状态。

## 30. All Conversations 抽屉

【已确认】从右侧打开。

建议内容：

- 文档名称；
- Search Conversations；
- 最近顶级对话；
- 展开的子对话；
- 最近活动时间；
- 对话菜单；
- 关闭按钮。

点击历史对话：

- 关闭抽屉；
- 恢复对应对话路径；
- 不自动改变当前文档阅读位置。

## 31. New Chat

【已确认】

创建当前文档下面的全新顶级对话。

不创建当前对话的子节点。

建议只有发送第一条消息后才持久化记录。

如果用户打开了新对话但没有输入，可以直接取消，不产生空记录。

## 32. 面板最大化

【已确认】

支持：

- Maximize Document
- Maximize Conversation
- Restore Split View

切换时保留：

- 文档阅读位置；
- 当前对话；
- 草稿；
- 层级导航状态；
- 面板宽度。

## 33. PDF 阅读器

功能：

- 页面滚动；
- 上一页、下一页；
- 页码跳转；
- 缩放；
- 文本选择；
- 高亮；
- 定位来源；
- 文档内部搜索；
- 缩略图导航；
- 目录导航；
- 阅读位置保存。

【建议】基于 PDF.js 等成熟 PDF 阅读技术构建。

必须保证高亮位置能在重新打开文档后恢复。

## 34. PPT 阅读器

采用与 PDF 相同的外部工作区布局。

左侧换为幻灯片阅读器：

- Slide 切换；
- Slide 缩略图；
- 缩放；
- 文本选择；
- 高亮；
- Source Reference；
- 幻灯片定位。

需要强调：PPT/PPTX 的文本选择、高亮和版面保真能力，取决于最终采用的渲染方案。不能直接假设所有 PPT 元素都能像 PDF 文本层一样精确选择。

# 第八部分：层次化对话系统

## 35. 总体结构

每份文档可以存在多个顶级对话。

每个顶级对话又可以存在多个子对话。

每个子对话可以继续产生孙对话。

```
Document
│
├── Parent Chat A
│   ├── Child A1
│   │   └── Grandchild A1-1
│   ├── Child A2
│   └── Child A3
│
└── Parent Chat B
    ├── Child B1
    └── Child B2
```

### 35.1 对话实体

每个节点拥有：

- 独立 ID；
- 标题；
- 消息记录；
- 父对话 ID；
- 来源引用；
- 知识点关联；
- 创建和更新时间；
- 归档和删除状态。

子对话不等于复制父对话全文。

子对话通过父级关系引用必要上下文。

## 36. 层叠式工作区

【已确认】

- 左侧历史层级折叠为很窄的层叠条。
- 不显示父级正文。
- 不强制显示每层标题。
- 通过细边框、微弱明暗变化和阴影表达层次。
- 当前活动对话保持在主要右侧区域。
- 切换层级使用横向滑动。

不采用固定三栏。

## 37. 面包屑

【已确认原则】

整个工作区的同一个对话节点只出现一次，不在左右两侧重复展示父节点。

例如：

```
LEFT                         RIGHT

Document > Parent Chat       Child Chat
```

不应出现：

```
LEFT                         RIGHT

Document > Parent Chat       Parent Chat > Child Chat
```

### 37.1 点击行为

点击某个祖先层级后：

- 对话栈调整到目标层级；
- 相应内容滑动恢复；
- 当前路径更新；
- 不删除任何节点。

### 37.2 层级与分支

Breadcrumb 用于表达父子层级。

Branch Switcher 用于表达兄弟分支。

二者不能混为一谈。

### 37.3 尚待最终明确

左右面包屑在任意深度下的具体分配方式、点击某一节点后哪两个面板处于展开状态，以及当前层叠窄条与面包屑的对应关系，仍需制作状态机和交互原型最终确认。

## 38. 自适应 Branch Switcher

【已确认】

依据当前父对话的直接子节点数量自动选择：

| 子分支数量 | 展示方式     |
| ---------- | ------------ |
| 1          | 不需要切换器 |
| 2–4        | 横向 Tabs    |
| 5+         | Dropdown     |

不统计更深层的孙对话。

### 38.1 Tab

- 显示简短标题；
- 当前分支有清晰选中状态；
- 点击直接切换；
- 标题过长截断；
- Hover 查看完整标题。

### 38.2 Dropdown

- 当前分支标题；
- 展开显示其他兄弟分支；
- 可按最近活动排列；
- 分支很多时建议支持搜索。

### 38.3 增删分支

当分支数量由 4 变成 5 时，自动切换为 Dropdown。

由 5 变成 4 时，恢复 Tabs。

新增和切换分支不修改原有对话消息。

# 第九部分：文本选区、Ask AI 与引用系统

## 39. 三类选区

### 39.1 文档原始文字

建议操作：

- Highlight
- Ask AI
- Ask New AI

### 39.2 左侧父对话已有高亮

【已确认】

- Ask AI：引用到当前右侧子对话输入框。
- Ask New AI：在当前父对话下创建新的兄弟子对话。

### 39.3 右侧当前对话文字

【已确认】

- Quote：引用到当前对话输入框。
- Ask New AI：当前右侧对话滑向左侧，右侧创建新的子对话。

## 40. 关键交互矩阵

| 来源         | 操作       | 结果                                 |
| ------------ | ---------- | ------------------------------------ |
| 右侧活动对话 | Quote      | 继续当前线性对话                     |
| 右侧活动对话 | Ask New AI | 创建当前对话的子节点                 |
| 左侧父对话   | Ask AI     | 引用到右侧现有子对话                 |
| 左侧父对话   | Ask New AI | 创建父对话下新的兄弟分支             |
| 文档原文     | Ask AI     | 建议引用到当前活动对话               |
| 文档原文     | Ask New AI | 创建顶级还是当前层子节点，待最终确认 |
| 文档原文     | Highlight  | 仅标记，不立即创建对话               |

最后两项仍有需要统一的语义，不能视为全部最终确认。

## 41. 多段引用

【已确认】

一次提问允许包含多段引用。

典型流程：

1. 在文档中选择第一段。
2. 点击 Ask AI 或 Ask New AI。
3. 自动创建或复用高亮。
4. 对应文字进入右侧输入框引用集合。
5. 用户继续选择第二段、第三段。
6. 后续引用继续追加。
7. 用户输入问题，也可以不输入。
8. 点击发送。
9. AI 根据全部引用和必要上下文回答。

### 41.1 引用展示

建议采用输入框上方的紧凑引用卡片。

每条引用展示：

- 来源文档或对话；
- Page / Slide / Message；
- 引用片段；
- 移除按钮。

### 41.2 多引用规则

- 新引用追加，不覆盖已有引用。
- 允许同一文档多处引用。
- 允许不同文档引用。
- 不重复创建完全相同的高亮。
- 点击文档来源直接定位原文。
- 移除未发送引用不等于删除已保存的高亮。

### 41.3 引用与发送

【已确认】

点击 Ask AI 或 Ask New AI 只准备引用及对话空间，不立即发送消息。

## 42. Highlight 与 Reference

两个独立的数据概念：

**Highlight**：原始文档或对话上的标注。

**Reference**：某条消息或对话使用某段内容的引用关系。

一个 Highlight 可以被多个 Reference 使用。

一个 Conversation 可以关联多个 Highlight。

一个 Highlight 也可能关联多个 Conversation。

不要把选中的纯文本复制后就丢失原始位置。

## 43. 点击高亮

【已确认】

- 关联一个对话：直接打开。
- 关联多个对话：弹出轻量选择菜单。
- 点击后恢复对话路径。
- 不要求重新生成 AI 回答。

普通手动高亮没有关联对话时，应提供引用和管理高亮的操作。

## 44. 点击 AI 来源引用

【已确认】

- 打开对应来源文档；
- 定位具体页面；
- 滚动到相关内容；
- 给予短暂、低干扰的定位提示。

如果引用对应其他文档，需要定义是替换左侧阅读文档，还是新开阅读视图。此项待确认。

## 45. 高亮颜色

【建议】

默认使用一种柔和颜色。

避免通过大量颜色区分对话层级。

可以用交互状态而非颜色编码表示关联。

## 46. 高亮删除

### 46.1 已确认的主要规则

一个 Child Conversation 可以关联多处高亮。

删除其中一处时：

- 只删除该处高亮或关联；
- 其他高亮保留；
- 子对话保留。

删除该子对话的最后一个关联高亮时：

- 系统弹出确认；
- 说明删除可能导致对应子对话及其后代一起删除；
- 用户确认后执行。

### 46.2 关联共享

如果某个高亮被多个对话引用：

- 不能未经确认直接删除所有对话；
- 应明确提示受影响的关联；
- 建议默认只解除当前对话与该高亮的关系。

### 46.3 无高亮对话

课程级自由对话和没有来源锚点的正式对话，不应该因为不存在高亮就自动删除。

需要区分“依赖锚点的子对话”与“自由对话”。

### 46.4 尚待确认

最后一个高亮的定义、一个对话引用多份文档时的删除范围、用户是否允许保留无来源子对话，需要后续统一。

# 第十部分：Conversations — 对话中心

## 47. 统一对话存储

【已确认】

Conversations 存储课程内所有正式对话，而不仅是 Course Assistant 的对话。

包括：

- Course Conversations
- Document Conversations
- Child Conversations
- Grandchild Conversations

临时 Quick Ask 默认不进入正式 Conversations。

## 48. Conversations 页面

建议：

```
Conversations

[Search Conversations...]

[All] [Course] [Documents]

Course Conversations
  Explain OpenMP
  Summarize MPI

Document Conversations
  7_pthreads.pdf
    ▸ What is a memory model?
    ▸ Why mutex?

  6_MPI.pdf
    ▸ MPI_Alltoallv
```

【已确认】

按课程级 / 文档级分组。

文档对话再按文档分组。

顶级对话默认展示，子节点默认折叠。

## 49. 对话列表项

展示：

- Conversation Title
- Course / Document Source
- 最近活动时间
- 消息数量（可选）
- 子分支展开按钮
- `...`

### 49.1 对话操作

建议：

- Open
- Rename
- Archive
- Delete
- View Related Knowledge
- View Source

## 50. 对话搜索

【已确认】

主要采用关键词搜索。

支持：

- 标题；
- 用户问题；
- AI 回答；
- 引用文本；
- Knowledge Point；
- Tags；
- 时间范围。

搜索结果应显示具体命中的消息片段，而不只是对话标题。

点击结果应定位到对应消息，并恢复祖先对话路径。

## 51. 对话归档和删除

### 51.1 Archive

归档父节点时，其子树也归档。

可恢复。

### 51.2 Delete

删除父节点时，整个后代子树进入 Trash。

删除某个子节点只影响该子节点及后代，不影响兄弟节点。

### 51.3 来源引用

删除一个 Conversation 不应自动删除其他对话仍然使用的 Highlight。

专属于被删除分支的高亮可以一并清理，但最终确认行为需统一。

# 第十一部分：Search — 全局与课程内检索

## 52. 搜索定位

【已确认】

使用统一搜索入口，提供三个主要范围：

- All
- Documents
- Conversations

Knowledge Point 和 Tag 作为筛选维度。

## 53. 搜索方式

### 53.1 Documents

- Keyword Search
- Semantic / Vector Search
- Hybrid Search

### 53.2 Conversations

第一版以关键词检索为主。

支持标题、消息内容、时间、知识点和标签。

是否增加语义检索可后续实现。

### 53.3 Knowledge

主要通过概念名称和已建立的关联关系检索。

## 54. 搜索范围

从首页进入：跨课程搜索。

从某个课程进入：默认当前课程。

用户可以主动更改范围。

## 55. 搜索页面

```
Search

[ Search documents and conversations... ]

[All] [Documents] [Conversations]

[Course ▾] [Knowledge ▾] [Date Range ▾] [Filters]

Results
  Document Result
  Conversation Result
  Knowledge Association
```

### 55.1 Filters

使用下拉菜单或轻量 Popover。

包含：

- Course
- Source Type
- Date Range
- Knowledge Point
- Tag
- Sort Order

### 55.2 Date Range

使用日期选择器，支持：

- Start Date
- End Date

可以提供常用时间范围快捷项。

### 55.3 文档结果

展示：

- Document Name
- Page/Slide
- 匹配片段
- 来源位置

点击直接定位。

### 55.4 对话结果

展示：

- Conversation Title
- Source
- 命中的 Message 片段
- 时间

点击恢复对话。

## 56. Search 与 Quick Ask

二者不应混淆。

**Search**：找到原始资料、历史回答及关联对象。

**Quick Ask**：生成一个即时 AI 回答。

在自然语言问答入口可以使用 RAG 检索，但普通关键词搜索不应无条件触发 LLM。

# 第十二部分：Knowledge — 知识管理

## 57. 定位

Knowledge 不只是用户自定义标签，而是课程学习内容的结构化关联系统。

## 58. Knowledge Point

是独立的知识实体。

示例：

- Thread Synchronization
- Mutex
- Condition Variables
- MPI Communication

知识点具有：

- 名称；
- 说明；
- 所属课程；
- 关联文档；
- 关联对话；
- 关联高亮；
- 关联题目；
- 与其他知识点的关系。

## 59. Knowledge 与 Tag 的区别

| 对象            | 含义                         |
| --------------- | ---------------------------- |
| Knowledge Point | 一个可以复用、关联的知识概念 |
| Tag             | 用户自由定义的管理标签       |
| Note            | 用户主动保存的文字笔记       |

Tag 可以是：

- Important
- Need Review
- Exam Focus

Knowledge Point 可以是：

- Mutex
- Deadlock
- Condition Variables

两者不应合并为同一张逻辑表。

## 60. AI 自动知识点提取

【已确认】

- AI 自动识别；
- 默认直接保存；
- 不弹出强制确认窗口；
- 尽量关联已有知识点；
- 用户可以修改；
- 不要求用户维护整个知识图谱。

### 60.1 识别时机【建议】

正式对话产生新内容后，通过异步任务增量分析。

不要阻塞聊天回复。

### 60.2 去重

相同或高度确定的同义概念优先复用已有实体。

不确定的相近概念不应直接合并。

### 60.3 自动关联

建立 Conversation ↔ Knowledge Point 等关联。

如果对话删除，可以删除其关联边，不必自动删除仍被其他内容使用的知识点。

## 61. 对话中的小型 Knowledge 区域

【已确认】

不使用显眼的知识点弹窗。

建议在对话标题附近展示：

```
Knowledge
[Mutex] [Condition Variables] [+]
```

可以点击查看详情或修改关联。

保持非常紧凑。

## 62. Knowledge Overview

建议列表式：

```
Knowledge

[Search Knowledge...]

[All] [Recently Updated]

Thread Synchronization
  3 documents · 8 conversations

MPI Communication
  2 documents · 12 conversations
```

支持：

- 搜索；
- 排序；
- 新建知识点；
- 修改；
- 合并；
- 查看详情；
- 删除；
- 查看关联。

不默认打开知识图谱。

## 63. Knowledge Detail

页面包含：

- Name
- Overview
- Related Knowledge
- Related Documents
- Related Conversations
- Highlights
- Practice 快捷入口

用户点击某份文档或对话，进入对应工作区。

## 64. 知识关系

【建议】

首版支持：

- Parent / Child
- Related To

后续增加：

- Prerequisite

知识关系可以由 AI 提议和自动维护，但应允许用户修正。

## 65. Knowledge Graph

【已确认方向，后续实现】

- 节点优先代表知识点；
- 边代表知识关系；
- 点击节点查看详情；
- 支持局部展开；
- 支持按课程筛选；
- 不默认把所有文档、消息和高亮全部显示成节点。

建议后续做 Graph View，而不是第一版主视图。

## 66. 知识掌握程度

【建议】

结合真实练习和用户反馈。

不能因为用户反复提问就直接断定掌握程度差。

可采用：

- Not Assessed
- Needs Practice
- Developing
- Well Practiced

掌握状态应该包含证据和不确定性。

# 第十三部分：Practice — 真实题目检索与练习

## 67. 产品定位

【已确认】

优先真实题目。

AI 负责寻找、匹配、组织、讲解。

用户上传资料优先，公开网络题目补充。

只有没有合适题目时，才提供用户主动选择的 AI 生成兜底。

## 68. Practice 主页面

建议包含：

- Find Questions
- My Question Bank
- Personalized Practice
- Practice History
- Mistake Review

Question Inbox 位于 My Question Bank 内，不单独占用课程一级导航。

## 69. Find Questions

【已确认】

统一搜索：

- Uploaded Materials
- Public Web
- My Question Bank

结果按相关度排序，不强制按来源分组。

使用小标签标注来源。

### 69.1 检索条件

- 搜索词；
- Knowledge Point；
- Question Type；
- Difficulty；
- Source；
- Answer Availability；
- Explanation Availability。

### 69.2 搜索结果

列表展示：

- 题目标题；
- 题干摘要；
- 来源；
- 关联知识点；
- 题型；
- 难度；
- 收藏；
- Preview / Practice / Open Source。

## 70. 题目来源优先级

【已确认】

1. 用户上传习题、试卷和教材资料。
2. 可信公开课程与题库。
3. 其他公开网站。
4. AI 生成题目作为兜底。

来源权威性、相关度和答案可靠性应共同决定排序。

## 71. Question Inbox

【已确认】

- 从上传资料中自动提取题目；
- 全部进入 Inbox；
- 用户批量选择；
- 正式收录到 Question Bank；
- 不自动把所有检测到的题目加入正式题库。

### 71.1 提取内容

- Question Stem
- Options
- Images
- Code
- Formulas
- Tables
- Answer
- Explanation
- Source Page/Slide

### 71.2 操作

- Select
- Select All
- Add to Question Bank
- Ignore
- Preview
- Edit Extracted Content

## 72. My Question Bank

【已确认】

统一题库。

支持：

- Saved Questions
- Collections
- Knowledge Classification
- Question Inbox
- Search
- Filters
- Bulk Actions

### 72.1 Collections

用户自定义。

一个 Question 可以属于多个 Collection。

Collections 与 Knowledge Points 相互独立。

### 72.2 收藏

用户收藏后进入个人题库。

取消收藏不删除原始上传文件或外部网站。

## 73. 题目去重

【已确认】

相同题目合并为一个 Question。

不同来源作为多个 Question Source 保存。

如果存在不同版本的答案，全部保留。

## 74. 答案冲突

【已确认】

- 标记 Answer Conflict；
- 展示不同来源的答案；
- 不让 AI 自动选择；
- 不静默覆盖。

【建议】存在未解决答案冲突的题目可以查看和练习，但不直接用于自动评分，除非已有可信的评分依据。

## 75. Question Details

【已确认】

点击题目打开右侧详情抽屉。

内容：

- 完整题干；
- 题型和难度；
- 知识点；
- 来源；
- 多个来源信息；
- 答案和解析；
- 验证状态；
- 答案冲突；
- 收藏与 Collection；
- Practice；
- Open Original Source。

不需要单独的 Question Detail 大页面。

## 76. Practice Session

【已确认】

开始练习时可选择：

- One Question at a Time
- All Questions

同时配置：

- Question Count
- Type
- Difficulty
- Knowledge Scope

允许不同来源的题目混合组卷。

### 76.1 One Question at a Time

一题一题展示。

提交后查看答案或反馈，再进入下一题。

### 76.2 All Questions

一次显示整组题目。

最后统一提交。

### 76.3 不同题型

需要兼容：

- Multiple Choice
- Multiple Select
- True / False
- Fill in the Blank
- Short Answer
- Calculation
- Code Analysis
- Programming

编程题的自动判题系统属于更大开发范围，是否首版支持待确认。

## 77. AI Explanation

【已确认】

- 默认在当前练习界面展开轻量解析。
- 深入讨论时点击 `Open Full Chat`。
- 将题目、用户答案、参考答案和来源带入正式对话。

## 78. Practice History

【已确认】

自动记录每题：

- User Answer
- Correctness
- Duration
- Related Knowledge
- Attempt Time

默认显示 Session 列表。

点击后查看每道题的历史作答细节。

未能可靠自动判分的主观题应标记为待评估，不可直接认定正确或错误。

## 79. Mistake Review

【已确认】

答错自动加入错题复习。

支持：

- 重新练习；
- 按 Knowledge 筛选；
- 移除错题标记；
- 查看历史作答；
- 查看 AI 讲解。

移除错题标记不删除历史 Attempt。

## 80. Personalized Practice

根据：

- Knowledge Point；
- 历史作答；
- 错题；
- 题目质量；
- 来源；
- 难度；

挑选合适练习。

不单纯依靠提问次数判断用户薄弱点。

## 81. AI 出题兜底

【已确认】

找不到合适题目时显示：

```
No suitable questions found.
```

同时提供：

```
Generate with AI
```

用户主动点击后才生成。

所有生成题目必须有 AI Generated 标识。

## 82. 网络题目版权与使用

- 优先使用有明确许可的公开资源。
- 保存 Source URL。
- 保留作者、机构和许可信息。
- 不能默认把所有公开网页的题干全文复制进本地数据库。
- 必要时只保留链接和索引信息，并跳转原网站。
- 原网站具有独立判题环境时，允许用户跳转完成练习。

# 第十四部分：Settings

## 83. Global Settings

全局统一配置：

- Appearance
- Language
- AI Models
- Retrieval
- Personalization
- About

Privacy & Data 是否独立成项仍属于建议。

## 84. Appearance

【已确认】

- Light
- Dark
- System

【建议】

- Reduce Motion
- Compact Mode

不默认提供大量主题颜色。

## 85. Language

【已确认】

第一版以英文 UI 为主。

未来支持简体中文。

AI 根据提问语言自动选择回复语言，不提供必要的独立回复语言设置。

UI Language 不改变原始文档和聊天历史。

## 86. AI Models

【已确认】

全局统一管理：

- Chat
- Embedding
- Reranker

不按课程分别配置。

### 86.1 Provider 接入

采用混合方案：

- 优先复用 LiteLLM 等成熟模型网关；
- 支持 OpenAI-compatible API；
- 支持本地或远程自部署模型；
- 不自己维护庞大的服务商接入体系。

参考：

- LiteLLM
- Open WebUI
- LibreChat

最终选型需要单独技术评估。

### 86.2 模型设置页面

建议：

```
AI Models

Providers
  OpenAI Compatible
  Local Server
  [+ Add Provider]

Default Models
  Chat Model
  Embedding Model
  Reranker (Optional)
```

### 86.3 Add Provider

建议字段：

- Provider Type
- Display Name
- Base URL
- API Key
- Model IDs
- Test Connection

对于无法自动发现模型的服务，允许手动填写 Model ID。

### 86.4 安全

API Key 应使用安全存储机制，不以明文展示给其他用户。

服务端调用第三方 API 时避免泄露凭据。

## 87. Retrieval

【已确认】

统一全局配置，不做课程级参数覆盖。

### 87.1 基础模式

- Keyword
- Vector
- Hybrid

默认建议 Hybrid。

### 87.2 高级参数

建议提供可折叠区域：

- Top-K
- Chunk Size
- Chunk Overlap
- Similarity Threshold
- Reranker
- Ranking Weights

不要求普通用户必须理解或修改这些参数。

### 87.3 Index Management

建议显示：

- Current Embedding Model
- Index Status
- Indexed Documents
- Rebuild Index
- Failed Index Tasks

更换 Embedding 模型时，提示需要重建不兼容索引。

## 88. Personalization

建议包含：

- Learning Preferences
- Memory Summary

Memory 用于保存用户学习偏好和长期背景。

Knowledge 用于课程知识结构。

二者在数据模型中应区分。

## 89. Privacy & Data

【建议】

只管理全局数据：

- Export All Data
- Clear Cache
- Storage Information
- Privacy Information
- Account Data

日常删除应放在对应管理页面。

## 90. Course Settings

【已确认】

只保留：

### General

- Course Name
- Description
- Icon

### Learning Preferences

- Learning Goals
- Key Topics
- Preferred Explanation Style

不包含：

- 课程级 Chat Model；
- 课程级 Embedding；
- 课程级 Reranker；
- 课程级 RAG 参数；
- 课程级 Knowledge 自动化开关。

Knowledge 由 AI 自动管理。

# 第十五部分：归档、删除与数据生命周期

## 91. 三种操作

| 操作               | 含义           |
| ------------------ | -------------- |
| Archive            | 隐藏但保留数据 |
| Delete             | 进入 Trash     |
| Permanently Delete | 永久删除       |

### 91.1 Archive

可恢复。

默认搜索结果可以不展示归档内容，也可以通过筛选查看。

### 91.2 Delete

优先采用软删除。

记录 deleted_at 和删除范围。

### 91.3 Permanently Delete

必须再次确认。

执行时处理文件、关联关系和派生索引。

## 92. 课程删除

【已确认方向】

课程及其内部学习数据作为整体进入 Trash。

永久删除时需要明确列出数据影响范围。

## 93. 文档删除

【已确认】

默认不删除相关对话。

可选择同时删除关联对话。

如果没有删除对话，应保留必要的历史引用快照及来源不可用状态。

## 94. 对话删除

【已确认】

删除一个节点，删除其子树。

不影响兄弟分支。

被其他对象共享的来源和知识点不能无条件一起删除。

## 95. 高亮删除

【已确认主要规则】

删除普通关联中的一个高亮，不立即删除对话。

删除某个锚定子对话的最后一个高亮时，提示同时删除该子对话及其后代。

共享高亮和多来源对话属于待细化边界。

## 96. Question 删除

从 Question Bank 移除，不等于删除原始题目来源。

从 Mistake Review 移除，不等于删除作答记录。

从 Collection 移除，不等于删除 Question。

# 第十六部分：数据库设计指导

## 97. 推荐采用的核心关系实体

以下为逻辑数据模型，不是最终 SQL Schema。

### 97.1 用户与课程

- User
- Course
- CoursePreference
- CourseActivity

### 97.2 文档

- Document
- Folder
- DocumentPage
- DocumentProcessingTask
- DocumentChunk
- DocumentIndex
- Highlight

### 97.3 对话

- Conversation
- Message
- MessagePart
- Reference
- ConversationHighlight
- ConversationKnowledge
- ConversationDocument
- ConversationState

### 97.4 Knowledge

- KnowledgePoint
- KnowledgeRelation
- KnowledgeDocument
- KnowledgeHighlight
- KnowledgeConversation
- KnowledgeNote

### 97.5 Practice

- Question
- QuestionSource
- QuestionAnswer
- QuestionKnowledge
- QuestionCollection
- CollectionMembership
- QuestionInboxItem
- QuestionBankItem
- PracticeSession
- QuestionAttempt
- MistakeRecord

### 97.6 AI 与检索

- ProviderConfiguration
- ModelConfiguration
- EmbeddingConfiguration
- IndexJob
- RetrievalLog（可选）
- AISummary
- UserMemory

### 97.7 系统管理

- ArchiveRecord 或统一归档字段
- TrashRecord 或统一软删除字段
- ActivityLog
- UserSetting

## 98. 关键关系

### Course ↔ Document

一对多。

### Course ↔ Conversation

一对多。

### Conversation ↔ Conversation

自关联，一对多，对应父子树。

### Conversation ↔ Message

一对多。

### Document ↔ Highlight

一对多。

### Highlight ↔ Conversation

多对多。

### Knowledge ↔ Conversation

多对多。

### Knowledge ↔ Document

多对多。

### Knowledge ↔ Question

多对多。

### Question ↔ QuestionSource

一对多。

### Question ↔ QuestionAnswer

一对多。

### Question ↔ QuestionAttempt

一对多。

### PracticeSession ↔ QuestionAttempt

一对多。

## 99. Conversation 建议字段

- id
- course_id
- parent_id
- primary_document_id（可空）
- scope
- title
- created_at
- updated_at
- archived_at
- deleted_at

需要支持递归查询祖先链和子树。

对于跨文档引用，不应只依赖 primary_document_id，应使用独立的关联表。

## 100. Message

建议字段：

- id
- conversation_id
- role
- content
- created_at
- status
- model_id
- parent_message_id（可选）

对于多模态内容和引用，可以使用 MessagePart。

## 101. Highlight

建议字段：

- id
- source_type
- document_id（可空）
- message_id（可空）
- page_number（可空）
- text_snapshot
- position_data
- color
- created_at
- deleted_at

PDF 高亮应保存能精确恢复的文本层位置或页面坐标。

不要仅存一段被选中的字符串。

## 102. Reference

建议字段：

- id
- message_id
- highlight_id（可空）
- source_document_id（可空）
- source_message_id（可空）
- text_snapshot
- position_data
- created_at

需要明确区别草稿引用和已发送消息引用。

## 103. Knowledge Point

建议字段：

- id
- course_id
- canonical_name
- description
- origin
- created_at
- updated_at
- deleted_at

KnowledgeRelation 建议保存：

- source_id
- target_id
- relation_type
- confidence
- origin

## 104. Question

建议字段：

- id
- course_id
- canonical_content
- type
- difficulty
- extraction_status
- created_at

QuestionSource 保存多个来源。

QuestionAnswer 保存多个参考答案、来源和验证状态。

QuestionAttempt 保存每一次作答。

## 105. 统一删除策略

不建议只依赖数据库外键的 ON DELETE CASCADE 处理所有业务删除。

原因包括：

- 文档删除不一定删除对话；
- 知识点和高亮可能被多个对象共享；
- 题目来源与收藏记录生命周期不同；
- 用户需要 Trash 和恢复；
- 向量索引、附件和文件存储不在普通外键体系内。

应在业务服务层统一处理删除计划、事务和异步清理。

# 第十七部分：系统技术架构指导

## 106. 建议模块

```
Frontend
  ├── Course UI
  ├── Document Viewer
  ├── Conversation Workspace
  ├── Knowledge UI
  ├── Practice UI
  └── Settings UI

Backend API
  ├── Course Service
  ├── Document Service
  ├── Conversation Service
  ├── Knowledge Service
  ├── Question Service
  ├── Search Service
  └── Settings Service

AI Services
  ├── Model Gateway
  ├── RAG Retrieval
  ├── Embedding
  ├── Knowledge Extraction
  ├── Course Summary
  ├── Question Extraction
  └── AI Tutoring / Explanation

Storage
  ├── Relational Database
  ├── File Storage
  ├── Full-text Index
  └── Vector Index
```

## 107. 推荐实现原则

- 主业务关系使用关系型数据库。
- 文档原文件独立存储。
- 文档分块保存文本、位置和来源。
- 全文检索与向量检索逻辑分离。
- 对话消息与对话树分离。
- 高亮与引用关系分离。
- 练习历史与题目本体分离。
- AI 提取与索引构建采用异步任务。
- 可以失败重试，不阻塞正常阅读和聊天。

## 108. 开源复用方向

### 文档

评估成熟 PDF 阅读组件及 PPT 渲染方案。

### AI Provider

优先评估 LiteLLM、Open WebUI 和 LibreChat 的相关机制。

### RAG

优先采用现成的全文索引、向量检索、Reranker 和模型服务接口。

### Practice

研究 DeepTutor 的检索、教学辅助、题目处理与练习机制。

### Knowledge Graph

后续可评估成熟的图可视化组件。

注意：参考开源实现不代表可以无条件复制全部代码。必须检查版本、许可证、接口、依赖和维护成本。

# 第十八部分：空状态、加载状态与异常

## 109. 全局空状态

没有课程时，提供 Create Course。

没有搜索结果时，展示简洁提示和清除筛选入口。

没有最近活动时，不显示空的统计卡片。

## 110. Documents

### No Documents

显示：

```
No documents yet
```

提供 Upload。

### Processing

允许阅读已上传文件，但尚未完成检索索引时显示简洁状态。

### Processing Failed

提供 Retry。

### Duplicate File

提示重复文件并提供合理处理选项。

## 111. Conversations

### No Conversations

提供 New Chat 或从文档选区提问。

### Loading

显示简洁消息骨架，不阻塞文档阅读。

### Failed Response

保留用户消息和草稿，允许 Retry。

### Deleted Source

显示 `Source unavailable`。

## 112. Knowledge

没有知识点时显示：

```
Knowledge points will appear as you learn.
```

允许手动添加。

AI 识别失败不应该妨碍正常聊天。

## 113. Practice

### Empty Question Bank

提示从课程资料提取题目，或使用 Find Questions。

### No Results

允许更换筛选、搜索公开来源，必要时提供主动 AI 生成入口。

### Answer Conflict

不能静默自动判分。

### No Assessment Data

不展示虚构掌握程度。

## 114. Quick Ask

临时对话未保存时关闭，建议保留简洁的防误关闭机制。

用户点击 Open Full Chat 后，不重新生成已有回复。

## 115. 删除异常

删除失败时：

- 不在 UI 中假装成功；
- 显示错误；
- 允许重试；
- 保持可恢复状态；
- 避免部分子树删除导致关系损坏。

# 第十九部分：前端原型交付要求

## 116. 需要制作的主要原型页面

### 全局层

1. Home — 有课程。
2. Home — 首次使用空状态。
3. Create Course 弹窗。
4. Global Search。
5. Global Settings。

### 课程层

1. Course Home。
2. Course Summary 折叠。
3. Course Summary 完整页。
4. Course Settings。

### 文档层

1. Documents List。
2. Documents Grid。
3. Folder Dropdown。
4. Create Folder。
5. Upload Dialog。
6. Document Details Drawer。
7. Document Workspace — 初始状态。
8. Document Workspace — 历史对话状态。
9. Document Workspace — 新对话状态。
10. Document Workspace — 高亮选区。
11. Document Workspace — 多引用草稿。
12. Document Workspace — 子对话。
13. Document Workspace — 孙对话。
14. Document Workspace — 多分支 Tabs。
15. Document Workspace — 多分支 Dropdown。
16. All Conversations Drawer。
17. Delete Highlight Confirmation。
18. Maximize Document。
19. Maximize Conversation。
20. PPT Workspace。

### 对话层

1. Conversations All。
2. Course Conversations。
3. Document Conversations。
4. Conversation Tree Expanded。
5. Quick Ask。
6. Open Full Chat 转换。

### Knowledge 层

1. Knowledge Overview。
2. Knowledge Detail。
3. Knowledge Inline Tags。
4. Edit/Merge Knowledge。
5. Knowledge Graph（后续）。

### Practice 层

1. Practice Home。
2. Find Questions。
3. Question Details Drawer。
4. Question Bank。
5. Question Inbox。
6. Collections。
7. Start Practice Dialog。
8. One Question Mode。
9. All Questions Mode。
10. Answer Explanation。
11. Practice History。
12. Practice History Detail。
13. Mistake Review。

### 设置层

1. Appearance。
2. Language。
3. AI Models。
4. Add Provider。
5. Retrieval。
6. Index Management。
7. Personalization。
8. Privacy & Data（待定）。

这些是原型状态和页面，不代表最终一定要有 61 条独立前端路由。很多应实现为同一页面的不同状态、弹窗或抽屉。

## 117. 原型制作原则

所有原型使用英文 UI 文案。

尽量使用真实产品风格而不是营销风格。

原型需包含：

- 正常状态；
- Hover 状态；
- Selected 状态；
- 空状态；
- 加载状态；
- 弹窗；
- 抽屉；
- 错误；
- 删除确认；
- 层级导航；
- 分支切换；
- 引用定位。

特别是 Document Workspace，必须制作可演示的交互状态，不能只提供一张静态双栏截图。

# 第二十部分：优先级与实现阶段

## 118. P0 — 核心可用版本

建议优先实现：

- Course CRUD；
- Documents 上传与管理；
- PDF 阅读与文字选择；
- 基础 Chat；
- 文档锚定引用；
- 文档高亮；
- 完整聊天消息记录；
- 顶级对话和子对话树；
- 兄弟分支切换；
- 左右面板与层叠导航；
- Conversations 关键词搜索；
- 文档全文检索；
- 最基础 RAG；
- 全局 Chat/Embedding 配置。

这一阶段必须优先验证层叠交互是否自然，以及高亮是否可以可靠恢复。

## 119. P1 — 完整学习系统

- Course Assistant；
- Quick Ask；
- Course Summary；
- Knowledge 自动抽取；
- Knowledge 详情和关联；
- 历史问答检索增强；
- Practice Question Bank；
- Question Inbox；
- 基础练习；
- Practice History；
- Mistake Review；
- 完善删除和归档。

## 120. P2 — 高级功能

- Knowledge Graph；
- Personalized Practice；
- 高级题目质量评估；
- 更完善的 Web Question Retrieval；
- 高级 Reranking；
- 学习掌握程度估计；
- 多来源题目冲突处理增强；
- 更复杂的教学 Agent 能力。

这里的 P0/P1/P2 是建议实施顺序，不应误认为产品范围已经被正式删减。

# 第二十一部分：核心验收场景

## 121. 文档学习闭环

1. 创建课程。
2. 上传 PDF。
3. 打开文档。
4. 选中一段文字。
5. 选择 Ask New AI。
6. 自动产生高亮和引用。
7. 在新对话中发送问题。
8. AI 回答。
9. 继续多轮追问。
10. 选中 AI 回答的一段内容。
11. 再次 Ask New AI。
12. 原对话折叠，新的子对话打开。
13. 使用面包屑切回原对话。
14. 通过高亮返回子对话。
15. 关闭后重新打开，恢复相关状态。

## 122. 多分支闭环

1. 打开 Parent Chat。
2. 创建 Child A。
3. 从父对话另一处高亮创建 Child B。
4. 使用 Tabs 切换 A、B。
5. 子分支增加至 5 个。
6. 自动变为 Dropdown。
7. 删除其中一个分支。
8. 根据剩余数量恢复相应切换器。
9. 验证所有兄弟分支上下文互不污染。

## 123. 知识沉淀闭环

1. 完成一段正式对话。
2. AI 自动识别知识点。
3. 自动关联已有知识点或创建新知识点。
4. 对话顶部显示紧凑 Knowledge。
5. 进入 Knowledge Detail。
6. 查看相关文档与对话。
7. 点击来源返回 Document Workspace。
8. 用户修改错误关联。

## 124. Practice 闭环

1. 上传习题 PDF。
2. AI 提取题目。
3. 进入 Question Inbox。
4. 用户选择收录。
5. 进入 My Question Bank。
6. 按知识点搜索。
7. 从网上补充现成题目。
8. 合并重复来源。
9. 开始练习。
10. 提交答案。
11. 保存 Attempt。
12. 错题自动加入 Mistake Review。
13. 查看轻量解析。
14. 点击 Open Full Chat 深入追问。
15. 更新 Knowledge 的练习证据。

## 125. 数据管理闭环

1. 归档文档。
2. 恢复文档。
3. 删除文档但保留对话。
4. 验证历史对话仍可打开。
5. 验证来源显示不可用。
6. 删除父对话。
7. 验证子树进入 Trash。
8. 验证其他共享知识点和来源不被误删。
9. 恢复被删除对象。
10. 验证索引和关联状态一致。

# 第二十二部分：尚未冻结的内容

需要注意，以下内容应继续产品评审，不能直接视为已确认需求：

1. 层叠导航在所有深度下的完整状态转移规则。
2. 文档原文 Ask New AI 创建顶级对话还是子对话。
3. 含多个来源高亮时的最后锚点删除规则。
4. 多个子分支在导航栏内的精确布局。
5. 课程级对话是否支持与文档对话完全一致的层叠体验。
6. Quick Ask 是否允许关闭后短时间恢复。
7. 全局首页的最终信息密度。
8. Course Home Learning Overview 的准确位置。
9. PPT 文本选择、高亮的技术能力边界。
10. 跨文档引用时如何打开来源。
11. 跨课程知识点的复用规则。
12. Knowledge 自动合并的安全规则。
13. 复杂题型、编程题的评分方式。
14. 开源模型接入方案的最终技术选型。
15. 部署架构、多用户、权限和存储策略。

这些将在文档后的核对与问题清单中进一步说明。

**本稿状态：产品主体功能已整合，部分边界规则和技术选型待最终确认。**