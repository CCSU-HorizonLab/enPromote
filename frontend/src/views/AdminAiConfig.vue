<template>
  <main class="admin-page">
    <section class="admin-heading">
      <div>
        <p class="eyebrow">WORDWISE / ADMINISTRATION</p>
        <h1>AI 配置</h1>
        <p class="intro">查看各 AI 提供商的接入状态，切换平台默认模型并更新密钥。</p>
      </div>
      <div class="heading-actions">
        <router-link class="back-link" to="/admin">用户管理</router-link>
        <router-link class="back-link" to="/admin/logs">系统日志</router-link>
        <router-link class="back-link" to="/admin/audit">审计日志</router-link>
      </div>
    </section>

    <p v-if="!isAdmin" class="readonly-banner">
      当前账号为只读权限，无法修改配置；如需变更请联系管理员。
    </p>

    <p v-if="errorMessage" class="error-message" role="alert">
      {{ errorMessage }}
      <button type="button" class="text-button" @click="loadConfig">重试</button>
    </p>
    <p v-if="successMessage" class="success-message" role="status">{{ successMessage }}</p>

    <p v-if="loading && !config" class="loading-message">正在加载 AI 配置…</p>

    <template v-if="config">
      <!-- 当前生效情况：配置值 + 实际解析结果，便于确认保存后的效果。 -->
      <section class="panel" aria-labelledby="effective-title">
        <div class="panel-heading">
          <div>
            <p class="panel-label">当前状态</p>
            <h2 id="effective-title">生效配置</h2>
          </div>
          <span class="updated-meta">
            {{ config.updatedByUsername ? `最后修改：${config.updatedByUsername}` : '尚未在后台修改过' }}
            <template v-if="config.updatedAt"> · {{ formatDate(config.updatedAt) }}</template>
          </span>
        </div>

        <dl class="summary-grid">
          <div>
            <dt>默认文本模型（配置值）</dt>
            <dd>{{ config.configuredDefaultModelId || '未指定，跟随环境默认' }}</dd>
          </div>
          <div>
            <dt>默认文本模型（实际生效）</dt>
            <dd>{{ selectionText(config.effectiveDefault) }}</dd>
          </div>
          <div>
            <dt>AVG 剧情模型（配置值）</dt>
            <dd>{{ config.configuredAvgTextModelId || '未指定，跟随默认模型' }}</dd>
          </div>
          <div>
            <dt>AVG 剧情模型（实际生效）</dt>
            <dd>{{ selectionText(config.effectiveAvg) }}</dd>
          </div>
          <div>
            <dt>环境默认模型</dt>
            <dd>{{ config.envDefaultModel || '未设置' }}</dd>
          </div>
          <div>
            <dt>代理地址</dt>
            <dd>{{ config.proxyUrl || '未启用' }}</dd>
          </div>
        </dl>
      </section>

      <!-- 模型选择：留空表示清掉后台覆盖值，回到环境默认。 -->
      <section class="panel" aria-labelledby="model-title">
        <div class="panel-heading">
          <div>
            <p class="panel-label">模型选择</p>
            <h2 id="model-title">默认模型</h2>
          </div>
          <span class="panel-hint">格式为“提供商:模型名”，留空表示使用环境默认</span>
        </div>

        <div class="field-grid">
          <label class="field">
            <span>默认文本模型</span>
            <input
              v-model="defaultModelId"
              list="ai-model-options"
              :disabled="!isAdmin"
              placeholder="例如 deepseek:deepseek-chat"
            />
          </label>
          <label class="field">
            <span>AVG 剧情模型</span>
            <input
              v-model="avgTextModelId"
              list="ai-model-options"
              :disabled="!isAdmin"
              placeholder="留空则跟随默认文本模型"
            />
          </label>
        </div>

        <datalist id="ai-model-options">
          <option v-for="option in modelOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </datalist>
      </section>

      <!-- 提供商配置：每个提供商一张卡片，Key 留空表示不修改。 -->
      <section class="panel" aria-labelledby="provider-title">
        <div class="panel-heading">
          <div>
            <p class="panel-label">提供商</p>
            <h2 id="provider-title">接入配置</h2>
          </div>
          <span class="panel-hint">Key 留空表示保持不变；只有管理员保存后会立即生效</span>
        </div>

        <div class="provider-grid">
          <article v-for="id in PROVIDER_IDS" :key="id" class="provider-card">
            <header class="provider-heading">
              <div>
                <h3>{{ providerSummary(id)?.label || providerFallbackLabel(id) }}</h3>
                <p class="provider-meta">
                  当前 Key：{{ providerSummary(id)?.maskedKey || '未配置' }}
                  · 来源：{{ keySourceLabel(providerSummary(id)?.keySource) }}
                </p>
              </div>
              <span
                class="status"
                :class="providerSummary(id)?.configured ? 'status-active' : 'status-disabled'"
              >
                {{ providerSummary(id)?.configured ? '已配置' : '未配置' }}
              </span>
            </header>

            <div class="provider-fields">
              <label class="field">
                <span>显示名称</span>
                <input v-model="drafts[id].label" :disabled="!isAdmin" placeholder="例如 DeepSeek" />
              </label>
              <label class="field">
                <span>Base URL</span>
                <input
                  v-model="drafts[id].baseUrl"
                  :disabled="!isAdmin"
                  :placeholder="catalogFor(id)?.defaultBaseUrl || '自定义接口需填写完整地址'"
                />
              </label>
              <label class="field">
                <span>默认模型名</span>
                <input
                  v-model="drafts[id].defaultModel"
                  :disabled="!isAdmin"
                  :placeholder="catalogFor(id)?.defaultModel || '例如 gpt-4o-mini'"
                />
              </label>
              <label class="field">
                <span>API Key</span>
                <input
                  v-model="drafts[id].apiKey"
                  type="password"
                  autocomplete="new-password"
                  :disabled="!isAdmin || drafts[id].clearApiKey"
                  :placeholder="providerSummary(id)?.configured ? '留空则保持当前 Key 不变' : '输入新的 API Key'"
                />
              </label>
            </div>

            <p v-if="providerSummary(id)?.models.length" class="model-hint">
              可选模型：{{ providerSummary(id)?.models.join(' / ') }}
            </p>

            <label v-if="isAdmin && providerSummary(id)?.keySource === 'admin'" class="clear-key">
              <input v-model="drafts[id].clearApiKey" type="checkbox" @change="onClearKeyChange(id)" />
              清除管理端保存的 Key（回退到环境变量）
            </label>
            <p v-else-if="providerSummary(id)?.keySource === 'env'" class="env-key-hint">
              Key 当前来自服务器环境变量，无法在后台清除。
            </p>
          </article>
        </div>
      </section>

      <!-- 保存区：原因会写入审计日志，保存后后端会立即清空配置缓存。 -->
      <section v-if="isAdmin" class="save-panel">
        <label class="field reason-field">
          <span>变更原因（可选，写入审计日志）</span>
          <input v-model="reason" maxlength="200" placeholder="例如：切换默认模型到 qwen-max" />
        </label>
        <button class="save-button" type="button" :disabled="saving" @click="saveConfig">
          {{ saving ? '保存中…' : '保存配置' }}
        </button>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { getAdminAiConfig, updateAdminAiConfig } from '@/api/admin'
