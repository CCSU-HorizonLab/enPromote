<template>
  <main class="admin-page">
    <section class="admin-heading">
      <div>
        <p class="eyebrow">WORDWISE / ADMINISTRATION</p>
        <h1>审计日志</h1>
        <p class="intro">查看管理端的账号状态变更、日志清理等敏感操作记录。</p>
      </div>
      <div class="heading-actions">
        <router-link class="back-link" to="/admin">用户管理</router-link>
        <router-link class="back-link" to="/admin/logs">系统日志</router-link>
        <router-link class="back-link" to="/admin/ai-config">AI 配置</router-link>
      </div>
    </section>

    <!-- 筛选条件：动作、操作人和时间范围，提交后从第一页重新查询。 -->
    <form class="filters" role="search" @submit.prevent="applyFilters">
      <label>
        <span>动作</span>
        <select v-model="actionDraft">
          <option value="">全部动作</option>
          <option v-for="item in actionOptions" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
      </label>
      <label class="operator-field">
        <span>操作人</span>
        <input v-model="operatorDraft" type="search" placeholder="用户名，支持模糊匹配" />
      </label>
      <label>
        <span>开始日期</span>
        <input v-model="fromDraft" type="date" />
      </label>
      <label>
        <span>结束日期</span>
        <input v-model="toDraft" type="date" />
      </label>
      <button class="search-button" type="submit" :disabled="loading">查询</button>
    </form>

        <div class="cms-table-wrap">
          <table class="cms-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作人</th>
                <th>操作动作</th>
                <th>操作目标</th>
                <th>原因 / 变更详情</th>
                <th>状态</th>
                <th>来源 IP</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading">
                <td colspan="7" class="cms-empty">正在加载审计记录…</td>
              </tr>
              <tr v-else-if="logs.length === 0">
                <td colspan="7" class="cms-empty">暂无符合条件的审计日志</td>
              </tr>
              <tr v-for="log in logs" v-else :key="log._id">
                <td style="white-space: nowrap">{{ formatAdminDateTime(log.createdAt) }}</td>
                <td><strong>{{ log.operatorUsername || '—' }}</strong></td>
                <td>
                  <span class="cms-badge cms-badge-blue">{{ actionLabel(log.action) }}</span>
                </td>
                <td>{{ targetText(log) }}</td>
                <td class="detail-cell">{{ detailText(log) }}</td>
                <td>
                  <span class="cms-badge" :class="log.success === false ? 'cms-badge-red' : 'cms-badge-green'">
                    {{ log.success === false ? '失败' : '成功' }}
                  </span>
                </td>
                <td><code>{{ log.ip || '—' }}</code></td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer class="cms-pagination">
          <span>共 {{ pagination.total }} 条记录 · 第 {{ pagination.page }} / {{ Math.max(pagination.totalPages, 1) }} 页</span>
          <div class="cms-pagination-actions">
            <button
              type="button"
              class="cms-btn cms-btn-sm"
              :disabled="loading || pagination.page <= 1"
              @click="changePage(-1)"
            >
              上一页
            </button>
            <button
              type="button"
              class="cms-btn cms-btn-sm"
              :disabled="loading || pagination.page >= pagination.totalPages"
              @click="changePage(1)"
            >
              下一页
            </button>
          </div>
        </footer>
      </div>
    </section>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import { getAdminAuditLogs } from '@/api/adminAudit'
import type { AdminAuditLog } from '@/api/adminAudit'
import { extractPagedData, formatAdminDateTime, getApiErrorMessage } from '@/utils/adminHelpers'

