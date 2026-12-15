<template>
  <main class="learn-page adventure-hub-page">
    <!-- 1. 精简顶部场景控制台 -->
    <section class="hub-header-card learn-card">
      <div class="hub-top-bar">
        <div class="scene-switcher" role="tablist" aria-label="切换场景">
          <button
            v-for="chapter in CHAPTERS_META"
            :key="chapter.id"
            type="button"
            class="scene-pill"
            :class="{ active: chapter.id === currentChapterId }"
            @click="selectAndSwitchChapter(chapter.id)"
          >
            <span>{{ chapter.bossAvatar }}</span>
            <span>{{ chapter.shortName }}</span>
          </button>
          <button type="button" class="hall-link-btn" @click="goToChapterSelection">
            全部场景 →
          </button>
        </div>

        <div class="hub-status-pills">
          <span class="status-chip">基础 {{ activeChapterProgress }}/5 关</span>
          <span v-if="activeChapterData.privilegeExempted" class="status-chip is-black-gold">
            🏅 黑金免修
          </span>
          <span v-else-if="activeChapterStars > 0" class="status-chip is-gold">
            ⭐ {{ activeChapterStars }}/3 星 · {{ activeChapterScore }}分
          </span>
        </div>
      </div>

      <div class="hub-hero-row">
        <div class="hub-hero-copy">
          <h1>{{ activeChapterMeta.name }}</h1>
          <p>{{ activeChapterMeta.description }}</p>
        </div>

        <button class="learn-button hub-primary-cta" type="button" @click="enterCurrentAdventure">
          <span>{{ nextActionLabel }}</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>

    <!-- 2. 聚焦双标签工作区（主线关卡 | 角色扮演历史） -->
    <nav class="hub-tabs-bar" aria-label="工作区切换">
      <button
        type="button"
        class="hub-tab-btn"
        :class="{ active: activeTab === 'mission' }"
        @click="switchTab('mission')"
      >
        🎯 主线关卡与 Boss 战
      </button>
      <button
        type="button"
        class="hub-tab-btn"
        :class="{ active: activeTab === 'history' }"
        @click="switchTab('history')"
      >
        📜 角色扮演历史
        <span v-if="roleplayStats?.totalRuns" class="tab-count">{{ roleplayStats.totalRuns }}</span>
      </button>
    </nav>

    <!-- Tab 1: 当前主线双轨（左：5 关基础 | 右：Boss 战） -->
    <section v-show="activeTab === 'mission'" class="mission-grid">
      <!-- 左栏：模块 A · 5 阶基础训练 -->
      <div class="mission-panel learn-card">
        <div class="panel-head">
          <div>
            <span class="panel-kicker">模块 A · 场景筑基</span>
            <h2>5 关基础训练</h2>
          </div>
          <span class="panel-progress-text">{{ activeChapterProgress }} / 5</span>
        </div>

        <div class="steps-list">
          <button
            v-for="step in levelSteps"
            :key="step.key"
            type="button"
            class="step-row"
            :class="getStepNodeClass(step.key)"
            @click="enterLevelDirectly(step.key)"
          >
            <span class="step-badge">
              {{ isStepDone(step.key) ? '✓' : step.index }}
            </span>

            <span class="step-copy">
              <strong>{{ step.name }}</strong>
              <small>{{ step.desc }}</small>
            </span>

            <span class="step-state">
              {{ isStepDone(step.key) ? '已完成' : (nextPlayableStep.key === step.key ? '去完成 →' : '待解锁') }}
            </span>
          </button>
        </div>
      </div>

      <!-- 右栏：模块 B · 角色博弈 Boss 战 -->
      <div class="mission-panel boss-panel learn-card">
        <div class="panel-head">
          <div>
            <span class="panel-kicker is-boss">模块 B · 实战角色扮演</span>
            <h2>与 {{ activeChapterMeta.bossName }} 交涉</h2>
          </div>
          <span class="boss-avatar-chip">{{ activeChapterMeta.bossAvatar }}</span>
        </div>

        <p class="boss-role-desc">{{ activeChapterMeta.bossRole }}</p>

        <div
          class="boss-status-card"
          :class="{
            'is-exempt': activeChapterData.privilegeExempted,
            'is-done': activeChapterStars > 0
          }"
        >
          <template v-if="activeChapterData.privilegeExempted">
            <strong>🏅 黑金盲听免修已激活</strong>
            <p>已凭 0 显露盲听通关，模块 A 全 5 关自动点亮。</p>
          </template>
          <template v-else-if="activeChapterStars > 0">
            <strong>⭐ 当前最佳战绩：{{ activeChapterStars }}/3 星（{{ activeChapterScore }} 分）</strong>
            <p>可随时再开一局刷新评分，或直接挑战二周目盲听。</p>
          </template>
          <template v-else-if="isChapterComplete(currentChapterId)">
            <strong>🔥 基础关卡已全通，Boss 战已就绪</strong>
            <p>在 3 回合英文交涉中运用本场景词汇争取最高星级。</p>
          </template>
          <template v-else>
            <strong>🔒 完成前置 5 关解锁一周目面谈</strong>
            <p>也可跳过前置，直接挑战二周目盲听（3 星黑金即全章免修）。</p>
          </template>
        </div>

        <div class="boss-cta-stack">
          <button
            class="learn-button boss-btn"
            type="button"
            :disabled="!isChapterComplete(currentChapterId) && !activeChapterData.privilegeExempted"
            @click="enterBossBattle(currentChapterId)"
          >
            {{ isChapterComplete(currentChapterId) || activeChapterData.privilegeExempted ? '⚔️ 一周目 · 前台面谈实战' : '🔒 完成 5 关后解锁一周目' }}
          </button>

          <button
            class="learn-button secondary boss-btn"
            type="button"
            @click="enterBlindListening(currentChapterId)"
          >
            🎧 二周目 · 午夜盲听挑战
          </button>
        </div>

        <button type="button" class="history-jump-link" @click="switchTab('history')">
          <span>📜 查看角色扮演历史记录与对白回放{{ roleplayStats?.totalRuns ? `（${roleplayStats.totalRuns} 场）` : '' }}</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>

    <!-- Tab 2: 角色扮演历史记录与回放 -->
    <section v-show="activeTab === 'history'" id="roleplay-history" class="history-panel-wrap learn-card">
      <div class="history-panel-head">
        <div>
          <h2>📜 角色扮演历史记录</h2>
          <p>点击任意一场对局卡片，即可回放完整英文对话、评分明细与破局金句。</p>
        </div>
      </div>

      <AvgRoleplayHistoryPanel
        :is-logged-in="true"
        @stats-loaded="roleplayStats = $event"
        @go-to-login="router.push('/login')"
      />
    </section>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getUserInfo, switchChapter } from '@/api/auth'
