import request from '@/utils/request'

export interface AvgHistoryTurn {
  round: number
  role: 'user' | 'assistant'
  content: string
  inputMode?: 'voice' | 'typing' | 'cards'
  isVoiceInput?: boolean
  emotion?: 'neutral' | 'skeptical' | 'annoyed' | 'pleased' | string
  evaluation?: {
    toneScore?: number | null
    toneFeedback?: string
    dynamicTag?: string
    antiOtkTriggered?: boolean
    twistAddressed?: boolean
    weaponsHitInTurn?: string[]
  }
  createdAt?: string
}

export interface AvgScoreBreakdown {
  factClarityScore?: number
  pragmaticStanceScore?: number
  domainChunksScore?: number
  targetChunksScore?: number
  toneScore?: number
  deductions?: number
  roteMemorizationPenalty?: number
  cluePeekPenalty?: number
  scaffoldCapTriggered?: boolean
}

export interface AvgSettlement {
  finalScore: number
  stars: number
  outcome: string
  runMode?: 'standard' | 'ng_plus'
  prestigeTier: string
  prestigeLabel: string
  prestigeReason?: string
  privilegeUnlocked?: boolean | { unlocked?: boolean; badge?: string; description?: string } | null
  twistAddressed?: boolean
  subtitleRevealedCount?: number
  cluePeekCount?: number
  usedCardsMode?: boolean
  usedFullScaffold?: boolean
  scaffoldCapTriggered?: boolean
  title: string
  storyText?: string
  scoreBreakdown?: AvgScoreBreakdown
  npcFinalReply?: string
  npcFinalEmotion?: string
  oneKeyTakeaway?: {
    nativeSentence?: string
    english?: string
    usageNote?: string
  }
}

export interface AvgHistorySessionSummary {
  _id: string
  sessionKey: string
  chapter: string
  scenarioId: string
  scenarioTitle?: string
  sceneName?: string
  npcId: string
  npcName?: string
  npcTitle?: string
  runMode: 'standard' | 'ng_plus'
  status: 'active' | 'completed' | 'abandoned'
  round: number
  activeTwist?: {
    twistId?: string
    title?: string
    phoneContextHint?: string
    twistKeywords?: string[]
  } | null
  usedCardsMode?: boolean
  usedFullScaffold?: boolean
  cluePeekCount?: number
  subtitleRevealedCount?: number
  allWeaponsHit: string[]
  factsVerified: string[]
  settlement?: AvgSettlement | null
  syncedWords?: string[]
  aiModelId?: string
  startedAt: string
  completedAt?: string | null
  createdAt: string
}

export interface AvgHistoryDetail extends AvgHistorySessionSummary {
  openingLine?: string
  ttsVoice?: string
  twistAddressed?: boolean
  penaltyPoints?: number
  toneScores?: number[]
  history: AvgHistoryTurn[]
}

export interface AvgHistoryStats {
  totalRuns: number
  completedRuns: number
  bestScore: number
  bestStars: number
  blackGoldCount: number
}

export interface AvgHistoryListResponse {
  success: boolean
  data: {
    sessions: AvgHistorySessionSummary[]
    stats: AvgHistoryStats
    pagination: {
      page: number
      limit: number
      total: number
      totalPages: number
    }
  }
}

export interface AvgHistoryDetailResponse {
  success: boolean
  data: AvgHistoryDetail
}

export function getAvgRoleplayHistory(params?: {
  chapter?: string
  status?: 'active' | 'completed' | 'abandoned'
  runMode?: 'standard' | 'ng_plus'
  page?: number
  limit?: number
}) {
  return request.get<AvgHistoryListResponse>('/avg-test/history', { params })
}

export function getAvgRoleplayDetail(id: string) {
  return request.get<AvgHistoryDetailResponse>(`/avg-test/history/${encodeURIComponent(id)}`)
}

export function syncAvgRoleplayWords(payload: {
  sessionKey?: string
  chapter?: string
  takeaway?: string
  words?: string[]
}) {
  return request.post('/avg-test/sync-words', payload)
}
