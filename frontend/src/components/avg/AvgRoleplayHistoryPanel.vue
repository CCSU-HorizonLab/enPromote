<template>
  <div class="avg-history-panel" :class="{ 'is-compact': compact }">
    <!-- 未登录提示 -->
    <div v-if="!isLoggedIn" class="history-empty-card">
      <div class="empty-emoji">🔐</div>
      <h3>登录后即可查看角色扮演历史战绩</h3>
      <p>已登录用户的每次对局对白、天平得分明细、破局金句与黑金认证都会自动保存。</p>
      <button type="button" class="learn-button" @click="emit('goToLogin')">
        去登录解锁档案
      </button>
    </div>

    <template v-else>
      <!-- 顶部战绩统计概览 -->
      <div class="history-stats-row">
        <div class="hstat-card">
          <span class="hstat-label">累计对局</span>
          <strong class="hstat-val">{{ stats.totalRuns }} <small>场</small></strong>
        </div>
        <div class="hstat-card">
          <span class="hstat-label">已结案通关</span>
          <strong class="hstat-val">{{ stats.completedRuns }} <small>场</small></strong>
        </div>
        <div class="hstat-card">
          <span class="hstat-label">历史最高分</span>
          <strong class="hstat-val is-emerald">
            {{ stats.bestScore }} <small>/ 100 · ⭐ {{ stats.bestStars }}</small>
          </strong>
        </div>
        <div class="hstat-card is-gold">
          <span class="hstat-label">黑金盲听认证</span>
          <strong class="hstat-val">🎧 {{ stats.blackGoldCount }} <small>次</small></strong>
        </div>
      </div>

      <!-- 筛选与刷新栏 -->
      <div class="history-filter-bar">
        <div class="filter-group">
          <button
            v-for="opt in statusOptions"
            :key="opt.value"
            type="button"
            class="filter-pill"
            :class="{ active: statusFilter === opt.value }"
            @click="changeStatusFilter(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>

        <div class="filter-right">
          <div class="filter-group">
            <button
              v-for="opt in modeOptions"
              :key="opt.value"
              type="button"
              class="filter-pill"
              :class="{ active: modeFilter === opt.value }"
              @click="changeModeFilter(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>

          <button type="button" class="refresh-pill-btn" :disabled="loading" @click="fetchHistory(page)">
            {{ loading ? '⏳' : '🔄 刷新' }}
          </button>
        </div>
      </div>

      <!-- 加载中 -->
      <div v-if="loading && sessions.length === 0" class="history-empty-card">
        <div class="spinner-ring"></div>
        <p>正在读取角色扮演历史对局...</p>
      </div>

      <!-- 请求错误 -->
      <div v-else-if="errorMsg" class="history-empty-card">
        <p>⚠️ {{ errorMsg }}</p>
        <button type="button" class="learn-button secondary" @click="fetchHistory(page)">重试</button>
      </div>

      <!-- 空状态 -->
      <div v-else-if="sessions.length === 0" class="history-empty-card">
        <div class="empty-emoji">🎭</div>
        <h3>暂无符合条件的角色扮演记录</h3>
        <p>完成一局酒店前台或午夜盲听对决后，这里会自动归档每场对白与结算小票。</p>
        <button
          v-if="statusFilter !== 'all' || modeFilter !== 'all'"
          type="button"
          class="learn-button secondary"
          @click="resetFilters"
        >
          查看全部记录
        </button>
      </div>

      <!-- 历史记录列表 -->
      <div v-else class="history-cards-list">
        <article
          v-for="item in sessions"
          :key="item._id"
          class="history-run-card"
          :class="{
            'is-black-gold': item.settlement?.prestigeTier === 'black_gold',
            'is-completed': item.status === 'completed'
          }"
          tabindex="0"
          role="button"
          @click="selectedSessionId = item._id"
          @keydown.enter.prevent="selectedSessionId = item._id"
        >
          <div class="hrc-top">
            <div class="hrc-badges">
              <span class="badge-chapter">{{ chapterLabel(item.chapter) }}</span>
              <span class="badge-mode" :class="item.runMode">
                {{ item.runMode === 'ng_plus' ? '📞 二周目·盲听' : '👔 一周目·面谈' }}
              </span>
              <span class="badge-status" :class="item.status">
                {{ statusText(item.status) }}
              </span>
              <span v-if="item.settlement?.prestigeTier" class="badge-prestige" :class="'tier-' + item.settlement.prestigeTier">
                {{ item.settlement.prestigeLabel || item.settlement.prestigeTier }}
              </span>
            </div>
            <span class="hrc-time">{{ formatDate(item.completedAt || item.startedAt || item.createdAt) }}</span>
          </div>

          <div class="hrc-main">
            <div class="hrc-copy">
              <h4>{{ item.scenarioTitle || '午夜入住：消失的预订单' }}</h4>
              <p v-if="item.settlement?.title" class="hrc-outcome-title">
                {{ item.settlement.title }}
              </p>
              <p v-else class="hrc-outcome-title is-muted">
                已交涉 {{ item.round || 0 }}/3 回合 · 核验事实 {{ item.factsVerified?.length || 0 }} 项
              </p>

              <p v-if="item.activeTwist?.title" class="hrc-twist-line">
                ⚡ {{ item.activeTwist.title }}
              </p>

              <p v-if="item.settlement?.oneKeyTakeaway?.nativeSentence" class="hrc-takeaway">
                🎯 “{{ item.settlement.oneKeyTakeaway.nativeSentence }}”
              </p>
            </div>

            <div class="hrc-score-col" v-if="item.settlement">
              <div class="hrc-stars">
                <span v-for="s in 3" :key="s" :class="{ active: s <= (item.settlement.stars || 0) }">★</span>
              </div>
              <div class="hrc-score-num">
                <strong>{{ item.settlement.finalScore }}</strong>
                <small>/100</small>
              </div>
            </div>
            <div class="hrc-score-col is-pending" v-else>
              <span class="round-pill">{{ item.round || 0 }}/3 轮</span>
            </div>
          </div>

          <div class="hrc-footer">
            <div class="hrc-meta-chips">
              <span v-for="w in (item.allWeaponsHit || []).slice(0, 3)" :key="w" class="mini-weapon-chip">
                {{ w }}
              </span>
              <span v-if="(item.allWeaponsHit || []).length > 3" class="mini-weapon-chip more">
                +{{ item.allWeaponsHit.length - 3 }}
              </span>
              <span v-if="item.syncedWords && item.syncedWords.length > 0" class="mini-synced-chip">
                ✅ 已同步 {{ item.syncedWords.length }} 词
              </span>
            </div>

            <span class="hrc-open-link">查看回放与账单 →</span>
          </div>
        </article>
      </div>

      <!-- 分页条 -->
      <div v-if="pagination.totalPages > 1" class="history-pagination">
        <button
          type="button"
          class="page-btn"
          :disabled="page <= 1 || loading"
          @click="fetchHistory(page - 1)"
        >
          ← 上一页
        </button>
        <span>第 {{ page }} / {{ pagination.totalPages }} 页（共 {{ pagination.total }} 条）</span>
        <button
          type="button"
          class="page-btn"
          :disabled="page >= pagination.totalPages || loading"
          @click="fetchHistory(page + 1)"
        >
          下一页 →
        </button>
      </div>
    </template>

    <!-- 对局回放详情弹窗 -->
    <AvgRoleplayReplayModal
      :session-id="selectedSessionId"
      @close="selectedSessionId = null"
      @synced="handleSynced"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import {
  getAvgRoleplayHistory,
  type AvgHistorySessionSummary,
  type AvgHistoryStats
} from '@/api/avg'
import AvgRoleplayReplayModal from './AvgRoleplayReplayModal.vue'

