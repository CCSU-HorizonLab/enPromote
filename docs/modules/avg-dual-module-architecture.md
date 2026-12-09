# enPromote 双引擎架构白皮书：5+1 沉浸式情境闯关与语用博弈沙盘

> **版本**：v4.2-Production Architecture Specification  
> **核心哲学**：**“前置轻量场景词武装（输入），终局 3 回合高光博弈（输出），一周目策略筑基 + 二周目午夜盲听定级，错题金句回流复习池”**。  
> **核心交付物**：**“通用社交润滑招式（How · 如 `I was wondering if...`）+ 场景业务事实零件（What · 如 `confirmation number` / `complimentary upgrade`）”**，消除“背完单词仍张不开嘴”与“靠死记硬背模版套答”的弊病。

---

## 一、 顶层架构：【5+1 沉浸式情境单元】双轨闭环

系统将传统“做题学习”与“角色扮演”合流为统一双轨中枢（`/adventure-story` -> `AdventureStory.vue`）：

```mermaid
flowchart LR
    subgraph ModuleA ["模块 A：军火搜集期 (adventure.vue · 5 关)"]
        A1["01 词汇学习 (wordP)"] --> A2["02 拼写练习 (spellP)"]
        A2 --> A3["03 听力辨音 (listenP)"]
        A3 --> A4["04 AI 题目 (customsP)"]
        A4 --> A5["05 实战对话 (coverP)"]
    end

    subgraph ModuleB ["模块 B：高光博弈舞台 (AvgTestView.vue · 3 回合)"]
        B1["一周目 · 大堂面谈<br/>策略卡牌 / 自由开口"]
        B2["二周目 · 午夜盲听 (NG+)<br/>遮罩台词 + 随机突发变故"]
        B3["正交双维结算账单<br/>1~3★ 结局 + 材质印记 + 一句金句"]
        B1 -.-> B3
        B2 -.-> B3
    end

    A5 == "常规解锁：进入 Boss 实战 (/avg-test)" ==> B1
    B2 == "【黑金 3★ 直通】privilegeExempted 点亮全 5 关" ==> A5
    B3 -. "【金句回流】POST /api/avg-test/sync-words (avg_boss)" .-> A1
```

### 1.1 模块分工与双向特权

| 维度 | 模块 A：基础闯关与词库（`adventure.vue`） | 模块 B：AVG 语用博弈沙盘（`AvgTestView.vue`） |
| --- | --- | --- |
| **功能定位** | 场景词汇认知输入（The Armory） | 高光语用博弈输出（The Boss Fight） |
| **词汇来源** | `config/sceneVocabularies.js`（Chapter A 为 20 个纯小写 `HOTEL_SCENE_WORDS`） | `data/scenarioGraph.json`（含 `inventoryWeapons`、`tacticalRounds`、`ngPlusTwists`） |
| **进入条件** | 随时可从 `/chapters` 或 `/adventure-story` 进入 | 5 关全通后常规解锁，或直接点击“二周目盲听挑战”跨关定级 |
| **双向联动** | 结案金句关键词通过 `syncUserWordsForScene()` 回流进 `UserWord`（`source='avg_boss'`） | 二周目拿下黑金 3★ 即持久化 `privilegeExempted=true`，自动点亮模块 A 全部 5 关 |

---

## 二、 模块 B 核心机制：3 回合博弈与正交双维评价

### 2.1 双模态交互（策略选项卡 vs 自由开口）

1. **策略话术选项模式 (`inputMode = 'cards'`)**
   - 每轮依据 `tacticalRounds` 呈现 3 张风格迥异的横向战术选项（`green` 高情商委婉、`blue` 确凿事实/常规核实、`purple` 强硬施压或高风险/高收益推进）。
   - 前端对点击选项标记 `inputMode: 'cards'` 并传给后端记录 `usedCardsMode=true`（稳健保底，但不可晋升 `authentic` / `black_gold`）。
2. **自由开口 / 键盘模式 (`inputMode = 'speak'`)**
   - 折叠策略卡，仅保留“句式灵感”快捷填入及小抄警示弹窗（Peek Modal）。
   - 支持 **Gemini 原生音频直听转写**：前端使用 `MediaRecorder` 录制 `audio/webm` 并以 Base64 提交，后端调用 `transcribeUserAudio()`（`gemini-2.5-flash` 多模态直听）转为英文再送入评估，实现真实开口演练。

### 2.2 确定性天平与防抢跑锁 (`rapportScaleEngine.js`)

每场博弈严格限制 **3 回合**（第 3 轮对话完成即自动触发 `buildAndFinalizeSettlement()` 结案落锁），计算公式透明可追溯：

$$
\text{Final Score} = \text{Fact Clarity (0\sim40)} + \text{Pragmatic Stance (0\sim15)} + \text{Domain Chunks (0\sim15)} + \text{Tone (0\sim30)} - \text{Deductions}
$$