import type {
  AdminAiConfigResponse,
  AdminAiProviderSummary,
  AiProviderId,
  UpdateAdminAiConfigPayload,
  UpdateAdminAiProviderInput
} from '@/api/admin'
import { user } from '@/stores/userStore'

const PROVIDER_IDS: AiProviderId[] = ['deepseek', 'aliyun', 'google', 'custom']

// 只有 admin 能写；manager 打开页面时展示只读视图。
const isAdmin = computed(() => user.value?.role === 'admin')

const config = ref<AdminAiConfigResponse | null>(null)
const loading = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

// 模型选择使用“提供商:模型名”的格式；初始值用于判断用户是否真的改过。
const defaultModelId = ref('')
const avgTextModelId = ref('')
const initialDefaultModelId = ref('')
const initialAvgModelId = ref('')

// 每个提供商一份可编辑草稿，apiKey 永远从空开始（留空 = 不修改）。
interface ProviderDraft {
  label: string
  baseUrl: string
  defaultModel: string
  apiKey: string
  clearApiKey: boolean
}

const drafts = reactive<Record<AiProviderId, ProviderDraft>>({
  deepseek: { label: '', baseUrl: '', defaultModel: '', apiKey: '', clearApiKey: false },
  aliyun: { label: '', baseUrl: '', defaultModel: '', apiKey: '', clearApiKey: false },
  google: { label: '', baseUrl: '', defaultModel: '', apiKey: '', clearApiKey: false },
  custom: { label: '', baseUrl: '', defaultModel: '', apiKey: '', clearApiKey: false }
})