const props = withDefaults(
  defineProps<{
    isLoggedIn?: boolean
    chapter?: string
    compact?: boolean
    refreshTrigger?: number
    pageSize?: number
  }>(),
  {
    isLoggedIn: true,
    chapter: '',
    compact: false,
    refreshTrigger: 0,
    pageSize: 8
  }
)

const emit = defineEmits<{
  (e: 'statsLoaded', stats: AvgHistoryStats): void
  (e: 'goToLogin'): void
}>()

const loading = ref(false)
const errorMsg = ref('')
const sessions = ref<AvgHistorySessionSummary[]>([])
const stats = ref<AvgHistoryStats>({
  totalRuns: 0,
  completedRuns: 0,
  bestScore: 0,
  bestStars: 0,
  blackGoldCount: 0
})
const page = ref(1)
const pagination = ref({
  page: 1,
  limit: props.pageSize,
  total: 0,
  totalPages: 1
})

const statusFilter = ref<'all' | 'completed' | 'active' | 'abandoned'>('all')
const modeFilter = ref<'all' | 'standard' | 'ng_plus'>('all')
const selectedSessionId = ref<string | null>(null)

const statusOptions: Array<{ value: 'all' | 'completed' | 'active' | 'abandoned'; label: string }> = [
  { value: 'all', label: '全部状态' },
  { value: 'completed', label: '已结案' },
  { value: 'active', label: '进行中' },
  { value: 'abandoned', label: '未完归档' }
]

