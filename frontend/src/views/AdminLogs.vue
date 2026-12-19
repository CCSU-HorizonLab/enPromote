<template>
  <AdminLayout title="系统运行日志" subtitle="检索平台访问日志、应用警告与异常堆栈记录">
    <div v-if="errorMessage" class="cms-alert cms-alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="loadLogs">重试</button>
    </div>

    <div v-if="cleanMessage" class="cms-alert cms-alert-success" role="status">
      <span>{{ cleanMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="cleanMessage = ''">关闭</button>
    </div>

    <!-- 清理维护区仅 admin 可操作 -->
    <section v-if="isAdmin" class="cms-panel" style="margin-bottom: 16px" aria-label="日志维护">
      <div class="cms-panel-body maintenance-row">
        <div>
          <strong>日志过期清理</strong>
          <p class="cms-hint">按日志行内时间戳删除保留天数之前的历史记录，清理后操作会记录入审计日志。</p>
        </div>
        <div class="maintenance-controls">
          <label class="inline-label">
            <span>保留天数</span>
            <input v-model.number="daysToKeep" type="number" min="1" max="365" step="1" class="cms-input" style="width: 90px" />
          </label>
          <button type="button" class="cms-btn cms-btn-danger" :disabled="cleaning" @click="cleanOldLogs">
            {{ cleaning ? '清理中…' : '清理旧日志' }}
          </button>
        </div>
      </div>
    </section>

    <section class="cms-panel" aria-label="日志查询">
      <div class="cms-panel-body">
        <form class="cms-toolbar" role="search" @submit.prevent="applyFilters">
          <div class="cms-filters">
            <select v-model="type" class="cms-select" aria-label="日志类型">
              <option value="combined">综合日志 (combined)</option>
              <option value="error">错误日志 (error)</option>
              <option value="access">访问日志 (access)</option>
            </select>
            <input
              v-model="keywordDraft"
              type="search"
              class="cms-input"
              style="min-width: 200px; flex: 1; max-width: 320px"
              placeholder="输入关键词检索日志"
            />
            <label class="filter-field">
              <span>开始日期</span>
              <input v-model="fromDraft" type="date" class="cms-input" aria-label="开始日期" />
            </label>
            <label class="filter-field">
              <span>结束日期</span>
              <input v-model="toDraft" type="date" class="cms-input" aria-label="结束日期" />
            </label>
            <select
              v-if="type !== 'access'"
              v-model="levelDraft"
              class="cms-select"
              aria-label="日志级别"
            >
              <option value="">全部级别</option>
              <option value="ERROR">错误 (ERROR)</option>
              <option value="WARN">警告 (WARN)</option>
              <option value="INFO">信息 (INFO)</option>
              <option value="HTTP">HTTP</option>
              <option value="DEBUG">调试 (DEBUG)</option>
            </select>
            <button type="submit" class="cms-btn cms-btn-primary" :disabled="loading">
              {{ loading ? '查询中…' : '查询日志' }}
            </button>
          </div>
          <span class="cms-hint">显示 {{ logs.length }} 行日志</span>
        </form>

        <div class="log-terminal" aria-live="polite">
          <div v-if="loading" class="log-empty">正在读取日志文件…</div>
          <div v-else-if="logs.length === 0" class="log-empty">暂无匹配的日志内容</div>
          <pre v-for="(line, index) in logs" v-else :key="`${index}-${line.slice(0, 24)}`" class="log-line">{{ line }}</pre>
        </div>

        <div class="log-list-footer">
          <span>当前扫描最近 {{ linesRequested }} 行，最多可查看 1000 行</span>
          <button
            v-if="hasMore && linesRequested < 1000"
            type="button"
            class="cms-btn cms-btn-sm"
            :disabled="loading"
            @click="loadMore"
          >
            {{ loading ? '加载中…' : '加载更早日志' }}
          </button>
        </div>
      </div>
    </section>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import { cleanAdminLogs, getAdminLogs } from '@/api/adminLogs'
import type { AdminLogType } from '@/api/adminLogs'
import { user } from '@/stores/userStore'
import { getApiErrorMessage } from '@/utils/adminHelpers'

const type = ref<AdminLogType>('combined')
const keywordDraft = ref('')
const keyword = ref('')
const fromDraft = ref('')
const toDraft = ref('')
const from = ref('')
const to = ref('')
const levelDraft = ref('')
const level = ref('')
const logs = ref<string[]>([])
const loading = ref(false)
const errorMessage = ref('')
const linesRequested = ref(100)
const hasMore = ref(false)
// 清理操作为破坏性动作，只对 admin 展示。
const isAdmin = computed(() => user.value?.role === 'admin')
const daysToKeep = ref(30)
const cleaning = ref(false)
const cleanMessage = ref('')

async function cleanOldLogs() {
  const days = Number(daysToKeep.value)
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    errorMessage.value = '保留天数必须是 1 到 365 之间的整数'
    return
  }
  if (!window.confirm(`确定删除 ${days} 天前的日志吗？此操作不可恢复。`)) return

  cleaning.value = true
  cleanMessage.value = ''
  errorMessage.value = ''
  try {
    const response = await cleanAdminLogs(days)
    const result = response.data.data
    cleanMessage.value = `已清理 ${result.totalRemoved} 条旧日志，保留最近 ${result.daysToKeep} 天的记录。`
    await loadLogs()
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '清理日志失败，请稍后重试')
  } finally {
    cleaning.value = false
  }
}

// 提交筛选时从最近 100 行重新扫描；加载更多逐步扩展到最多 1000 行。
function applyFilters() {
  if (fromDraft.value && toDraft.value && fromDraft.value > toDraft.value) {
    errorMessage.value = '开始日期不能晚于结束日期'
    return
  }
  keyword.value = keywordDraft.value.trim()
  from.value = fromDraft.value
  to.value = toDraft.value
  level.value = type.value === 'access' ? '' : levelDraft.value
  if (type.value === 'access') levelDraft.value = ''
  linesRequested.value = 100
  loadLogs()
}

async function loadLogs() {
  loading.value = true
  errorMessage.value = ''
  try {
    const response = await getAdminLogs({
      type: type.value,
      keyword: keyword.value,
      from: from.value,
      to: to.value,
      level: level.value,
      lines: linesRequested.value
    })
    logs.value = response.data.data || []
    hasMore.value = Boolean(response.data.hasMore)
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '日志加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function loadMore() {
  if (loading.value || !hasMore.value || linesRequested.value >= 1000) return
  linesRequested.value = Math.min(linesRequested.value + 100, 1000)
  loadLogs()
}

onMounted(loadLogs)
</script>

<style scoped>
.maintenance-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.maintenance-controls {
  display: flex;
  align-items: center;
  gap: 10px;
}

.inline-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #334155;
}

.filter-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #64748b;
  white-space: nowrap;
}

.filter-field .cms-input {
  width: 138px;
}

.log-terminal {
  background: #0f172a;
  color: #e2e8f0;
  border-radius: 8px;
  padding: 14px;
  min-height: 360px;
  max-height: 620px;
  overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.log-empty {
  color: #94a3b8;
  text-align: center;
  padding: 60px 16px;
  font-size: 13px;
}

.log-line {
  margin: 0;
  padding: 4px 6px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-all;
}

.log-line:hover {
  background: rgba(148, 163, 184, 0.12);
}

.log-list-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  font-size: 12px;
  color: #64748b;
  flex-wrap: wrap;
}
</style>