import { getPublishedChapters } from '@/api/chapters'
import AvgRoleplayHistoryPanel from '@/components/avg/AvgRoleplayHistoryPanel.vue'
import { toast } from '@/utils/toastService'

const route = useRoute()
const router = useRouter()

const userInfo = ref(null)
const currentChapterId = ref('A')
const activeTab = ref(route.query.tab === 'history' || route.hash === '#roleplay-history' ? 'history' : 'mission')
const roleplayStats = ref(null)

const levelSteps = [
  { key: 'wordP', index: 1, name: '词汇认知', desc: '掌握场景核心词与搭配' },
  { key: 'spellP', index: 2, name: '靶向拼写', desc: '强化高频核心词拼写' },
  { key: 'listenP', index: 3, name: '听力阶梯', desc: '语流听辨与场景挖空' },
  { key: 'customsP', index: 4, name: 'AI 语用', desc: '得体委婉句式练习' },
  { key: 'coverP', index: 5, name: '礼宾实战', desc: '与 AI 热身完成对话任务' }
]

const CHAPTERS_META = ref([
  {
    id: 'A',
    name: '希尔顿酒店 · 午夜预订危机',
    shortName: '酒店场景',
    description: '深夜抵达前台核对订单、确认押金条款，并礼貌争取行政套房升级。',
    bossName: 'Arthur',
    bossRole: '希尔顿前台主管 · 严谨看重礼节与凭证',
    bossAvatar: '🛎️',
    scenarioId: 'scenario_hotel_01'
  },
  {
    id: 'B',
    name: '米其林星级晚宴 · 商务接待',
    shortName: '餐厅场景',
    description: '应对重要外宾招待，完成点餐推荐、忌口确认与分单结账沟通。',
    bossName: 'Elena',
    bossRole: '餐厅高级领班 · 挑剔细节与节奏',
    bossAvatar: '🍷',
    scenarioId: 'scenario_restaurant_01'
  }
])

