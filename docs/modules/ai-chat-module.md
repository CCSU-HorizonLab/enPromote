# AI 对话、出题与口语评测模块 README

## 模块功能说明

本模块承接场景学习中的大语言模型对话交互、自适应出题、听力生成、多维度口语发音评测及 AI 口语教练纠偏闭环：

- **AI 自由对话与角色教练**：流式 SSE 对话，支持性格设定（`gentle` / `blunt` / `tsundere` / `cold` / `exaggerated`）与复习词强制穿插规则
- **任务式场景对话**：第 5 关实战训练核心引擎，校验必用目标词汇完成度并生成 `completionReport`
- **AI 动态题目与听力生成**：结合场景与错题弱项，通过统一 AI 网关动态生成题目与听力文本
- **科大讯飞 ISE 口语评测**：基于 WebSocket 流式协议（`wss://ise-api.xfyun.cn/v2/open-ise`）对单词、句子、段落、自由说进行发音准确度、流利度、完整度与音素级评分；支持本地 `USE_MOCK_ISE=true` 离线 Mock
- **AI 口语教练实时反馈**：结合讯飞评测低分维度与弱项单词，动态决策 `retry`（微片段跟读复练）或 `next`（进阶场景句）

---

## 前端页面与组件

- `/review-ai-chat`：`frontend/src/views/ReviewAIChat.vue`（复盘与 AI 专项练兵中枢）
- `/aiChatExer`：`frontend/src/views/aiChatExer.vue`（AI 自由对话与任务对话界面）
- `/oral`：`frontend/src/views/oral.vue`（独立口语测评练习页）
- 核心组件与工具：`AIChatPractice.vue`、`AIQuestionPractice.vue`、`OralEvaluation_new.vue`、`OralPractice.vue`、`frontend/src/utils/audioPcm.ts`

---

## 主要接口/API

### 1. AI 对话与教练接口 (`/api/aiApi` -> `server/router/ai.js`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/aiApi/aiChat` | SSE 流式自由对话 |
| GET | `/api/aiApi/history_messages` | 获取普通对话历史消息（支持 `?sessionId=`） |
| POST | `/api/aiApi/restartConversation` | 归档当前自由对话（保留历史会话记录）并重置新会话 |
| GET | `/api/aiApi/freeChatSessions` | 获取自由 AI 对话的历史会话列表（含进行中与已归档） |
| GET | `/api/aiApi/freeChatSessions/:sessionId` | 获取指定自由对话会话的完整消息详情 |
| POST | `/api/aiApi/ai_generate_question` | AI 生成题目 |
| GET | `/api/aiApi/practice_words` | 获取当前用户可练词汇清单 |
| POST | `/api/aiApi/oralCoachFeedback` | 基于口语评测结果返回结构化 JSON 教练反馈，传入 `recordId` 时回写 `OralPracticeRecord` |
| POST | `/api/aiApi/startTaskChat` | 创建任务式场景对话会话（`AiChatSession`） |
| POST | `/api/aiApi/taskChat` | 推进任务对话并追踪目标词使用 |
| GET | `/api/aiApi/getSessionStatus/:sessionId` | 查询任务会话进度与任务完成状态 |
| POST | `/api/aiApi/endSession` | 结束任务会话并生成 `completionReport` |
| POST | `/api/aiApi/saveChatMessage` | 保存聊天消息 |
| GET | `/api/aiApi/getChatHistory` | 获取任务会话历史列表 |
| DELETE | `/api/aiApi/deleteChatSession` | 删除指定聊天会话 |

### 2. AI 题目与听力生成 (`/api/question` & `/api/listening`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/question/generate` | 生成第 4 关情景题（默认使用后台统一配置模型；可选 `aiProvider` 覆盖） |
| GET | `/api/question/list` | 查询用户题目列表 |
| POST | `/api/question/submit` | 提交题目作答结果 |
| POST | `/api/listening/generate` | 生成场景听力素材与理解题（统一走 `aiGateway`），登录态自动入库 `ListeningExerciseRecord` 并返回 `exerciseId` |
| POST | `/api/listening/:id/submit` | 提交听力作答并自动判分持久化 |
| GET | `/api/listening/history` | 获取用户 AI 听力练习历史记录 |

### 3. 口语评测接口 (`/api/oral` -> `server/router/oral.js`)

