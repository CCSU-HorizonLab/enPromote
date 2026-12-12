<template>
  <AdminLayout title="AI 模型网关配置" subtitle="统一管理平台默认出题模型、AVG 角色扮演模型与提供商接入密钥（仅提交变更字段，保存后立即生效）">
    <template #actions>
      <button type="button" class="cms-btn" :disabled="loading" @click="loadConfig">
        刷新配置
      </button>
      <button
        v-if="isAdmin"
        type="button"
        class="cms-btn cms-btn-primary"
        :disabled="saving || loading"
        @click="saveConfig"
      >
        {{ saving ? '保存中…' : '保存并应用配置' }}
      </button>
    </template>

    <div v-if="feedbackMessage" class="cms-alert cms-alert-success" role="status">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="feedbackMessage = ''">关闭</button>
    </div>

    <div v-if="errorMessage" class="cms-alert cms-alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="loadConfig">重试</button>
    </div>

    <div v-if="loading && !configData" class="cms-empty">正在加载 AI 网关配置…</div>

    <!-- 当前生效概览（区分配置覆盖值与实际解析结果） -->
    <section v-if="configData" class="gateway-summary">
      <div class="summary-card">
        <label>默认文本 / 出题模型</label>
        <strong>{{ selectionText(configData.effectiveDefault) }}</strong>
        <span class="cms-hint">配置覆盖：{{ configData.configuredDefaultModelId || '未指定（跟随环境默认）' }}</span>
        <span class="cms-hint">环境默认：{{ configData.envDefaultModel || '未设置' }}</span>
      </div>
      <div class="summary-card">
        <label>AVG 角色扮演模型</label>
        <strong>{{ selectionText(configData.effectiveAvg) }}</strong>
        <span class="cms-hint">配置覆盖：{{ configData.configuredAvgTextModelId || '未指定（跟随默认模型）' }}</span>
        <span class="cms-hint">Google 代理：{{ configData.proxyUrl || '未启用（直连）' }}</span>
      </div>
      <div class="summary-card">
        <label>最近后台变更记录</label>
        <strong>{{ configData.updatedByUsername || '尚未在后台修改过' }}</strong>
        <span class="cms-hint">{{ formatAdminDateTime(configData.updatedAt) }}</span>
      </div>
    </section>

    <form v-if="configData" class="config-sections" @submit.prevent="saveConfig">
      <!-- 1. 默认模型选择（支持候选列表 + 自定义输入，留空回退环境默认） -->
      <section class="cms-panel">
        <div class="cms-panel-header">
          <h2>全局模型路由策略</h2>
          <span class="cms-hint">格式为“提供商:模型名”（如 deepseek:deepseek-chat），留空表示使用环境默认</span>
        </div>
        <div class="cms-panel-body">
          <div class="cms-form-grid">
            <div class="cms-form-field">
              <label>默认文本 / AI 出题模型 (defaultModelId)</label>
              <input
                v-model="defaultModelId"
                list="ai-model-options"
                class="cms-input"
                :disabled="!isAdmin"
                placeholder="例如 deepseek:deepseek-chat（留空跟随环境默认）"
              />
            </div>
            <div class="cms-form-field">
              <label>AVG Boss 战剧情模型 (avgTextModelId)</label>
              <input
                v-model="avgTextModelId"
                list="ai-model-options"
                class="cms-input"
                :disabled="!isAdmin"
                placeholder="留空则跟随默认文本模型"
              />
            </div>
            <div v-if="isAdmin" class="cms-form-field full">
              <label>配置变更备注 (reason)</label>
              <input
                v-model="auditReason"
                class="cms-input"
                maxlength="200"
                placeholder="将写入管理审计日志，例如：切换 AVG 模型或更新 API Key（明文密钥不会记入审计日志）"
              />
            </div>
          </div>

          <datalist id="ai-model-options">
            <option v-for="opt in modelOptions" :key="opt.id" :value="opt.id">
              {{ opt.label }}
            </option>
          </datalist>
        </div>
      </section>

      <!-- 2. 提供商详情配置 -->
      <section class="provider-grid">
        <div v-for="pid in providerIds" :key="pid" class="cms-panel">
          <div class="cms-panel-header">
            <div class="provider-title">
              <h3>{{ configData.providers[pid]?.label || providerFallbackLabel(pid) }}</h3>
              <span
                class="cms-badge"
                :class="configData.providers[pid]?.configured ? 'cms-badge-green' : 'cms-badge-slate'"
              >
                {{ configData.providers[pid]?.configured ? keySourceLabel(configData.providers[pid]?.keySource) : '未配置密钥' }}
              </span>
            </div>
            <code>{{ configData.providers[pid]?.maskedKey || '无密钥' }}</code>
          </div>

          <div class="cms-panel-body">
            <div class="cms-form-grid">
              <div class="cms-form-field">
                <label>显示名称</label>
                <input v-model="providerForms[pid].label" class="cms-input" :disabled="!isAdmin" />
              </div>
              <div class="cms-form-field">
                <label>默认模型名</label>
                <input
                  v-model="providerForms[pid].defaultModel"
                  class="cms-input"
                  :disabled="!isAdmin"
                  placeholder="如 deepseek-chat / qwen-turbo"
                />
              </div>
              <div class="cms-form-field full">
                <label>API Base URL（Google Gemini 可留空使用官方端点）</label>
                <input
                  v-model="providerForms[pid].baseUrl"
                  class="cms-input"
                  :disabled="!isAdmin"
                  placeholder="https://..."
                />
              </div>
              <div v-if="isAdmin" class="cms-form-field full">
                <label>更新 API Key（留空保持当前密钥不变）</label>
                <input
                  v-model="providerForms[pid].apiKey"
                  type="password"
                  autocomplete="new-password"
                  class="cms-input"
                  :disabled="providerForms[pid].clearApiKey"
                  placeholder="输入新 API Key 以覆盖保存；留空不修改"
                />
              </div>
              <div v-if="isAdmin" class="cms-form-field full">
                <template v-if="configData.providers[pid]?.keySource === 'admin'">
                  <label class="checkbox-row">
                    <input
                      v-model="providerForms[pid].clearApiKey"
                      type="checkbox"
                      @change="onClearKeyChange(pid)"
                    />
                    <span>清除管理端保存的 API Key（保存后回退到环境变量）</span>
                  </label>
                </template>
                <p v-else-if="configData.providers[pid]?.keySource === 'env'" class="cms-hint">
                  当前密钥来自服务器环境变量，不可在后台直接清除（可输入新 Key 覆盖）。
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </form>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import { getAdminAiConfig, updateAdminAiConfig } from '@/api/admin'
import type {
  AdminAiConfigResponse,
  AiProviderId,
  UpdateAdminAiConfigPayload,
  UpdateAdminAiProviderInput
} from '@/api/admin'
import { user } from '@/stores/userStore'
import { formatAdminDateTime, getApiErrorMessage } from '@/utils/adminHelpers'

