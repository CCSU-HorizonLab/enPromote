<template>
  <AdminLayout title="管理审计日志" subtitle="追踪管理员的用户增删改、CMS 内容发布、AI 配置变更与日志清理操作记录">
    <div v-if="errorMessage" class="cms-alert cms-alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="loadLogs">重试</button>
    </div>

    <section class="cms-panel">
      <div class="cms-panel-body">
        <form class="cms-toolbar" role="search" @submit.prevent="applyFilters">
          <div class="cms-filters">
            <select v-model="actionDraft" class="cms-select" aria-label="审计动作">
              <option value="">全部操作动作</option>
              <option v-for="item in actionOptions" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
            <input
              v-model="operatorDraft"
              type="search"
              class="cms-input"
              placeholder="操作人用户名（模糊匹配）"
            />
            <input
              v-model="targetIdDraft"
              type="search"
              class="cms-input"
              style="min-width: 160px"
              placeholder="目标 ID（精确匹配）"
              aria-label="目标 ID"
            />
            <input v-model="fromDraft" type="date" class="cms-input" aria-label="开始日期" />
            <input v-model="toDraft" type="date" class="cms-input" aria-label="结束日期" />
            <button type="submit" class="cms-btn cms-btn-primary" :disabled="loading">
              {{ loading ? '查询中…' : '查询' }}
            </button>
            <button type="button" class="cms-btn" :disabled="loading" @click="resetFilters">重置</button>
          </div>
          <span class="cms-hint">共 {{ pagination.total }} 条记录</span>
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
  targetIdDraft.value = ''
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
.detail-cell {
  max-width: 340px;
  font-size: 12.5px;
  color: #475569;
  line-height: 1.5;
}
</style>