> 注：在 `server/app.js` 中，`/api/oral` 挂载于 `requireAuth` 之前，保持公开可测；已登录用户的评测会自动保存至 `OralPracticeRecord` 并返回 `recordId`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/oral/evaluate` | 单条音频评测（`multipart/form-data`，支持 `.pcm` / `.wav` / `.webm`），已登录时落库并返回 `recordId` |
| POST | `/api/oral/batch-evaluate` | 批量文本对照评测，已登录时逐条落库并按 `batchGroupId` 归组 |
| GET | `/api/oral/config` | 返回支持的题型（`word/sentence/paragraph/free`）与学段等级（`primary/junior/senior/college`） |
| GET | `/api/oral/history` | 获取当前登录用户的口语评测历史、平均分与高频弱项词（需登录） |
| GET | `/api/oral/history/:id` | 获取单条口语评测完整详情（含词/音素打分与 AI 教练反馈，需登录） |

---

## 数据结构与服务组件

### 1. AiChatSession (`server/modules/AiChatSession.js`)

保存第 5 关任务对话的任务目标列表（`tasks`）、实时计数（`progress`）、完整消息流（`messages`）和结案报告（`completionReport`）。

### 2. aiConversation (`server/modules/aiConversation.js`) & Question (`server/modules/Question.js`)

分别保存自由对话历史（支持 `sessionId` 多会话归档与 `aiModelId` 记录）以及第 4 关 AI 生成题目及作答记录。

### 3. OralPracticeRecord (`server/modules/OralPracticeRecord.js`) & ListeningExerciseRecord (`server/modules/ListeningExerciseRecord.js`)

分别持久化每次讯飞/Mock 口语评测的得分维度、词级/音素弱项、关联 AI 教练反馈，以及 AI 听力生成材料与作答成绩。

### 3. 口语评测服务与凭证配置

- `server/config/xunfei.js`：纯读取环境变量 `XUNFEI_APP_ID`、`XUNFEI_API_KEY`、`XUNFEI_API_SECRET`（不再硬编码默认密钥）。
- `server/utils/xunfeiIse.js`：自动剥离 WAV 头提取裸 16kHz L16 PCM、`hmac-sha256` URL 鉴权并分帧通过 WebSocket 推流至讯飞，解析返回的评分 XML。
- `server/services/xunfeiIseService.js` & `server/services/mockXunfeiIseService.js`：由 `USE_MOCK_ISE === 'true'` 开关在 `server/router/oral.js` 加载时切换真实与离线模拟服务。

---

## 模型与环境变量配置说明

全站大语言模型调用已统一收敛到 **Vercel AI SDK** 网关（`server/services/aiGateway.js` + `server/modules/AiConfig.js`），不再在各业务路由中硬编码 `qwen-turbo` 或各自初始化 OpenAI 客户端：

1. **统一调度与后台热切换**：
   - 普通用户端界面**不提供**模型切换选择器；管理员可通过后台接口 `GET /api/admin/ai-config` 查看已脱敏配置，并通过 `PUT /api/admin/ai-config` 热切换全站默认模型（`defaultModelId`）、AVG 模型（`avgTextModelId`）以及各提供商 Endpoint / Key override。
   - 若数据库未设置覆盖，则按 `DEFAULT_AI_MODEL` -> `deepseek` -> `aliyun` -> `google` -> `custom` 自动选取首个有效 API Key 的提供商。
2. **DeepSeek / 通用 OpenAI 兼容网关**：读取 `AI_BASE_URL`（默认 `https://api.deepseek.com`）与 `AI_API_KEY`。
3. **阿里云百炼 DashScope**：读取 `ALIYUN_API_KEY`（或 `DASHSCOPE_API_KEY`）与 `ALIYUN_BASE_URL`（默认 `https://dashscope.aliyuncs.com/compatible-mode/v1`）。`server/config/serve.js` 已移除错误回退到 `AI_API_KEY` 的逻辑，避免未配置百炼 Key 时误发 DeepSeek Key 导致 `401`。
4. **Google Gemini (`@ai-sdk/google`)**：读取 `GOOGLE_GENERATIVE_AI_API_KEY`；仅针对 Google 请求按 `PROXY_HOST` / `PROXY_PORT`（或 `HTTPS_PROXY`）创建局部 `undici.ProxyAgent`，不再调用 `setGlobalDispatcher()` 劫持国内接口流量。模块 B 的原生音频转写与 `gemini-3.8-flash-lite-tts` 语音合成同样复用该隔离代理。

---

## 与其他模块的关系

- **单词学习模块**：`/api/aiApi/practice_words` 与例句生成复用 `Word` / `UserWord` 数据。
- **闯关与角色剧情模块**：支撑模块 A 第 4 关（AI 题目）与第 5 关（任务对话）。
- **AVG 双引擎模块**：`/avg-test` 的语音对话与 TTS 合成独立使用 `server/test-new-model/services/` 下的 Gemini 服务链。