const isAdmin = computed(() => user.value?.role === 'admin')
const providerIds: AiProviderId[] = ['deepseek', 'aliyun', 'google', 'custom']

const configData = ref<AdminAiConfigResponse | null>(null)
const loading = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const feedbackMessage = ref('')
const defaultModelId = ref('')
const avgTextModelId = ref('')
const auditReason = ref('')

// 记录初次加载时的快照，保存时只提交真正变化过的字段，避免把环境变量默认值写入数据库。
const initialDefaultModelId = ref('')
const initialAvgTextModelId = ref('')

interface ProviderDraft {
  label: string
  baseUrl: string
  defaultModel: string
  apiKey: string
  clearApiKey: boolean
}

function emptyDraft(): ProviderDraft {
  return { label: '', baseUrl: '', defaultModel: '', apiKey: '', clearApiKey: false }
}

const providerForms = reactive<Record<AiProviderId, ProviderDraft>>({
  deepseek: emptyDraft(),
  aliyun: emptyDraft(),
  google: emptyDraft(),
  custom: emptyDraft()
})

const initialProviders = ref<Record<AiProviderId, Pick<ProviderDraft, 'label' | 'baseUrl' | 'defaultModel'>>>({
  deepseek: { label: '', baseUrl: '', defaultModel: '' },
  aliyun: { label: '', baseUrl: '', defaultModel: '' },
  google: { label: '', baseUrl: '', defaultModel: '' },
  custom: { label: '', baseUrl: '', defaultModel: '' }
})

const modelOptions = computed(() => {
  if (!configData.value) return []
  const options: Array<{ id: string; label: string }> = []
  const seen = new Set<string>()
  for (const pid of providerIds) {
    const provider = configData.value.providers[pid]
    if (!provider) continue
    const candidates = new Set<string>(provider.models || [])
    if (providerForms[pid].defaultModel.trim()) {
      candidates.add(providerForms[pid].defaultModel.trim())
    }
    for (const modelName of candidates) {
      if (!modelName) continue
      const fullId = `${pid}:${modelName}`
      if (seen.has(fullId)) continue
      seen.add(fullId)
      options.push({
        id: fullId,
        label: `${provider.label || providerFallbackLabel(pid)} · ${modelName}${provider.configured ? ' [已就绪]' : ' [未配Key]'}`
      })
    }
  }
  return options
})

