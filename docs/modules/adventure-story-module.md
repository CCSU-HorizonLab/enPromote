# 闯关与角色剧情模块 README

## 模块功能说明

闯关与角色剧情模块承载平台的主学习主线。当前产品已将旧版孤立剧情页合并收拢为 **“模块 A（5 阶梯基础训练）+ 模块 B（3 回合 Boss 实战博弈）”** 的双轨联动架构：

- `/chapters`：场景大厅（`ChapterSelection.vue`），展示全部主题场景、进度状态，并提供直接切章与二周目盲听直达入口
- `/adventure`：当前场景训练台（`adventure.vue`），线性解锁并推进 5 个基础训练微关卡，底部展示 Boss 战入口与黑金免修状态
- `/adventure-story`：剧情与实战双轨指挥中枢（`AdventureStory.vue`，合并原 `/story` 系列路径），总览当前场景与全局双轨战绩、一键续战或直通二周目午夜盲听
- `/avg-test`：模块 B 沉浸式 AVG 实战舞台（`AvgTestView.vue`），围绕场景 NPC（如皇家花园酒店大堂经理 Arthur）展开 3 回合语用博弈，支持策略卡/语音/打字双模态交互及黑金认证结算

核心主线链路：

```text
词汇学习(wordP) -> 拼写练习(spellP) -> 听力训练(listenP) -> AI 题目(customsP) -> 实战对话(coverP)
                                                                                 │
                                          【解锁模块 B · Boss 实战博弈 (/avg-test)】
```

---

## 前端路由与组件

| 路由路径 | 页面组件 | 说明 |
| --- | --- | --- |
| `/chapters` | `frontend/src/views/ChapterSelection.vue` | 场景选择、分类与主线切换 |
| `/adventure` | `frontend/src/views/adventure.vue` | 5 关场景训练台与内嵌 Boss 入口 |
| `/adventure-story` | `frontend/src/views/AdventureStory.vue` | 双轨作战指挥中枢（支持黑金免修直通展示） |
| `/avg-test` | `frontend/src/views/AvgTestView.vue` | 模块 B Boss 实战舞台（支持 `?scenarioId=...&chapter=A&runMode=ng_plus&from=...`） |
| `/story` 等旧路径 | 重定向至 `/adventure-story` | 兼容旧书签与旧链接跳转（详见 `frontend/src/router/router.ts`） |

模块 B 解耦视觉组件（`frontend/src/components/avg/`）：
- `SceneBackdrop.vue`：暖纸日间 / 午夜冷蓝插画级场景背景
- `NpcAvatarStage.vue`：按 `npcId` 分发人物立绘与情绪状态胶囊（含默认占位回退）
- `characters/ArthurPortrait.vue`：扁平几何绘本风格 Arthur 人物立绘（支持 `neutral` / `skeptical` / `annoyed` / `pleased` 表情差分与 `VIP SUITE` 房卡动画）

---

## 主要接口/API

### 1. 章节状态与开关 (`/api/auth`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/switch-chapter` | 切换用户当前主线场景（`currentChapter`） |
| POST | `/api/auth/changeinfo` | 提交单关完成状态（更新 `chapters.<id>.wordP/spellP/...`） |
| GET | `/api/auth/info` | 获取用户全部 `chapters` 状态、AVG 星级与 `privilegeExempted` 特权状态 |

### 2. 模块 A 基础训练复用接口

- **词汇/拼写/听力**：`/api/word/getWordList`、`/api/word/getReviewWords`、`/api/word/submitReview`、`/api/word/submitBatchReview`、`/api/word/updateWordProgress`、`/api/word/getWordAudio`
- **闯关记录与自评快照**：`POST /api/adventure/attempts`、`GET /api/adventure/attempts`、`GET /api/adventure/assessments/:chapter`（`AdventureAttempt` 替代纯 `localStorage`）
- **AI 出题（第 4 关）**：`/api/question/generate`、`/api/question/submit`
- **AI 任务对话（第 5 关）**：`/api/aiApi/startTaskChat`、`/api/aiApi/taskChat`、`/api/aiApi/endSession`
- **时长与日报**：`/api/report/record`