const activeChapterMeta = computed(() => {
  return CHAPTERS_META.value.find(c => c.id === currentChapterId.value) || CHAPTERS_META.value[0]
})

const getChapterData = (chapterId) => {
  return userInfo.value?.chapters?.[chapterId] || {}
}

const activeChapterData = computed(() => getChapterData(currentChapterId.value))
const activeChapterStars = computed(() => Number(activeChapterData.value.avgStars || 0))
const activeChapterScore = computed(() => Number(activeChapterData.value.avgScore || 0))

const isStepDone = (key) => {
  const data = activeChapterData.value
  return Boolean(data[key] || data.privilegeExempted)
}

const isChapterComplete = (chapterId) => {
  const data = getChapterData(chapterId)
  if (data.privilegeExempted) return true
  return levelSteps.every(step => Boolean(data[step.key]))
}

const getChapterCompletedCount = (chapterId) => {
  const data = getChapterData(chapterId)
  if (data.privilegeExempted) return 5
  return levelSteps.reduce((sum, step) => sum + (data[step.key] ? 1 : 0), 0)
}

const activeChapterProgress = computed(() => getChapterCompletedCount(currentChapterId.value))

const nextPlayableStep = computed(() => {
  const data = activeChapterData.value
  if (data.privilegeExempted || isChapterComplete(currentChapterId.value)) {
    return { key: 'boss', name: 'Boss 实战' }
  }
  return levelSteps.find(step => !data[step.key]) || levelSteps[0]
})

const nextActionLabel = computed(() => {
  if (isChapterComplete(currentChapterId.value)) {
    return '⚔️ 进入 Boss 角色实战'
  }
  return `🎯 继续：${nextPlayableStep.value.name}`
})

const getStepNodeClass = (key) => {
  const done = isStepDone(key)
  const isCurrent = nextPlayableStep.value.key === key
  return {
    'is-done': done,
    'is-current': isCurrent
  }
}

const switchTab = (tab) => {
  activeTab.value = tab
}

const enterCurrentAdventure = () => {
  if (isChapterComplete(currentChapterId.value)) {
    enterBossBattle(currentChapterId.value)
  } else {
    router.push({
      path: '/adventure',
      query: { chapter: currentChapterId.value, level: nextPlayableStep.value.key }
    })
  }
}

const enterLevelDirectly = (levelKey) => {
  router.push({
    path: '/adventure',
    query: { chapter: currentChapterId.value, level: levelKey }
  })
}

const enterBossBattle = (chapterId = currentChapterId.value) => {
  const meta = CHAPTERS_META.value.find(c => c.id === chapterId) || CHAPTERS_META.value[0]
  router.push({
    path: '/avg-test',
    query: { scenarioId: meta.scenarioId, chapter: chapterId, runMode: 'standard', from: 'adventure-hub' }
  })
}

const enterBlindListening = (chapterId = currentChapterId.value) => {
  const meta = CHAPTERS_META.value.find(c => c.id === chapterId) || CHAPTERS_META.value[0]
  router.push({
    path: '/avg-test',
    query: { scenarioId: meta.scenarioId, chapter: chapterId, runMode: 'ng_plus', from: 'adventure-hub' }
  })
}