- **事实清晰度（0~40）**：通过 `inspectMessageObjectiveFeatures()` 客观检测是否报出预订姓名（`hasNameStated`，+20）与凭证号/护照（`hasProofProvided`，+20，兼容语音转写常见变体如 `l-88219` / `booking`）。
- **双轨词块命中（0~30）**：区分通用社交招式（`pragmatic_stance`，上限 15）与场景业务零件（`domain_chunk`，上限 15）。
- **LLM 礼貌得体度（0~30）**：由 `chatWithNpc()`（`gemini-2.5-flash` + Zod 结构化输出）结合角色人设逐轮打分并生成即时情绪标签（`neutral` / `skeptical` / `annoyed` / `pleased`）。
- **规则扣减与封顶**：
  - **防一回杀节奏锁（Anti-OTK）**：在 Phase 1（`round <= 1` 且尚未核实姓名）即索要 `upgrade` / `suite`，扣除 **15 分**。
  - **全句小抄封顶（`usedFullScaffold`）**：抄用完整示范句后总分压制至 **75 分**（锁定 2 星及格）。
- **一维星级基底（1~3★）**：
  - `85 ~ 100 分`（且未触发小抄封顶）➔ **3★ `critical_success`（顶层行政套房）**
  - `65 ~ 84 分` ➔ **2★ `success`（高楼层标准大床房）**
  - `< 65 分` ➔ **1★ `fail_forward`（走廊尽头应急小单间，不卡死主线）**

### 2.3 二周目：午夜内线盲听挑战（`runMode = 'ng_plus'`）

为防止玩家靠“背诵一周目标准脚本”套答，新增午夜电话盲听模式：

1. **台词盲听遮罩与 Gemini TTS 语音**：
   - Arthur 来电文本默认遮罩为声波播放条，前端自动或点击播放 `generateSpeech()`（模型 `gemini-3.8-flash-lite-tts`，Arthur 音色 `Charon`，带 100 条内存缓存）合成的英伦管家原声。
2. **随机突发变故池 (`ngPlusTwists`)**：
   - 开局随机抽取 1 个电话危机：`twist_wrong_date`（日期错位为明天 + £30 手续费/吸烟房）、`twist_courtyard_deposit`（企业担保卡失效 + 低层噪声庭院房）、`twist_midnight_cutoff`（过午夜 12 点 No-Show + £40 滞留费）。
   - `chatWithNpc()` 严格判定 `twistAddressed`；若玩家无视来电变故直接背诵一周目话术，结算扣除 **`roteMemorizationPenalty = 20` 分** 并由 NPC 当场追问。
3. **微梯缓冲（要点线索 vs 完整显露）**：
   - 点击 **💡 要点线索（`/peek-clue`）**：查看提取的关键词芯片。查看 **1 次**扣 **5 分**仍保留黑金资格；**≥2 次**扣 **10 分**并降级为辅助印记。
   - 点击 **👁️ 查看完整台词（`/reveal-subtitle`）**：立即剥夺黑金纯度认证。

### 2.4 正交第二维度：含金量材质印记（`prestigeTier`）

在不改变 1~3★ 结局的前提下，叠加通关含金量材质认证：

| `prestigeTier` | 认证名称 | 判定条件 | 联动收益 |
| --- | --- | --- | --- |
| `black_gold` | 🎧 黑金·盲听实战大师 | `ng_plus` + 3★ + 非卡牌模式 + `twistAddressed` + 0 显露台词 + 线索 ≤ 1 次 | 解锁模块 A 免修特权卡（`privilegeExempted=true`），点亮对应章节全 5 关 |
| `authentic` | 🥈 脱稿交涉印记 | 3★ + 非卡牌模式 + 无小抄（未达黑金全条件时） | 认证纯语音/脱稿实战通关 |
| `standard` | 🥉 战术卡牌 / 基础印记 | 未达 3★，或使用策略卡牌辅助通关 | 提示切至“自由开口”冲击脱稿或黑金 |
| `assisted` | 📑 / 👁️ / 💡 辅助印记 | 使用全句小抄，或二周目显露台词 > 0 / 查看线索 ≥ 2 次 | 标记存在文本支架辅助 |

---

## 三、 前端视觉重塑与角色/场景解耦架构

为使模块 B 与全站“暖纸墨绿编辑美学”统一并消除早期拟真 SVG 人物带来的恐怖谷效应，前端实施了组件解耦与风格重构：

1. **视觉对齐与布局分离 (`AvgTestView.vue`)**：
   - 一周目采用主站一致的暖米纸（`#f7f4ea`）与墨绿（`#1f8a70`）编辑卡片风格，二周目切换为午夜靛蓝氛围（`.ng-plus-theme` `#1b2432`）配高对比暖白纸感对话卡；
   - 将“上方剧场舞台 `.story-stage-card`（左立绘 + 右纸感对白卡）”与“下方回复工作区 `.response-deck-card`”彻底分离，解决窄屏或底部绝对定位叠压导致的选项拥挤问题；
   - 新增可收起/重新打开的结算回执浮层（`showReceiptOverlay`）与从 `?from=adventure-hub` 进入后准确回退至 `/adventure-story` 的导航逻辑。