function providerFallbackLabel(id: AiProviderId): string {
  return {
    deepseek: 'DeepSeek',
    aliyun: '阿里云百炼',
    google: 'Google Gemini',
    custom: '自定义接口'
  }[id]
}

function keySourceLabel(source?: string): string {
  if (source === 'admin') return '管理端保存'
  if (source === 'env') return '环境变量'
  return '未配置'
}

function selectionText(selection: AdminAiConfigResponse['effectiveDefault']): string {
  if (!selection) return '未生效（缺少可用 Key）'
  return `${selection.provider} / ${selection.modelName}`
}

function onClearKeyChange(pid: AiProviderId) {
  if (providerForms[pid].clearApiKey) {
    providerForms[pid].apiKey = ''
  }
}

function hydrateForm(data: AdminAiConfigResponse) {
  configData.value = data
  defaultModelId.value = data.configuredDefaultModelId || ''
  avgTextModelId.value = data.configuredAvgTextModelId || ''
  initialDefaultModelId.value = defaultModelId.value
  initialAvgTextModelId.value = avgTextModelId.value

  for (const pid of providerIds) {
    const p = data.providers[pid]
    providerForms[pid].label = p?.label || ''
    providerForms[pid].baseUrl = p?.baseUrl || ''
    providerForms[pid].defaultModel = p?.defaultModel || ''
    providerForms[pid].apiKey = ''
    providerForms[pid].clearApiKey = false
    initialProviders.value[pid] = {
      label: providerForms[pid].label,
      baseUrl: providerForms[pid].baseUrl,
      defaultModel: providerForms[pid].defaultModel
    }
  }
}

function buildPayload(): UpdateAdminAiConfigPayload | null {
  const payload: UpdateAdminAiConfigPayload = {}
  let changed = false

  const nextDefault = defaultModelId.value.trim()
  const nextAvg = avgTextModelId.value.trim()
  for (const [label, value] of [
    ['默认文本模型', nextDefault],
    ['AVG 剧情模型', nextAvg]
  ] as const) {
    if (value && !value.includes(':')) {
      errorMessage.value = `${label}格式应为“提供商:模型名”，例如 deepseek:deepseek-chat`
      return null
    }
  }

  if (nextDefault !== initialDefaultModelId.value) {
    payload.defaultModelId = nextDefault
    changed = true
  }
  if (nextAvg !== initialAvgTextModelId.value) {
    payload.avgTextModelId = nextAvg
    changed = true
  }

  const providers: Partial<Record<AiProviderId, UpdateAdminAiProviderInput>> = {}
  let providerChanged = false
  for (const pid of providerIds) {
    const draft = providerForms[pid]
    const initial = initialProviders.value[pid]
    const diff: UpdateAdminAiProviderInput = {}

    if (draft.label !== initial.label) diff.label = draft.label
    if (draft.baseUrl !== initial.baseUrl) diff.baseUrl = draft.baseUrl
    if (draft.defaultModel !== initial.defaultModel) diff.defaultModel = draft.defaultModel
    if (draft.clearApiKey) {
      diff.clearApiKey = true
    } else if (draft.apiKey.trim()) {
      diff.apiKey = draft.apiKey.trim()
    }

    if (Object.keys(diff).length > 0) {
      providers[pid] = diff
      providerChanged = true
    }
  }

  if (providerChanged) payload.providers = providers
  if (!changed && !providerChanged) {
    errorMessage.value = '没有检测到需要保存的修改'
    return null
  }
  if (auditReason.value.trim()) {
    payload.reason = auditReason.value.trim()
  }
  return payload
}

async function loadConfig() {
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await getAdminAiConfig()
    hydrateForm(res.data.data)
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '加载 AI 网关配置失败')
  } finally {
    loading.value = false
  }
}

async function saveConfig() {
  if (!isAdmin.value) return
  errorMessage.value = ''
  feedbackMessage.value = ''

  const payload = buildPayload()
  if (!payload) return
  if (!window.confirm('确定保存 AI 网关配置吗？保存后会立即生效。')) return

  saving.value = true
  try {
    const res = await updateAdminAiConfig(payload)
    hydrateForm(res.data.data)
    auditReason.value = ''
    feedbackMessage.value = 'AI 网关配置已保存并立即生效'
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '保存 AI 配置失败')
  } finally {
    saving.value = false
  }
}

onMounted(loadConfig)
</script>

<style scoped>
.gateway-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.summary-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.summary-card label {
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
}

.summary-card strong {
  font-size: 15px;
  color: #0f172a;
}

.config-sections {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.provider-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.provider-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.checkbox-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
  cursor: pointer;
}

@media (max-width: 960px) {
  .gateway-summary,
  .provider-grid {
    grid-template-columns: 1fr;
  }
}
</style>
