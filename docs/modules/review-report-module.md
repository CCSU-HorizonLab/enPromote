# 复习与学习报告模块 README

## 模块功能说明

复习与学习报告模块负责建立“训练输入 ➔ 真实应用 ➔ 错题回流 ➔ 数据复盘”的长期记忆闭环，提供间隔重复排程、多维学习质量诊断、趋势分析与 AI 靶向复盘入口。

主要能力：

- 按艾宾浩斯调度计算今日及未来 7 天的待复习计划与状态分布统计
- 记录各训练模块（词汇、听力、拼写、AI 练习）的真实时长、词数与正确率
- 生成每日学习报告、历史周期对比、学习趋势与效率趋势
- 生成 4 维学习质量诊断与个性化提升建议
- 汇总学习成就徽章与连续打卡联动反馈
- 承接模块 B 结案回流词（`source: 'avg_boss'`）进入复习队列，并与复习/AI 复盘中枢（`/review-ai-chat`）联动

---

## 前端页面

- `/review-ai-chat`：`frontend/src/views/ReviewAIChat.vue`（复盘与 AI 专项练兵入口中枢）
- `/daily-report`：`frontend/src/views/dailyReport.vue`（每日报告、趋势图表、质量诊断与成就展示）
- `/reviewPlan`：`frontend/src/views/reviewPlan.vue`（间隔复习日程与统计）
- `/wordReview`：`frontend/src/views/wordReview.vue`（待复习词与错题回流练习）
- `/flashCardReview`：`frontend/src/views/flashCardReview.vue`（闪卡复习，含薄弱项模式 `?mode=weakpoints`）

核心可视化组件：`DailyStudyReport.vue`、`InteractiveTrendChart.vue`、`StudyQualityAssessment_updated.vue`、`ReviewPlan.vue`、`StudyProgressModal.vue`。

---

## 主要接口/API

### 1. 复习计划 (`/api/reviewPlan`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/reviewPlan/getReviewSchedule` | 获取指定天数（默认 7 天）与章节的复习日程及今日待复习数量 |
| GET | `/api/reviewPlan/getReviewStats` | 统计 `unknown` / `vague` / `know` / `mastered` 数量与复习效率 |

### 2. 学习报告 (`/api/report` -> `server/router/report_new.js`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/report/config` | 获取学习报告后端 `USE_MOCK_REPORT` 默认开关配置 |
| POST | `/api/report/record` | 写入单次学习活动（模块类型、时长、词数、正确率） |
| GET | `/api/report/daily` | 获取指定日期的每日学习报告（支持 `?mock=true\|false` 或 `USE_MOCK_REPORT=true`） |
| GET | `/api/report/trend` | 获取多日学习数量与时长趋势 |
| GET | `/api/report/efficiency-trend` | 获取学习效率（每分钟词数、掌握率等）变化趋势 |
| GET | `/api/report/historical-comparison` | 获取周期对比（今日 vs 历史基线） |
| GET | `/api/report/achievements` | 获取用户已达成/待解锁成就列表 |
| GET | `/api/report/suggestions` | 生成针对性复习与训练建议 |
| GET | `/api/report/quality` | 获取学习质量综合诊断评分 |

### 3. 兼容学习记录与推荐接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/study-record/vocabulary` | 兼容记录词汇学习 |
| POST | `/api/study-record/listening` | 兼容记录听力练习 |
| POST | `/api/study-record/spelling` | 兼容记录拼写练习 |
| POST | `/api/study-record/ai-practice` | 兼容记录 AI 练习 |
| GET | `/api/flashcard/getUserStats` | 闪卡复习统计 |
| GET | `/api/commendWords/getReviewWord` | 获取重点优先复习词 |
| POST | `/api/commendWords/updateWordPriority` | 更新单词复习优先级 |

---

## 数据结构/数据库设计

### StudyRecord (`server/modules/StudyRecord.js`)

```js
{
  userId: String,              // indexed
  date: Date,                  // indexed
  totalStudyTime: Number,      // 总学习时长（分钟）
  moduleStudyTime: {
    vocabulary: Number,
    listening: Number,
    spelling: Number,
    aiPractice: Number,
    oral: Number,
    avgRoleplay: Number
  },
  wordsLearned: {
    newWords: Number,
    reviewWords: Number
  },
  practiceStats: {
    spellingAccuracy: Number,
    listeningCompletion: Number,
    aiPracticeCount: Number,
    oralAvgScore: Number,
    oralPracticeCount: Number,
    avgSessionCount: Number
  },
  efficiency: {
    wordsPerMinute: Number,
    masteryRate: Number,
    masterySpeed: Number
  },
  sessions: [{
    startTime: Date,
    endTime: Date,
    module: String,            // 'vocabulary' | 'listening' | 'spelling' | 'aiPractice' | 'oral' | 'avgRoleplay'
    wordsCount: Number,
    accuracy: Number,
    score: Number
  }]
    accuracy: Number
  }]
}
// 复合索引: { userId: 1, date: -1 }
```

### UserWord (`server/modules/UserWord.js`)

复习调度与掌握度评估直接依赖 `UserWord` 中的 `status`、`reviewCounts`、`nextReviewTime`、`priority` 及 `source`（包含来自模块 B 同步入库的 `'avg_boss'` 记录）。

---

## 核心逻辑说明

1. **真实时长采集与防重复入账**：
   - 前端完成模块 A 各关卡时统计实际耗时并通过 `/api/report/record` 落库到 `StudyRecord`，同时在词表进度更新时传递 `skipStudyRecord: true`，避免同一练习被估算统计与真实统计重复写入。
2. **遗忘曲线与回流词优先级加权**：
   - `reviewPlan.js` 调用 `utils/spacedRepetition.js` 按 `priority` 降序与 `nextReviewTime` 计算每日待复习清单；
   - 模块 B 结算界面一键同步的核心金句词会设置 `dueNow: true` 且 `priority >= 6`，使刚暴露出的口语表达短板立刻进入最近一次复习队列。
3. **多源质量评估与 Mock 演示开关**：
   - `report_new.js` 与 `StudyRecordService.js` 会结合 `UserWord` 掌握比例、`StudyRecord.sessions` 的拼写准确率与听力完成率，以及 `User.checkIn` 连续天数综合计算学习质量与改善建议（对应历史参考草稿 `report_quality.js` 的逻辑已合并入 `report_new.js`）。
   - `server/services/mockReportService.js` 提供纯内存、按日期确定性生成的 Mock 演示数据，不写入数据库。可通过 `USE_MOCK_REPORT=true` 环境变量开启默认 Mock，或在 `/daily-report` 页面顶部一键切换（通过 `?mock=true|false` 覆盖）。

---

## 与其他模块的关系

- **单词学习模块**：提供 `UserWord` 词汇状态、复习次数与模块 B 回流词。
- **闯关与角色剧情模块**：各关卡上报真实学习时长，模块 B 结案可一键向本模块推送核心词汇。
- **好友与社交模块**：排行榜与好友对比直接消费 `StudyRecord` 与 `User` 的累计学习统计。
