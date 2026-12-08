# WordWise (enPromote) 模块开发文档索引

WordWise 是一个面向中文学习者的沉浸式英语学习 Web 应用。系统围绕 **“5 阶梯场景训练（模块 A）+ 3 回合高光角色博弈（模块 B）+ AI 口语评测教练 + 遗忘曲线复盘 + 管理审计后台”** 构建完整学习与运维闭环。

---

## 技术栈全景

### 前端 (`frontend/`)

- **框架与构建**：Vue 3 (`^3.5.13`)、TypeScript、Vite 6
- **路由与状态**：Vue Router 4、Pinia
- **UI 与通信**：Element Plus、Axios、原生 CSS / Scoped CSS（统一暖纸墨绿学习视觉令牌 `assets/css/global.css`）
- **音频与可视化**：Web Audio API（16kHz/16bit PCM 录音）、SVG 扁平插画角色/场景组件（`components/avg/`）

### 后端 (`server/`)

- **运行时与 Web 框架**：Node.js（Docker 镜像基于 Node 20）、Express 5 (`^5.1.0`)
- **数据库与会话**：Mongoose 8 + MongoDB、`express-session` + `connect-mongo`
- **认证与安全**：`bcrypt`、邮箱验证码（`nodemailer` + `VerificationCode` TTL）、IP/账号双层登录限流、`authVersion` 会话失效控制、`AdminAuditLog` 操作审计
- **工程与运维**：Winston（按大小轮转 + `logViewer` 按天清理）、Morgan、Multer（50MB 音频/头像内存与磁盘解析）、Docker + Nginx 反向代理

### 数据库与外部 AI / 语音服务

- **MongoDB**：用户账号、角色与章节进度、词库与记忆状态（`Word` / `UserWord`）、学习日报（`StudyRecord`）、AI 会话、好友聊天与后台审计日志
- **Redis**：预留缓存组件（`config/redis.js` / `utils/redisCache.js`），Docker 编排已自带并开启 AOF 持久化（当前主业务限流/会话仍以内存与 MongoStore 为主）
- **统一 AI 网关 (`ai` + `@ai-sdk/google` + `@ai-sdk/openai-compatible` -> `server/services/aiGateway.js`)**：统一调度 DeepSeek、阿里云百炼 DashScope、Google Gemini 与自定义 OpenAI 兼容接口，覆盖 AI 对话、出题、听力、例句、口语教练反馈及模块 B AVG 对白/结构化结算；代理（`ProxyAgent`）严格隔离给 Google 请求
- **Google Gemini 多模态语音直连 (`server/test-new-model/services/`)**：模块 B 原生音频转写与 `gemini-3.8-flash-lite-tts` 语音合成
- **科大讯飞 ISE（或 `USE_MOCK_ISE=true` 离线 Mock）**：WebSocket 流式英文发音多维评分

---

## 项目结构

```text
enPromote/
├── frontend/                          # Vue 3 + Vite 前端工程
│   └── src/
│       ├── api/                       # 接口请求封装（auth / word / avg / admin / friend 等）
│       ├── assets/css/global.css      # 全站暖纸墨绿主题 CSS 变量
│       ├── components/
│       │   ├── avg/                   # 模块 B 解耦舞台、背景与扁平 SVG 人物立绘
│       │   ├── story/ & tasks/        # 历史剧情任务组件
│       │   └── ...                    # 词汇、拼写、听力、AI 题目、口语、报告、聊天组件
│       ├── composables/               # PCM 录音等组合式函数
│       ├── router/router.ts           # 前端路由与登录/管理端守卫
│       ├── stores/                    # Pinia（userStore / chatStore / friendStore）
│       └── views/                     # 页面视图（Home / AdventureStory / AvgTestView / Admin* 等）
├── server/                            # Express 5 后端工程
│   ├── ai/                            # 题目/例句生成器及提示词资产
│   ├── config/                        # serve / db / redis / aliyun / xunfei / chapters / sceneVocabularies / seedAccounts
│   ├── middleware/auth.js             # requireAuth / requireAdmin / requireAdminOrManager
│   ├── modules/                       # Mongoose 模型与服务（User, Word, UserWord, AdminAuditLog 等）
│   ├── router/                        # REST API 路由切片
│   ├── scripts/                       # 运维脚本（seedUsers.js, migrateLegacyUserFields.js 等）
│   ├── services/                      # 统一 AI 网关 (aiGateway)、讯飞 ISE / Mock ISE / 验证码邮件 / 词汇学习服务 / 学习报告 Mock
│   ├── test-new-model/                # 模块 B AVG 博弈沙盘引擎、路由与剧本资产（scenarioGraph / npcProfiles）
│   ├── utils/                         # logger / logViewer / auditLog / loginThrottle / sceneWordSync / spacedRepetition
│   ├── word/ & vocabulary/            # CET-4 等静态词库 JSON
│   └── app.js                         # 后端入口
├── docker/                            # 容器化编排（Dockerfile, Dockerfile.frontend, docker-compose.yml, nginx.conf）
├── docs/modules/                      # 模块文档目录
├── public/avatars/                    # 用户上传头像静态目录
├── .env.example                       # 本地环境变量模板
└── docker-compose.yml                 # 根目录 Docker Compose include 快捷入口
```

