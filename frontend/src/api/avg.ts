import request from '@/utils/request'

export interface AvgHistorySessionSummary {
  _id: string
  sessionKey: string
  chapter: string
  scenarioId: string
  npcId: string
  runMode: 'standard' | 'ng_plus'
  status: 'active' | 'completed' | 'abandoned'
  round: number
  allWeaponsHit: string[]
  factsVerified: string[]
  settlement?: {
    finalScore: number
    stars: number
    outcome: string
    prestigeTier: string
    prestigeLabel: string
    privilegeUnlocked: boolean
    title: string
    oneKeyTakeaway?: {
      nativeSentence: string
      usageNote: string
    }
  } | null
  syncedWords?: string[]
  aiModelId?: string
  startedAt: string
  completedAt?: string | null
  createdAt: string
}

export interface AvgHistoryListResponse {
  success: boolean
  data: {
    sessions: AvgHistorySessionSummary[]
    stats: {
      totalRuns: number
      completedRuns: number
      bestScore: number
      bestStars: number
      blackGoldCount: number
    }
    pagination: {
      page: number
      limit: number
      total: number
      totalPages: number
    }
  }
}

export function getAvgRoleplayHistory(params?: {
  chapter?: string
  status?: 'active' | 'completed' | 'abandoned'
  page?: number
  limit?: number
}) {
  return request.get<AvgHistoryListResponse>('/avg-test/history', { params })
}

export function getAvgRoleplayDetail(id: string) {
  return request.get(`/avg-test/history/${encodeURIComponent(id)}`)
}