// 载入时记录一份只读快照，保存时只提交真正发生变化的字段，避免把环境变量值写进数据库。
const initialProviders = ref<Record<AiProviderId, Pick<ProviderDraft, 'label' | 'baseUrl' | 'defaultModel'>>>({
  deepseek: { label: '', baseUrl: '', defaultModel: '' },
  aliyun: { label: '', baseUrl: '', defaultModel: '' },
  google: { label: '', baseUrl: '', defaultModel: '' },
  custom: { label: '', baseUrl: '', defaultModel: '' }
})

const reason = ref('')

// 优先展示后端返回的错误信息；网络错误时使用通用提示。
function errorText(error: unknown): string {
  const responseMessage = (error as { response?: { data?: { message?: string } } })
    .response?.data?.message
  return responseMessage || 'AI 配置操作失败，请稍后重试'
}

function providerSummary(id: AiProviderId): AdminAiProviderSummary | null {
  return config.value?.providers[id] || null
}

function catalogFor(id: AiProviderId) {
  return config.value?.catalog.find(item => item.id === id) || null
}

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

// 勾选“清除 Key”时清空输入框，避免已输入的新 Key 和清除操作同时提交。
function onClearKeyChange(id: AiProviderId) {
  if (drafts[id].clearApiKey) {
    drafts[id].apiKey = ''
  }
}

function selectionText(selection: AdminAiConfigResponse['effectiveDefault']): string {
  if (!selection) return '未生效（缺少可用 Key）'
  return `${selection.provider} / ${selection.modelName}`
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN')
}

// 用目录生成模型候选项，用户也可以直接输入目录之外的自定义模型。
const modelOptions = computed(() => {
  if (!config.value) return []
  const options: Array<{ value: string; label: string }> = []
  for (const provider of config.value.catalog) {
    for (const model of provider.models) {
      options.push({
        value: `${provider.id}:${model}`,
        label: `${provider.label} · ${model}`
      })
    }
  }
  return options
})

// 把接口返回的数据同步到表单和快照。
function applyConfig(next: AdminAiConfigResponse) {
  config.value = next
  defaultModelId.value = next.configuredDefaultModelId || ''
  avgTextModelId.value = next.configuredAvgTextModelId || ''
  initialDefaultModelId.value = defaultModelId.value
  initialAvgModelId.value = avgTextModelId.value

  for (const id of PROVIDER_IDS) {
    const provider = next.providers[id]
    drafts[id].label = provider?.label || ''
    drafts[id].baseUrl = provider?.baseUrl || ''
    drafts[id].defaultModel = provider?.defaultModel || ''
    drafts[id].apiKey = ''
    drafts[id].clearApiKey = false
    initialProviders.value[id] = {
      label: drafts[id].label,
      baseUrl: drafts[id].baseUrl,
      defaultModel: drafts[id].defaultModel
    }
  }
}

async function loadConfig() {
  loading.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    const response = await getAdminAiConfig()
    applyConfig(response.data.data)
  } catch (error) {
    errorMessage.value = errorText(error)
  } finally {
    loading.value = false
  }
}

// 把表单和快照做 diff：只提交用户实际改过的字段。
function buildPayload(): UpdateAdminAiConfigPayload | null {
  const payload: UpdateAdminAiConfigPayload = {}
  let changed = false

  const nextDefault = defaultModelId.value.trim()
  const nextAvg = avgTextModelId.value.trim()
  for (const [label, value] of [['默认文本模型', nextDefault], ['AVG 剧情模型', nextAvg]] as const) {
    if (value && !value.includes(':')) {
      errorMessage.value = `${label}格式应为“提供商:模型名”，例如 deepseek:deepseek-chat`
      return null
    }
  }

  if (nextDefault !== initialDefaultModelId.value) {
    payload.defaultModelId = nextDefault
    changed = true
  }
  if (nextAvg !== initialAvgModelId.value) {
    payload.avgTextModelId = nextAvg
    changed = true
  }

  const providers: Partial<Record<AiProviderId, UpdateAdminAiProviderInput>> = {}
  let providerChanged = false
  for (const id of PROVIDER_IDS) {
    const draft = drafts[id]
    const initial = initialProviders.value[id]
    const change: UpdateAdminAiProviderInput = {}

    if (draft.label !== initial.label) change.label = draft.label
    if (draft.baseUrl !== initial.baseUrl) change.baseUrl = draft.baseUrl
    if (draft.defaultModel !== initial.defaultModel) change.defaultModel = draft.defaultModel
    if (draft.clearApiKey) {
      change.clearApiKey = true
    } else if (draft.apiKey.trim()) {
      change.apiKey = draft.apiKey.trim()
    }

    if (Object.keys(change).length > 0) {
      providers[id] = change
      providerChanged = true
    }
  }
  if (providerChanged) payload.providers = providers

  if (!changed && !providerChanged) {
    errorMessage.value = '没有检测到需要保存的修改'
    return null
  }
  if (reason.value.trim()) payload.reason = reason.value.trim()
  return payload
}