2. **场景与人物组件解耦 (`frontend/src/components/avg/`)**：
   - **`SceneBackdrop.vue`**：独立渲染精品酒店大堂拱窗新月与护墙板插画背景，随 `runMode` 切换日间暖金与午夜深蓝。
   - **`NpcAvatarStage.vue`**：通过 `PORTRAIT_REGISTRY` 按 `npcId` 分发人物立绘组件，内置 `GenericNpcFallback` 占位兜底及 `.npc-emotion-pill` 情绪胶囊。
   - **`characters/ArthurPortrait.vue`**：纯色扁平几何绘本风 SVG 立绘（圆框金丝眼镜、银灰八字胡、深墨绿西装），以几何笑眼/挑眉/怒号与 `VIP SUITE` 房卡动画表达 4 种情绪，彻底摆脱写实拟真恐怖谷。

---

## 四、 后端接口一览 (`/api/avg-test`)

> 挂载于 `server/app.js` 的 `requireAuth` 之前，支持游客沙盒试玩；已登录用户自动按 `${sessionId}_user_${userid}` 隔离并持久化到 MongoDB `AvgRoleplaySession`（支持断点恢复与历史对局回放），并在结案与词库同步时写入 `User.chapters` 与 `StudyRecord`（`avgRoleplay`）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/avg-test/init` | 初始化或从 `AvgRoleplaySession` 恢复会话；支持 `runMode=standard\|ng_plus`，返回 NPC 资料、场景情报、`tacticalRounds`、`activeTwist` 与实时分数 |
| POST | `/api/avg-test/chat` | 提交玩家文本或语音 Base64（`audioBase64`）；执行防抢跑与词块扫描、调用 Gemini 评估并持久化每轮对话，第 3 回合自动结案 |
| POST | `/api/avg-test/transcribe` | 独立调用 Gemini 原生多模态音频转写接口 |
| POST | `/api/avg-test/tts` | 调用 `gemini-3.8-flash-lite-tts` 为指定英文文本按播音音色合成 WAV Data URL |
| POST | `/api/avg-test/resolve-check` | 手动触发终局天平结算、生成 `oneKeyTakeaway`，持久化至 `AvgRoleplaySession`、`User.chapters` 与 `StudyRecord` |
| POST | `/api/avg-test/sync-words` | 登录态下提取金句与命中词块中的场景关键词，写入模块 A `UserWord`（`source: 'avg_boss'`, `dueNow: true`）并回写 `syncedWords` |
| POST | `/api/avg-test/reveal-subtitle` | 二周目记录用户“查看完整台词”次数（触发后剥夺黑金纯度）并落库 |
| POST | `/api/avg-test/peek-clue` | 二周目记录“要点线索”查看次数并实时重算缓冲扣分（-5 / -10）与黑金资格 |
| GET | `/api/avg-test/history` | 获取当前登录用户的 AVG 角色扮演历史对局列表与战绩统计（需登录） |
| GET | `/api/avg-test/history/:id` | 获取单局角色扮演完整对白与结案小票回放详情（需登录） |
| ALL | `/api/avg-test/reset` | 将未完结活动局标记为 `abandoned`（保留已完成对局历史），开启新会话 |

---

## 五、 项目代码资产映射

| 业务模块 | 对应项目路径 | 核心职责 |
| --- | --- | --- |
| **双轨主线指挥中枢** | `frontend/src/views/AdventureStory.vue`<br/>`frontend/src/views/adventure.vue`<br/>`frontend/src/views/ChapterSelection.vue` | 展示模块 A 5 关链条、模块 B 战绩、黑金免修标牌与盲听直达入口 |
| **模块 B 舞台与解耦立绘** | `frontend/src/views/AvgTestView.vue`<br/>`frontend/src/components/avg/NpcAvatarStage.vue`<br/>`frontend/src/components/avg/SceneBackdrop.vue`<br/>`frontend/src/components/avg/characters/ArthurPortrait.vue` | 剧场对白、策略选项、Gemini 录音、结算小票及扁平插画 NPC/背景 |
| **AVG 路由与持久化桥梁** | `server/test-new-model/router.js`<br/>`server/config/chapters.js` | 内存会话状态机、`persistAvgSettlementToChapter()` 与 `/sync-words` |
| **确定性天平纯算引擎** | `server/test-new-model/services/rapportScaleEngine.js` | 事实核查、双轨语块、Anti-OTK、NG+ 惩罚与正交材质印记计算 |
| **AI 角色扮演、转写与 TTS** | `server/test-new-model/services/aiService.js`<br/>`server/test-new-model/services/ttsService.js` | `gemini-2.5-flash` 扮演/评估/音频转写与 `gemini-3.8-flash-lite-tts` 语音合成 |
| **剧本、群像与场景词库** | `server/test-new-model/data/scenarioGraph.json`<br/>`server/test-new-model/data/npcProfiles.json`<br/>`server/config/sceneVocabularies.js`<br/>`server/utils/sceneWordSync.js` | 酒店剧本与 `ngPlusTwists`、Arthur/Chloe 人设音色及 `UserWord` 双向同步 |
