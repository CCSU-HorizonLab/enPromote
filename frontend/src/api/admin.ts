import request from '@/utils/request'

export type AdminUserStatus = 'active' | 'disabled' | 'pending'
export type AdminUserRole = 'user' | 'admin' | 'manager'

export interface AdminUser {
  _id: string
  username: string
  email?: string
  phone?: string
  role: AdminUserRole
  status: AdminUserStatus
  avatar?: string
  isVerified?: boolean
  createdAt?: string
  createTime?: string
  updatedAt?: string
  totalWords?: number
  currentChapter?: string
  cet4?: {
    learnedWords?: number
    todayStudiedWords?: number
    streakDays?: number
    lastStudyTime?: string
  }
  chapters?: Record<string, {
    level: number
    score: number
    completedWords: number
  }>
}

// 管理概况接口返回的平台账号和学习统计。
export interface AdminOverview {
  date: string
  totalUsers: number
  activeAccounts: number
  newUsersToday: number
  todayLearners: number
  todayLearnedWords: number
  totalLearnedWords: number
}

interface ApiEnvelope<T> {
  success: boolean
  message: string
  data: T
  pagination?: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

// 获取后台首页概览数据；接口会在服务端确认当前用户拥有后台权限。
export function getAdminOverview() {
  return request.get<ApiEnvelope<AdminOverview>>('/admin/stats')
}

// request 拦截器会把后端 data.items 规范为 data 数组，并保留 pagination。
export function getAdminUsers(params: { search: string; page: number; pageSize: number }) {
  return request.get<ApiEnvelope<AdminUser[]>>('/admin/users', { params })
}

// 对路径参数编码，避免 ID 中的特殊字符被解释成 URL 结构。
export function getAdminUser(userId: string) {
  return request.get<ApiEnvelope<AdminUser>>(`/admin/users/${encodeURIComponent(userId)}`)
}

// 状态接口只接受启用/禁用；管理员角色不能从这个 API 修改。
// reason 会写入审计日志，便于事后追溯。
export function setAdminUserStatus(userId: string, status: 'active' | 'disabled', reason = '') {
  return request.patch<ApiEnvelope<AdminUser>>(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    { status, reason }
  )
}

export type AiProviderId = 'deepseek' | 'aliyun' | 'google' | 'custom'

export interface AdminAiProviderSummary {
  id: AiProviderId
  label: string
  baseUrl: string
  defaultModel: string
  configured: boolean
  keySource: 'admin' | 'env' | 'none'
  maskedKey: string
  models: string[]
}

export interface AdminAiModelSelection {
  modelId: string
  provider: AiProviderId
  modelName: string
}

export interface AdminAiConfigResponse {
  configuredDefaultModelId: string
  configuredAvgTextModelId: string
  effectiveDefault: AdminAiModelSelection | null
  effectiveAvg: AdminAiModelSelection | null
  envDefaultModel: string
  proxyUrl: string
  providers: Record<AiProviderId, AdminAiProviderSummary>
  catalog: Array<{
    id: AiProviderId
    label: string
    defaultBaseUrl: string
    defaultModel: string
    models: string[]
  }>
  updatedByUsername: string
  updatedAt: string | null
}

export interface UpdateAdminAiProviderInput {
  label?: string
  baseUrl?: string
  defaultModel?: string
  apiKey?: string
  clearApiKey?: boolean
}

export interface UpdateAdminAiConfigPayload {
  defaultModelId?: string
  avgTextModelId?: string
  providers?: Partial<Record<AiProviderId, UpdateAdminAiProviderInput>>
  reason?: string
}

// 预留给管理后台的统一 AI 模型与接口配置接口（普通用户端不暴露选模型入口）
export function getAdminAiConfig() {
  return request.get<ApiEnvelope<AdminAiConfigResponse>>('/admin/ai-config')
}

export function updateAdminAiConfig(payload: UpdateAdminAiConfigPayload) {
  return request.put<ApiEnvelope<AdminAiConfigResponse>>('/admin/ai-config', payload)
}