const pageSize = 20
const actionOptions = [
  { value: 'ADMIN_CREATE_USER', label: '新建用户' },
  { value: 'ADMIN_UPDATE_USER', label: '编辑用户/进度' },
  { value: 'ADMIN_DELETE_USER', label: '删除用户' },
  { value: 'ADMIN_UPDATE_USER_STATUS', label: '修改账号状态' },
  { value: 'ADMIN_CREATE_CHAPTER', label: '新增章节' },
  { value: 'ADMIN_UPDATE_CHAPTER', label: '更新章节' },
  { value: 'ADMIN_DELETE_CHAPTER', label: '删除章节' },
  { value: 'ADMIN_CREATE_WORD', label: '新增单词' },
  { value: 'ADMIN_IMPORT_WORDS', label: '批量导入单词' },
  { value: 'ADMIN_UPDATE_WORD', label: '编辑单词' },
  { value: 'ADMIN_DELETE_WORD', label: '删除单词' },
  { value: 'ADMIN_CREATE_SCENARIO', label: '新建 AVG 剧本' },
  { value: 'ADMIN_UPDATE_SCENARIO', label: '保存 AVG 剧本' },
  { value: 'ADMIN_DELETE_SCENARIO', label: '删除 AVG 剧本' },
  { value: 'ADMIN_CREATE_NPC', label: '新建 NPC' },
  { value: 'ADMIN_UPDATE_NPC', label: '编辑 NPC' },
  { value: 'ADMIN_DELETE_NPC', label: '删除 NPC' },
  { value: 'ADMIN_UPDATE_AI_CONFIG', label: '更新 AI 配置' },
  { value: 'CLEAN_OLD_LOGS', label: '清理系统日志' }
]

const targetTypeLabels: Record<string, string> = {
  user: '用户',
  chapter: '章节',
  word: '词条',
  scenario: 'AVG剧本',
  npc: 'NPC',
  ai_config: 'AI网关配置',
  log: '系统日志'
}

const actionDraft = ref('')
const operatorDraft = ref('')
const targetIdDraft = ref('')
const fromDraft = ref('')
const toDraft = ref('')
const action = ref('')
const operator = ref('')
const targetId = ref('')
const from = ref('')
const to = ref('')
const logs = ref<AdminAuditLog[]>([])
const loading = ref(false)
const errorMessage = ref('')
const pagination = ref({ page: 1, pageSize, total: 0, totalPages: 0 })

function applyFilters() {
  if (fromDraft.value && toDraft.value && fromDraft.value > toDraft.value) {
    errorMessage.value = '开始日期不能晚于结束日期'
    return
  }
  action.value = actionDraft.value
  operator.value = operatorDraft.value.trim()
  targetId.value = targetIdDraft.value.trim()
  from.value = fromDraft.value
  to.value = toDraft.value
  pagination.value.page = 1
  loadLogs()
}

function resetFilters() {
  actionDraft.value = ''
  operatorDraft.value = ''
  fromDraft.value = ''
  toDraft.value = ''
  applyFilters()
}

