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

    <!-- 搜索表单控制日志类别和关键词，日志列表显示查询结果。 -->
    <section class="logs-section" aria-label="日志查询">
      <form class="filters" role="search" @submit.prevent="loadLogs">
        <label>
          <span>日志类型</span>
          <select v-model="type">
            <option value="combined">综合日志</option>
            <option value="error">错误日志</option>
            <option value="access">访问日志</option>
          </select>
        </label>
        <label class="keyword-field">
          <span>关键词</span>
          <input v-model="keywordDraft" type="search" placeholder="输入关键词筛选" />
        </label>
        <button class="back-link query-button" type="submit" :disabled="loading">查询</button>
      </form>

        <div class="log-terminal" aria-live="polite">
          <div v-if="loading" class="log-empty">正在读取日志文件…</div>
          <div v-else-if="logs.length === 0" class="log-empty">暂无匹配的日志内容</div>
          <pre v-for="(line, index) in logs" v-else :key="`${index}-${line.slice(0, 24)}`" class="log-line">{{ line }}</pre>
        </div>
      </div>
      <div class="log-list-footer">
        <span>当前扫描最近 {{ linesRequested }} 行，最多可查看 1000 行</span>
        <button
          v-if="hasMore"
          class="back-link query-button"
          type="button"
          :disabled="loading"
          @click="loadMore"
        >
          {{ loading ? '加载中…' : '加载更早日志' }}
        </button>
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

// 读取最近 100 行；有关键词时由 API 函数改用搜索接口。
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
  if (loading.value || !hasMore.value) return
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
  align-items: flex-end;
  gap: 14px;
  margin: 28px 0 18px;
}

.inline-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #334155;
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
  overflow-wrap: anywhere;
}

.log-line:last-child {
  border-bottom: 0;
}

.list-message {
  margin: 0;
  padding: 28px;
  color: #64776e;
  text-align: center;
}

.error-message {
  color: #a33b32;
}

.text-button {
  border: 0;
  background: transparent;
  color: #205e4d;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.maintenance {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  margin: 0 0 16px;
  padding: 14px 16px;
  border: 1px solid #e5d4ce;
  border-radius: 8px;
  background: #fffaf8;
}

.maintenance-text {
  display: grid;
  flex: 1;
  gap: 4px;
  color: #64776e;
  font-size: 13px;
}

.maintenance-text strong {
  color: #20312c;
  font-size: 14px;
}

.days-field {
  display: grid;
  gap: 6px;
  color: #64776e;
  font-size: 13px;
  font-weight: 700;
}

.days-field input {
  width: 96px;
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid #cbd9d1;
  border-radius: 6px;
  background: #fff;
  color: #20312c;
  font: inherit;
}

.danger-button {
  min-height: 40px;
  padding: 9px 14px;
  border: 1px solid #e2b8ae;
  border-radius: 6px;
  background: #fff;
  color: #ad493b;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.danger-button:hover:not(:disabled) {
  background: #fff0ed;
}

.danger-button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.clean-message {
  margin: 0 0 14px;
  color: #287451;
  font-size: 14px;
}

@media (max-width: 640px) {
  .admin-heading,
  .filters,
  .maintenance {
    align-items: stretch;
    flex-direction: column;
  }

  .heading-actions {
    justify-content: flex-start;
  }
}
</style>