### 3. 模块 B AVG 实战接口 (`/api/avg-test`)

详见 [AVG 双引擎架构白皮书](./avg-dual-module-architecture.md)，核心接口包括 `GET /init`、`POST /chat`、`POST /transcribe`、`POST /tts`、`POST /resolve-check`、`POST /sync-words`、`POST /reveal-subtitle`、`POST /peek-clue`、`GET /history`、`GET /history/:id`、`ALL /reset`（已接入 `AvgRoleplaySession` 持久化）。

### 4. 历史遗留剧情接口（仅后端兼容保留）

`server/router/story_new.js`（`/api/story/*`）与 `server/router/storyProgress.js`、`server/models/StoryProgress.js` / `server/modules/StoryProgress.js` / `server/modules/StoryBranch.js` 仍挂载于后端以兼容老客户端与 `GET /api/user/progress`；前端入口已全部切换至 `/adventure-story` 与 `/avg-test`。

---

## 数据结构/数据库设计

### User.chapters (`server/modules/User.js`)

每个场景（目前 `server/config/chapters.js` 定义了 `A` 酒店场景、`B` 餐厅场景）独立维护：

```js
chapters: {
  A: {
    level: Number,              // 1~6
    score: Number,
    completedWords: Number,
    // 模块 A 五关状态
    wordP: Boolean,
    spellP: Boolean,
    listenP: Boolean,
    customsP: Boolean,
    coverP: Boolean,
    // 模块 B 实战结算联动字段
    avgStars: Number,           // 0~3
    avgScore: Number,           // 0~100
    avgPrestigeTier: String,    // '' | 'assisted' | 'standard' | 'authentic' | 'black_gold'
    avgCompletedAt: Date,
    privilegeExempted: Boolean  // 黑金盲听全通免修特权
  }
}
```

---

## 核心逻辑说明

1. **前置训练解锁与免修特权互通**：
   - 常规路径需依次完成 `wordP -> spellP -> listenP -> customsP -> coverP`，5 关全部完成后解锁该章对应的模块 B Boss 实战（Chapter A 对应 `scenario_hotel_01`）。
   - 用户亦可随时从 `/adventure`、`/adventure-story` 或 `/chapters` 直接发起**二周目午夜盲听挑战（`runMode=ng_plus`）**：若在 0 显露台词（且线索 ≤ 1 次）、脱稿/语音响应突发变故的条件下拿下 3 星黑金认证，后端会在 `persistAvgSettlementToChapter()` 中把 `privilegeExempted` 设为 `true`，并同步点亮该章全部 5 个基础关完成标记。
2. **战利品回流**：
   - 模块 B 结算生成的 `oneKeyTakeaway` 金句与实战命中词块，可点击一键调用 `/api/avg-test/sync-words` 沉淀至 `UserWord`（`source: 'avg_boss'`、`dueNow: true`），反哺模块 A 次日复习。
3. **跨页面返回一致性**：
   - 进入 `/avg-test` 时通过 `?from=adventure-hub|chapters|adventure` 传入来源标识，交涉结束或点击返回时可准确回到 `/adventure-story`、`/chapters` 或 `/adventure`。

---

## 与其他模块的关系

- **AVG 双引擎架构**：模块 B 的完整数值公式、盲听变故池、TTS 与 AI 评估细节见 [avg-dual-module-architecture.md](./avg-dual-module-architecture.md)。
- **单词学习模块**：Chapter A 对齐 `config/sceneVocabularies.js` 中的 `HOTEL_SCENE_WORDS`，实现“白天练词、夜间博弈、战后回流”。
- **用户与报告模块**：读写 `User.chapters` 进度，并在每关结束后向 `/api/report/record` 写入真实学习时长。