async function saveConfig() {
  if (!isAdmin.value) return
  errorMessage.value = ''
  successMessage.value = ''

  const payload = buildPayload()
  if (!payload) return
  if (!window.confirm('确定保存 AI 配置吗？保存后会立即生效。')) return

  saving.value = true
  try {
    const response = await updateAdminAiConfig(payload)
    applyConfig(response.data.data)
    reason.value = ''
    successMessage.value = 'AI 配置已保存并立即生效'
  } catch (error) {
    errorMessage.value = errorText(error)
  } finally {
    saving.value = false
  }
}

onMounted(loadConfig)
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
  flex-wrap: wrap;
  gap: 10px;
}

.eyebrow,
.panel-label {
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
.save-button {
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
.save-button:hover:not(:disabled) {
  background: #eaf3ed;
}

.save-button {
  border-color: #29896c;
  background: #205e4d;
  color: #fff;
}

.save-button:hover:not(:disabled) {
  background: #1a4d3f;
}

.save-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.readonly-banner {
  margin: 20px 0 0;
  padding: 12px 14px;
  border: 1px solid #e5d4ce;
  border-radius: 8px;
  background: #fffaf8;
  color: #a05a44;
  font-size: 14px;
}

.error-message {
  margin: 18px 0 0;
  color: #ad493b;
  font-size: 14px;
}

.success-message {
  margin: 18px 0 0;
  color: #287451;
  font-size: 14px;
}

.loading-message {
  margin: 28px 0;
  color: #64776e;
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

.panel {
  margin-top: 28px;
  padding: 20px;
  border: 1px solid #dce6df;
  border-radius: 8px;
  background: #fff;
}

.panel-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 16px;
}

.panel-heading h2 {
  margin: 6px 0 0;
  font-size: 20px;
}

.panel-hint,
.updated-meta {
  color: #78877f;
  font-size: 12px;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}

.summary-grid div {
  padding: 12px 14px;
  border: 1px solid #edf1ee;
  border-radius: 6px;
  background: #f9fbf8;
}

.summary-grid dt {
  color: #64776e;
  font-size: 12px;
  font-weight: 700;
}

.summary-grid dd {
  margin: 6px 0 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.field {
  display: grid;
  gap: 6px;
  color: #64776e;
  font-size: 13px;
  font-weight: 700;
}

.field input {
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid #cbd9d1;
  border-radius: 6px;
  background: #fff;
  color: #20312c;
  font: inherit;
}

.field input:disabled {
  background: #f4f6f4;
  color: #8b978f;
}

.provider-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.provider-card {
  padding: 16px;
  border: 1px solid #dce6df;
  border-radius: 8px;
  background: #fff;
}

.provider-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 14px;
}

.provider-heading h3 {
  margin: 0;
  font-size: 16px;
}

.provider-meta {
  margin: 6px 0 0;
  color: #78877f;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.provider-fields {
  display: grid;
  gap: 10px;
}

.model-hint,
.env-key-hint {
  margin: 12px 0 0;
  color: #78877f;
  font-size: 12px;
  line-height: 1.5;
}

.clear-key {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  color: #ad493b;
  font-size: 13px;
}

.status {
  flex: 0 0 auto;
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.status-active {
  background: #e6f4eb;
  color: #287451;
}

.status-disabled {
  background: #fff0ed;
  color: #ad493b;
}

.save-panel {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  margin-top: 24px;
  padding: 16px 20px;
  border: 1px solid #dce6df;
  border-radius: 8px;
  background: #fff;
}

.reason-field {
  flex: 1;
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .provider-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .admin-page {
    width: min(100% - 28px, 560px);
    padding-top: 30px;
  }

  .admin-heading,
  .panel-heading,
  .save-panel,
  .field-grid {
    align-items: stretch;
    flex-direction: column;
  }

  .panel-heading {
    display: block;
  }

  .summary-grid {
    grid-template-columns: 1fr;
  }

  .heading-actions {
    justify-content: flex-start;
  }
}
</style>