---

## 模块文档导航

| 文档 | 覆盖范围 | 备注 |
| --- | --- | --- |
| [用户与认证模块](./user-module.md) | 注册/登录、邮箱验证码、重置密码、防爆破限流、`authVersion`、`User.chapters`、签到 | 已同步安全加固与邮箱校验 |
| [后台管理、日志与审计模块](./admin-module.md) | `/admin` 用户管理、`manager` 只读权、运行日志检索清理、`AdminAuditLog`、种子账号脚本 | 新增模块文档 |
| [单词学习模块](./vocabulary-module.md) | `Word` / `UserWord`、场景核心词库 `HOTEL_SCENE_WORDS`、词池回流 `avg_boss`、收藏、例句 | 已修正 Schema 与路由映射 |
| [闯关与角色剧情模块](./adventure-story-module.md) | `/chapters` ➔ `/adventure` ➔ `/adventure-story` ➔ `/avg-test` 全链路与特权互通 | 已同步合流与旧路由重定向 |
| [AVG 5+1 双引擎架构白皮书](./avg-dual-module-architecture.md) | 5 关输入 + 3 回合博弈、Cards/Speak 双模态、NG+ 午夜盲听、黑金特权与 `/api/avg-test/*` | 已同步最新生产实现 |
| [AI 对话与口语评测模块](./ai-chat-module.md) | `/api/aiApi/*`（含口语教练反馈）、`/api/oral/*`、讯飞 ISE 与多模型配置说明 | 已同步最新接口与模型现状 |
| [复习与学习报告模块](./review-report-module.md) | 艾宾浩斯复习计划、每日报告、效率趋势、质量诊断、`skipStudyRecord` 去重 | 已同步 `ReviewAIChat` 入口 |
| [好友与社交模块](./social-module.md) | 好友关系、私聊会话、隐私/通知设置、排行榜与学习对比 | 已核对全部 Schema |

> 历史演进归档（仅供回溯早期设计思路，不再作为现行接口规范）：
> - [AVG v1.0 DND 架构设计（已归档）](./avg-interactive-system-design.md)
> - [AVG v2.0 七关咖啡馆提案（已归档）](./avg-architecture-v2-proposal.md)

---

## 快速启动与部署

### 方式一：本地开发环境

1. **配置环境变量**：在 `server/` 目录创建 `server/.env`（可基于根目录 `.env.example` 复制并修改）：
   ```env
   PORT=3000
   HOST=localhost
   DB_URL=mongodb://localhost:27017/EnglishMastery
   SESSION_SECRET=your-super-secret-key
   COOKIE_SECURE=false
   USE_MOCK_ISE=true
   # 按需填入 DeepSeek / 阿里云百炼 / Gemini / 讯飞 / SMTP 邮件配置
   ```
2. **安装依赖**：分别在 `server/` 和 `frontend/` 执行 `npm install`（或 `pnpm install`）。
3. **初始化测试账号**（可选，需先启动 MongoDB）：
   ```bash
   cd server
   npm run seed:users
   ```
4. **启动前后端**：
   - 后端：`cd server && npm start`（默认监听 `http://localhost:3000`）
   - 前端：`cd frontend && npm run dev`（默认监听 `http://localhost:5173`，通过 Vite 代理 `/api`）

### 方式二：Docker 一键部署

项目根目录包含 `docker-compose.yml`（指向 `docker/docker-compose.yml`），完整说明见 [docker/README.md](../../docker/README.md)：

1. 复制环境模板：`cp docker/env.docker.example .env`（按需填入密钥；纯 HTTP 部署保持 `COOKIE_SECURE=false`）。
2. 启动容器：`docker compose up -d --build`（默认仅将 Nginx `80` 对外暴露，MongoDB/Redis/Node 端口默认绑定 `127.0.0.1`）。
3. 首次初始化角色账号（生产环境必须传 `--allow-production` 与 `SEED_*_PASSWORD`）：
   ```bash
   docker exec -it -e SEED_ADMIN_PASSWORD="..." -e SEED_MANAGER_PASSWORD="..." -e SEED_USER_PASSWORD="..." enpromote-server node scripts/seedUsers.js --allow-production
   ```

---

## 开发与维护说明

- **鉴权保护**：[server/app.js](../../server/app.js) 在 `/api/oral` 与 `/api/avg-test` 之后挂载了全局 `app.use('/api', requireAuth)`；公开接口由 `server/middleware/auth.js` 的 `publicAuthRoutes` 白名单放行。
- **代理机制**：`server/config/serve.js` 的 `getProxyUrl()` 仅在显式设置 `HTTPS_PROXY` / `HTTP_PROXY` 或非空 `PROXY_HOST` 时启用本地代理，避免无代理的容器/服务器环境误连 `127.0.0.1:7897`。
- **历史路由兼容**：`frontend/src/router/router.ts` 已将 `/story`、`/story/:storyId`、`/chapter/:storyId/:chapterId` 重定向至 `/adventure-story`；部分遗留页面（如 `/vocabulary-legacy`、`/listening-legacy`、`/chapter5`）仅作兼容保留，新功能开发请优先围绕核心路径迭代。