const selectAndSwitchChapter = async (chapterId) => {
  if (chapterId === currentChapterId.value) return
  try {
    const res = await switchChapter(chapterId)
    const data = res.data || res
    if (data.code === 200) {
      currentChapterId.value = chapterId
      toast.success(`已切换至${CHAPTERS_META.value.find(c => c.id === chapterId)?.shortName || '新场景'}`)
      await fetchUserData()
    } else {
      toast.error(data.message || '切换场景失败')
    }
  } catch {
    toast.error('切换场景失败，请检查网络')
  }
}

const goToChapterSelection = () => {
  router.push('/chapters')
}

const fetchPublishedChapters = async () => {
  try {
    const res = await getPublishedChapters()
    const list = Array.isArray(res.data?.data) ? res.data.data : []
    if (list.length > 0) {
      CHAPTERS_META.value = list.map(ch => ({
        id: ch.chapterId,
        name: ch.storyTitle || ch.name,
        shortName: ch.shortName || ch.name,
        description: ch.description || '',
        bossName: ch.bossName || 'Arthur',
        bossRole: ch.bossRole || '',
        bossAvatar: ch.bossAvatar || '👔',
        scenarioId: ch.avgScenarioId || `scenario_${String(ch.chapterId || 'a').toLowerCase()}_01`
      }))
    }
  } catch (error) {
    console.warn('加载动态场景失败，已回退默认配置:', error)
  }
}

const fetchUserData = async () => {
  try {
    const infoRes = await getUserInfo()
    if (infoRes.data?.code === 200) {
      userInfo.value = infoRes.data
      currentChapterId.value = infoRes.data.currentChapter || 'A'
    }
  } catch (error) {
    console.error('加载闯关中枢数据失败:', error)
  }
}

onMounted(() => {
  Promise.all([fetchPublishedChapters(), fetchUserData()])
})
</script>

<style scoped>
.adventure-hub-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* 1. 精简顶部场景控制台 */
.hub-header-card {
  padding: 24px 28px;
  background:
    radial-gradient(circle at 8% 12%, rgba(31, 138, 112, 0.1), transparent 42%),
    linear-gradient(135deg, #fffdf8 0%, #fbf7ec 100%);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.hub-top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.scene-switcher {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.scene-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.06);
  color: var(--learn-muted);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
}

.scene-pill:hover {
  background: rgba(31, 138, 112, 0.12);
  color: var(--learn-primary-dark);
}

.scene-pill.active {
  background: var(--learn-primary);
  color: #ffffff;
  box-shadow: 0 6px 14px rgba(31, 138, 112, 0.22);
}

.hall-link-btn {
  padding: 6px 10px;
  background: transparent;
  color: var(--learn-primary-dark);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.hall-link-btn:hover {
  text-decoration: underline;
}

.hub-status-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.status-chip {
  padding: 4px 12px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--learn-line);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--learn-ink);
}

.status-chip.is-gold {
  background: #fef3c7;
  border-color: #fde68a;
  color: #b45309;
}

.status-chip.is-black-gold {
  background: #1e293b;
  border-color: #f59e0b;
  color: #fbbf24;
}

.hub-hero-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}

.hub-hero-copy h1 {
  margin: 0 0 6px;
  font-size: clamp(24px, 3vw, 32px);
  font-weight: 900;
  color: var(--learn-ink);
}

.hub-hero-copy p {
  margin: 0;
  font-size: 14.5px;
  color: var(--learn-muted);
  max-width: 660px;
}

.hub-primary-cta {
  min-height: 46px;
  padding: 0 22px;
  font-size: 14.5px;
  white-space: nowrap;
}

/* 2. 双标签切换条 */
.hub-tabs-bar {
  display: inline-flex;
  align-self: flex-start;
  gap: 6px;
  padding: 5px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.06);
}

.hub-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 18px;
  border-radius: 999px;
  background: transparent;
  color: var(--learn-muted);
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.16s ease;
}

.hub-tab-btn.active {
  background: #ffffff;
  color: var(--learn-primary-dark);
  box-shadow: 0 4px 12px rgba(36, 49, 47, 0.08);
}

