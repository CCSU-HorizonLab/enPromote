# 单词学习模块 README

## 模块功能说明

单词学习模块负责词库维护、章节词表分发、艾宾浩斯记忆状态推进、发音音频与例句生成、生词收藏，以及承接模块 B 实战金句的词汇回流。

主要能力：

- 按章节（如 `A` 酒店场景、`B` 餐厅场景）获取结构化词表与学习进度
- 统一补全场景词库元信息（释义、音标、例句、`combatRole` 语义角色）
- 提交单词识别与复习结果（基于遗忘算法计算下次复习时间与优先级）
- 获取待复习单词队列、推荐复习词与闪卡统计数据
- 查询单词发音音频及在线词典兜底补齐（`dictionaryapi.dev`）
- 调用大模型生成并落库单词例句
- 生词本收藏与取消收藏
- 接收模块 B（AVG Boss 战）结案核心词回流写入 `UserWord`（`source: 'avg_boss'`）

---

## 前端页面与组件

- `/wordReview` (`frontend/src/views/wordReview.vue`)：单词专项复习与生词回流列表（标记来源为 `avg_boss` 等）
- `/flashCardReview` (`frontend/src/views/flashCardReview.vue`)：闪卡翻转自测
- `/favoriteWords` (`frontend/src/views/favoriteWords.vue`)：收藏生词本
- 关卡组件：`VocabularyPracticeNew.vue`、`WordReview.vue`、`FlashCardReview.vue`、`FavoriteWords.vue`

---

## 主要接口/API

核心挂载路径（位于 `server/app.js`）：

```text
/api/word                (getword.js + word_updated_new.js)
/api/vocabulary          (vocabulary.js)
/api/vocabulary-learning (vocabularyLearning.js)
/api/favoriteWords       (favoriteWords.js)
/api/flashcard           (flashcardStats.js)
/api/commendWords        (commendWords.js)
```

### 1. `/api/word`（主力业务接口）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/word/getwordinfo` | 第三方词典兜底查询与入库（`server/router/third_part/getword.js`） |
| GET | `/api/word/getWordProgress` | 获取用户当前词汇学习位置（`cet4.position`） |
| GET | `/api/word/getWordList` | 获取指定章节和索引的词表（优先对齐 `sceneVocabularies` 场景词库） |
| POST | `/api/word/updateWordProgress` | 推进词汇进度，支持 `skipStudyRecord` 避免重复写日报 |
| POST | `/api/word/submitReview` | 提交单条单词识别/复习结果（支持 `source: 'vocabulary' \| 'story' \| 'avg_boss'`） |
| POST | `/api/word/submitBatchReview` | 批量提交整关单词复习结果（`items` 数组上限 200 条，闯关学习结束时一次性落库） |
| GET | `/api/word/getReviewWords` | 获取当前待复习/已到期的单词列表 |
| GET | `/api/word/getWordAudio` | 获取单词发音音频 |
| POST | `/api/word/generateExample` | 生成并持久化单词例句（调用 `aliyunExampleGenerator_new.js`） |

### 2. `/api/vocabulary` & `/api/vocabulary-learning`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/vocabulary/words` | 获取词汇列表 |
| GET | `/api/vocabulary/word/:word` | 查询单词详情 |
| POST | `/api/vocabulary/words/batch` | 批量获取单词 |
| GET | `/api/vocabulary/search` | 搜索单词 |
| GET | `/api/vocabulary/progress` | 获取词汇进度 |
| POST | `/api/vocabulary/word/status` | 更新单词状态 |
| GET | `/api/vocabulary/review` | 获取复习词 |
| POST | `/api/vocabulary/cache/clear` | 清理词库缓存 |
| GET/POST | `/api/vocabulary-learning/*` | 章节式词库学习、进度推进（`next-chapter`）、统计（`statistics`） |

### 3. `/api/favoriteWords`、`/api/flashcard` & `/api/commendWords`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/favoriteWords/list` | 获取收藏单词列表 |
| POST | `/api/favoriteWords/add` | 添加收藏 |
| POST | `/api/favoriteWords/remove` | 取消收藏 |
| GET | `/api/favoriteWords/check` | 查询单词收藏状态 |
| GET | `/api/flashcard/getUserStats` | 获取闪卡学习/掌握统计 |
| GET | `/api/commendWords/getReviewWord` | 获取智能推荐的优先复习词 |
| POST | `/api/commendWords/updateWordPriority` | 调整单词复习权重与优先级 |

---

## 数据结构/数据库设计

### 1. Word 模型 (`server/modules/Word.js`)

```js
{
  word: String,                // required
  phonetics: [{
    text: String,
    audio: String
  }],
  chineseMeaning: String,
  meanings: [{
    partOfSpeech: String,
    definitions: [{
      definition: String,
      example: String
    }]
  }],
  level: String,
  source: String,              // 如 'scene_bank'
  chapter: String,             // 默认 'A'
  scenario: String,            // 默认 'hotel'
  createTime: Date
}
```

### 2. UserWord 模型 (`server/modules/UserWord.js`)

```js
{
  userId: String,
  wordId: String,
  sence: String,               // 所属场景章节，如 'A'
  status: String,              // 如 'new' | 'learning' | 'unknown' | 'vague' | 'know' | 'mastered'
  reviewCounts: Number,
  firstSeenAt: Date,
  lastSeenAt: Date,
  nextReviewTime: Date,
  priority: Number,
  isFavorite: Boolean,
  source: 'vocabulary' | 'story' | 'avg_boss'
}
// 唯一索引: { userId: 1, wordId: 1 }, unique: true
```

---

## 核心逻辑说明

1. **场景核心词库对齐 (`config/sceneVocabularies.js` & `utils/sceneWordSync.js`)**：
   - Chapter A（酒店场景）内置 20 个纯小写词元的 `HOTEL_SCENE_WORDS` 词表（兼容模块 A 第 2/3 关逐字母 `[a-z]` 拼写与听力校验），每个词带 `combatRole`（`stance` / `evidence` / `domain_chunk` / `twist_defense`）。
   - `ensureSceneWordDoc()` 会在查询或回流时自动创建或升级补全 `Word` 文档缺失的音标、中文释义、例句与章节归属；`buildFrontendWordPayload()` 将底层文档统一适配为前端闯关 1~3 关所需结构。
2. **遗忘调度与即时回流**：
   - 用户词汇位置以 `cet4.position`（如 `A:0`）标识；
   - `submitReview` 借助 `utils/spacedRepetition.js` 计算 `nextReviewTime` 与 `priority`；
   - 当模块 B 结算同步金句词汇调用 `syncUserWordsForScene()` 时，会以 `source: 'avg_boss'`、高权重 `priority >= 6` 且 `dueNow: true` 写入 `UserWord`，让用户次日或立即能在 `/wordReview` 中强化薄弱实战词。
3. **日报防重复计数**：
   - 新版闯关词汇关完成后由前端通过 `/api/report/record` 上报真实学习时长，并向 `/api/word/updateWordProgress` 传入 `skipStudyRecord: true` 防止重复估算学习记录。

---

## 与其他模块的关系

- **闯关与角色剧情模块**：第 1~3 关（词汇、拼写、听力）直接消费场景词库；模块 B 结案金句词汇回流至 `UserWord`。
- **复习与学习报告模块**：读取 `UserWord` 与 `StudyRecord` 生成复习排程、掌握率统计与每日学习质量报告。
- **AI 对话模块**：`/api/aiApi/practice_words` 与 AI 对话任务优先抽取用户高优先级练习词。
