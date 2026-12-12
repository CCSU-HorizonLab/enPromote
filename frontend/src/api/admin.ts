import request from '@/utils/request'

export type AdminUserStatus = 'active' | 'disabled' | 'pending'
export type AdminUserRole = 'user' | 'admin' | 'manager'

export interface UserChapterProgress {
  level: number
  score: number
  completedWords: number
  wordP?: boolean
  spellP?: boolean
  listenP?: boolean
  customsP?: boolean
  coverP?: boolean
  avgStars?: number
  avgScore?: number
  avgPrestigeTier?: string
  avgCompletedAt?: string | null
  privilegeExempted?: boolean
}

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
  chapters?: Record<string, UserChapterProgress>
}

// 管理概况接口返回的平台账号、学习与 CMS 内容统计。
export interface AdminOverview {
  date: string
  totalUsers: number
  activeAccounts: number
  newUsersToday: number
  todayLearners: number
  todayLearnedWords: number
  totalLearnedWords: number
  publishedChapters?: number
  totalWords?: number
  publishedScenarios?: number
}

export interface CreateAdminUserPayload {
  username: string
  password: string
  role: AdminUserRole
  status: AdminUserStatus
  email?: string
  phone?: string
  currentChapter?: string
  isVerified?: boolean
  reason?: string
}

export interface UpdateAdminUserPayload {
  email?: string
  phone?: string
  role?: AdminUserRole
  status?: AdminUserStatus
  isVerified?: boolean
  currentChapter?: string
  newPassword?: string
  resetChapterId?: string
  privilegeChapterId?: string
  privilegeExempted?: boolean
  reason?: string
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

export function getAdminOverview() {
  return request.get<ApiEnvelope<AdminOverview>>('/admin/stats')
}

export function getAdminUsers(params: {
  search?: string
  role?: string
  status?: string
  page: number
  pageSize: number
}) {
  return request.get<ApiEnvelope<AdminUser[]>>('/admin/users', { params })
}

export function getAdminUser(userId: string) {
  return request.get<ApiEnvelope<AdminUser>>(`/admin/users/${encodeURIComponent(userId)}`)
}

export function createAdminUser(payload: CreateAdminUserPayload) {
  return request.post<ApiEnvelope<AdminUser>>('/admin/users', payload)
}

export function updateAdminUser(userId: string, payload: UpdateAdminUserPayload) {
  return request.put<ApiEnvelope<AdminUser>>(`/admin/users/${encodeURIComponent(userId)}`, payload)
}

export function setAdminUserStatus(userId: string, status: 'active' | 'disabled', reason = '') {
  return request.patch<ApiEnvelope<AdminUser>>(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    { status, reason }
  )
}

export function deleteAdminUser(userId: string, reason = '') {
  return request.delete<ApiEnvelope<{ _id: string; username: string }>>(
    `/admin/users/${encodeURIComponent(userId)}`,
    { data: { reason } }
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

export function getAdminAiConfig() {
  return request.get<ApiEnvelope<AdminAiConfigResponse>>('/admin/ai-config')
}

export function updateAdminAiConfig(payload: UpdateAdminAiConfigPayload) {
  return request.put<ApiEnvelope<AdminAiConfigResponse>>('/admin/ai-config', payload)
}