async function loadLogs() {
  loading.value = true
  errorMessage.value = ''
  try {
    const response = await getAdminAuditLogs({
      page: pagination.value.page,
      pageSize,
      action: action.value || undefined,
      operator: operator.value || undefined,
      targetId: targetId.value || undefined,
      from: from.value || undefined,
      to: to.value || undefined
    })
    const parsed = extractPagedData<AdminAuditLog>(response.data, pageSize)
    logs.value = parsed.items
    pagination.value = parsed.pagination
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '审计日志加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function changePage(offset: number) {
  pagination.value.page += offset
  loadLogs()
}

function actionLabel(value: string): string {
  return actionOptions.find(item => item.value === value)?.label || value || '—'
}

function targetText(log: AdminAuditLog): string {
  const label = targetTypeLabels[log.targetType || ''] || log.targetType || '—'
  if (log.targetType === 'log' || log.targetType === 'ai_config') return label
  return `${label} ${log.targetId || '—'}`
}

function detailText(log: AdminAuditLog): string {
  const details = (log.details || {}) as Record<string, any>
  const parts: string[] = []
  if (log.reason) parts.push(`原因：${log.reason}`)
  if (details.username) parts.push(`账号：${details.username}`)
  if (details.name) parts.push(`名称：${details.name}`)
  if (details.title) parts.push(`标题：${details.title}`)
  if (details.word) parts.push(`单词：${details.word}`)
  if (details.chapter) parts.push(`章节：${details.chapter}`)
  if (details.createdCount !== undefined) {
    parts.push(`新增 ${details.createdCount} / 更新 ${details.updatedCount ?? 0} / 跳过 ${details.skippedCount ?? 0}`)
  }
  if (details.status && typeof details.status === 'string') {
    parts.push(`状态：${details.status === 'active' ? '启用' : details.status === 'disabled' ? '禁用' : details.status}`)
  }
  if (log.action === 'ADMIN_UPDATE_AI_CONFIG') {
    if (details.defaultModelId) parts.push(`默认模型：${String(details.defaultModelId)}`)
    if (details.avgTextModelId) parts.push(`AVG 模型：${String(details.avgTextModelId)}`)

    // 后端只记录脱敏字段：Key 是否更新/清除，以及 baseUrl 等非敏感配置。
    const providers = details.providers as
      | Record<string, { apiKeyUpdated?: boolean; apiKeyCleared?: boolean; baseUrl?: string; defaultModel?: string; label?: string }>
      | undefined
    if (providers) {
      const keyChanges: string[] = []
      const configChanges: string[] = []
      for (const [id, provider] of Object.entries(providers)) {
        if (provider?.apiKeyCleared) keyChanges.push(`${id}(清除)`)
        else if (provider?.apiKeyUpdated) keyChanges.push(id)
        if (provider?.baseUrl !== undefined || provider?.defaultModel !== undefined || provider?.label !== undefined) {
          configChanges.push(id)
        }
      }
      if (keyChanges.length) parts.push(`Key 变更：${keyChanges.join('、')}`)
      if (configChanges.length) parts.push(`配置变更：${configChanges.join('、')}`)
    }
  }
  if (details.role?.from) {
    parts.push(`角色 ${details.role.from} → ${details.role.to}`)
  }
  if (details.passwordReset) parts.push('重置了密码')
  if (details.resetChapterId) parts.push(`重置章节 ${details.resetChapterId} 进度`)
  if (details.daysToKeep !== undefined) parts.push(`保留 ${details.daysToKeep} 天`)
  if (details.totalRemoved !== undefined) parts.push(`清理 ${details.totalRemoved} 条`)
  return parts.length ? parts.join('；') : '—'
}

onMounted(loadLogs)
</script>

<style scoped>
.admin-page {
  width: min(1180px, calc(100% - 40px));
  min-height: calc(100vh - 72px);
  margin: 0 auto;
  padding: 48px 0 72px;
  color: #20312c;
}

.admin-heading,
.heading-actions {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
}

.admin-heading {
  padding-bottom: 28px;
  border-bottom: 1px solid #dce6df;
}

.heading-actions {
  flex: 0 0 auto;
}

.eyebrow {
  margin: 0;
  color: #64776e;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

h1 {
  margin: 10px 0 8px;
  font-size: 34px;
  line-height: 1.15;
}

.intro {
  margin: 0;
  color: #64776e;
  line-height: 1.65;
}

.back-link,
.search-button {
  flex: 0 0 auto;
  padding: 10px 14px;
  border: 1px solid #cbd9d1;
  border-radius: 6px;
  background: #fff;
  color: #205e4d;
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.back-link:hover,
.search-button:hover:not(:disabled) {
  background: #eaf3ed;
}

.search-button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.filters {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 14px;
  margin: 28px 0 18px;
}

.filters label {
  display: grid;
  gap: 6px;
  color: #64776e;
  font-size: 13px;
  font-weight: 700;
}

.filters select,
.filters input {
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid #cbd9d1;
  border-radius: 6px;
  background: #fff;
  color: #20312c;
  font: inherit;
}

.operator-field {
  flex: 1;
  min-width: 180px;
}

.error-message {
  margin: 0 0 12px;
  color: #ad493b;
  font-size: 14px;
}

.text-button {
  padding: 4px 6px;
  border: 0;
  background: transparent;
  color: #205e4d;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.table-scroll {
  overflow-x: auto;
  border: 1px solid #dce6df;
  border-radius: 8px;
  background: #fff;
}

table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  white-space: nowrap;
}

th,
td {
  padding: 13px 16px;
  border-bottom: 1px solid #edf1ee;
  font-size: 13px;
}

th {
  background: #f3f7f3;
  color: #64776e;
  font-size: 12px;
  font-weight: 700;
}

tbody tr:last-child td {
  border-bottom: 0;
}

.detail-cell {
  max-width: 340px;
  font-size: 12.5px;
  color: #475569;
  line-height: 1.5;
}
</style>