const modeOptions: Array<{ value: 'all' | 'standard' | 'ng_plus'; label: string }> = [
  { value: 'all', label: '全部模式' },
  { value: 'standard', label: '一周目' },
  { value: 'ng_plus', label: '二周目盲听' }
]

async function fetchHistory(targetPage = 1) {
  if (!props.isLoggedIn) return
  loading.value = true
  errorMsg.value = ''
  page.value = targetPage
  try {
    const res = await getAvgRoleplayHistory({
      chapter: props.chapter || undefined,
      status: statusFilter.value === 'all' ? undefined : statusFilter.value,
      runMode: modeFilter.value === 'all' ? undefined : modeFilter.value,
      page: targetPage,
      limit: props.pageSize
    })
    const body = res.data as any
    if (body?.success && body?.data) {
      sessions.value = body.data.sessions || []
      if (body.data.stats) {
        stats.value = body.data.stats
        emit('statsLoaded', body.data.stats)
      }
      if (body.data.pagination) {
        pagination.value = body.data.pagination
      }
    } else {
      errorMsg.value = body?.message || '获取历史记录失败'
    }
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.message || err?.message || '加载角色扮演历史失败'
  } finally {
    loading.value = false
  }
}

function changeStatusFilter(next: 'all' | 'completed' | 'active' | 'abandoned') {
  if (statusFilter.value === next) return
  statusFilter.value = next
  fetchHistory(1)
}

function changeModeFilter(next: 'all' | 'standard' | 'ng_plus') {
  if (modeFilter.value === next) return
  modeFilter.value = next
  fetchHistory(1)
}

function resetFilters() {
  statusFilter.value = 'all'
  modeFilter.value = 'all'
  fetchHistory(1)
}

function handleSynced({ id, words }: { id: string; words: string[] }) {
  const target = sessions.value.find(s => s._id === id)
  if (target) {
    target.syncedWords = words
  }
}

function chapterLabel(ch?: string) {
  const up = String(ch || 'A').toUpperCase()
  if (up === 'A') return '酒店场景'
  if (up === 'B') return '餐厅场景'
  return `场景 ${up}`
}

function statusText(status: string) {
  if (status === 'completed') return '已结案'
  if (status === 'abandoned') return '未完归档'
  return '进行中'
}