.tab-count {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--learn-green-soft);
  color: var(--learn-primary-dark);
  font-size: 11.5px;
  font-weight: 800;
}

/* 3. Tab 1: 简洁双栏主线 */
.mission-grid {
  display: grid;
  grid-template-columns: 1.15fr 0.95fr;
  gap: 18px;
  align-items: start;
}

.mission-panel {
  padding: 24px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.panel-kicker {
  display: block;
  font-size: 11.5px;
  font-weight: 800;
  color: var(--learn-primary);
  margin-bottom: 2px;
}

.panel-kicker.is-boss {
  color: #b45309;
}

.panel-head h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
}

.panel-progress-text {
  font-size: 13px;
  font-weight: 800;
  color: var(--learn-muted);
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.step-row {
  width: 100%;
  display: grid;
  grid-template-columns: 32px 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  background: #fbfbf8;
  border: 1px solid var(--learn-line);
  text-align: left;
  cursor: pointer;
  transition: all 0.16s ease;
}

.step-row:hover {
  border-color: var(--learn-primary);
  transform: translateX(3px);
}

.step-row.is-done {
  background: #f5fbf8;
  border-color: rgba(31, 138, 112, 0.25);
}

.step-row.is-current {
  background: #ffffff;
  border: 1.5px solid var(--learn-primary);
  box-shadow: 0 6px 16px rgba(31, 138, 112, 0.1);
}

.step-badge {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(36, 49, 47, 0.08);
  color: var(--learn-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 800;
}

.step-row.is-done .step-badge {
  background: #10b981;
  color: #ffffff;
}

.step-row.is-current .step-badge {
  background: var(--learn-primary);
  color: #ffffff;
}

.step-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.step-copy strong {
  font-size: 14.5px;
  color: var(--learn-ink);
}

.step-copy small {
  font-size: 12.5px;
  color: var(--learn-muted);
}

.step-state {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--learn-muted);
}

.step-row.is-done .step-state {
  color: #059669;
}

.step-row.is-current .step-state {
  color: var(--learn-primary);
}

/* Boss 栏 */
.boss-avatar-chip {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: #fff8e6;
  border: 1px solid rgba(240, 164, 58, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
}

.boss-role-desc {
  margin: -6px 0 0;
  font-size: 13.5px;
  color: var(--learn-muted);
}

.boss-status-card {
  padding: 14px 16px;
  border-radius: 14px;
  background: #fbfbf8;
  border: 1px dashed var(--learn-line);
}

.boss-status-card.is-done {
  background: #fefce8;
  border: 1px solid #fde047;
}

.boss-status-card.is-exempt {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
}

.boss-status-card strong {
  display: block;
  font-size: 14px;
  color: var(--learn-ink);
  margin-bottom: 4px;
}

.boss-status-card p {
  margin: 0;
  font-size: 12.5px;
  color: var(--learn-muted);
  line-height: 1.5;
}

.boss-cta-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.boss-btn {
  width: 100%;
}

.boss-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.history-jump-link {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  padding: 11px 14px;
  border-radius: 12px;
  background: rgba(31, 138, 112, 0.06);
  color: var(--learn-primary-dark);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.16s ease;
}

.history-jump-link:hover {
  background: var(--learn-green-soft);
}

/* 4. Tab 2: 历史记录面板 */
.history-panel-wrap {
  padding: 24px 28px;
  background: #fffdf7;
}

.history-panel-head {
  margin-bottom: 16px;
}

.history-panel-head h2 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 900;
}

.history-panel-head p {
  margin: 0;
  font-size: 13.5px;
  color: var(--learn-muted);
}

@media (max-width: 860px) {
  .mission-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .hub-header-card,
  .mission-panel,
  .history-panel-wrap {
    padding: 18px 16px;
  }
  .hub-tabs-bar {
    width: 100%;
  }
  .hub-tab-btn {
    flex: 1;
    justify-content: center;
  }
}
</style>