function formatDate(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

watch(
  () => props.isLoggedIn,
  (loggedIn) => {
    if (loggedIn) {
      fetchHistory(1)
    }
  }
)

watch(
  () => props.refreshTrigger,
  () => {
    if (props.isLoggedIn) {
      fetchHistory(1)
    }
  }
)

onMounted(() => {
  if (props.isLoggedIn) {
    fetchHistory(1)
  }
})

defineExpose({
  refresh: () => fetchHistory(page.value)
})
</script>

<style scoped>
.avg-history-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.history-stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.hstat-card {
  padding: 14px 16px;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.1);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hstat-card.is-gold {
  background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
  color: #fcd34d;
  border-color: rgba(245, 158, 11, 0.5);
}

.hstat-label {
  font-size: 12px;
  font-weight: 700;
  color: #69736f;
}

.hstat-card.is-gold .hstat-label {
  color: #cbd5e1;
}

.hstat-val {
  font-size: 22px;
  font-weight: 900;
  color: #24312f;
}

.hstat-card.is-gold .hstat-val {
  color: #fcd34d;
}

.hstat-val.is-emerald {
  color: #11614f;
}

.hstat-val small {
  font-size: 12.5px;
  font-weight: 600;
  opacity: 0.78;
}

.history-filter-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.filter-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-group {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-pill {
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.06);
  color: #46534f;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}

.filter-pill:hover {
  background: rgba(31, 138, 112, 0.12);
  color: #11614f;
}

.filter-pill.active {
  background: #1f8a70;
  color: #ffffff;
}

.refresh-pill-btn {
  padding: 6px 12px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.14);
  color: #24312f;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.refresh-pill-btn:hover:not(:disabled) {
  border-color: #1f8a70;
  color: #11614f;
}

.history-empty-card {
  padding: 36px 20px;
  border-radius: 20px;
  background: #ffffff;
  border: 1px dashed rgba(36, 49, 47, 0.18);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.empty-emoji {
  font-size: 32px;
}

.history-empty-card h3 {
  margin: 0;
  font-size: 17px;
  color: #24312f;
}

.history-empty-card p {
  margin: 0;
  max-width: 460px;
  font-size: 13.5px;
  color: #69736f;
}

.spinner-ring {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 3px solid rgba(31, 138, 112, 0.2);
  border-top-color: #1f8a70;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.history-cards-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.avg-history-panel.is-compact .history-cards-list {
  grid-template-columns: 1fr;
}

.history-run-card {
  padding: 16px 18px;
  border-radius: 18px;
  background: #ffffff;
  border: 1.5px solid rgba(36, 49, 47, 0.1);
  box-shadow: 0 8px 20px rgba(50, 59, 52, 0.05);
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.history-run-card:hover,
.history-run-card:focus-visible {
  transform: translateY(-2px);
  border-color: #1f8a70;
  box-shadow: 0 14px 28px rgba(31, 138, 112, 0.12);
  outline: none;
}

.history-run-card.is-black-gold {
  border-color: rgba(245, 158, 11, 0.65);
  background: linear-gradient(135deg, #fffdf7 0%, #fff8e6 100%);
}

.hrc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hrc-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.badge-chapter,
.badge-mode,
.badge-status,
.badge-prestige {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
}

.badge-chapter {
  background: rgba(36, 49, 47, 0.07);
  color: #374151;
}

.badge-mode.standard {
  background: #dff3e8;
  color: #11614f;
}

.badge-mode.ng_plus {
  background: #1e293b;
  color: #fbbf24;
}

.badge-status.completed {
  background: #dcfce7;
  color: #166534;
}

.badge-status.active {
  background: #fef3c7;
  color: #92400e;
}

.badge-status.abandoned {
  background: #f1f5f9;
  color: #64748b;
}

.badge-prestige.tier-black_gold {
  background: linear-gradient(135deg, #f59e0b, #fbbf24);
  color: #111827;
}

.badge-prestige.tier-authentic {
  background: #e0f2fe;
  color: #0369a1;
}

.badge-prestige.tier-standard {
  background: #f3f4f6;
  color: #374151;
}

.badge-prestige.tier-assisted {
  background: #fef3c7;
  color: #92400e;
}

.hrc-time {
  font-size: 12px;
  color: #69736f;
  font-weight: 600;
}

.hrc-main {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.hrc-copy {
  min-width: 0;
  flex: 1;
}

.hrc-copy h4 {
  margin: 0 0 4px;
  font-size: 15.5px;
  font-weight: 900;
  color: #24312f;
}

.hrc-outcome-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #11614f;
}

.hrc-outcome-title.is-muted {
  color: #69736f;
}

.hrc-twist-line {
  margin: 4px 0 0;
  font-size: 12px;
  color: #b45309;
  font-weight: 700;
}

.hrc-takeaway {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: #46534f;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.hrc-score-col {
  text-align: right;
  flex-shrink: 0;
}

.hrc-stars {
  font-size: 14px;
  color: #d1d5db;
  line-height: 1;
  margin-bottom: 3px;
}

.hrc-stars .active {
  color: #f59e0b;
}

.hrc-score-num strong {
  font-size: 22px;
  font-weight: 900;
  color: #24312f;
}

.hrc-score-num small {
  font-size: 11.5px;
  color: #69736f;
}

.round-pill {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 999px;
  background: #fef3c7;
  color: #92400e;
  font-size: 12px;
  font-weight: 800;
}

.hrc-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px dashed rgba(36, 49, 47, 0.1);
}

.hrc-meta-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.mini-weapon-chip {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #e3edf9;
  color: #25548d;
  font-weight: 700;
}

.mini-weapon-chip.more {
  background: rgba(36, 49, 47, 0.08);
  color: #46534f;
}

.mini-synced-chip {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #dcfce7;
  color: #166534;
  font-weight: 700;
}

.hrc-open-link {
  font-size: 12.5px;
  font-weight: 800;
  color: #1f8a70;
  white-space: nowrap;
}

.history-pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  color: #46534f;
  font-weight: 700;
  padding-top: 4px;
}

.page-btn {
  padding: 6px 14px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.14);
  color: #24312f;
  font-weight: 700;
  cursor: pointer;
}

.page-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 820px) {
  .history-stats-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .history-cards-list {
    grid-template-columns: 1fr;
  }
}
</style>
