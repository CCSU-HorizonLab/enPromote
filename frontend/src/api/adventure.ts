import request from '@/utils/request'

export type AdventureLevelKey = 'wordP' | 'spellP' | 'listenP' | 'customsP' | 'coverP'

export interface AdventureItemResultPayload {
  word?: string
  questionId?: string
  status?: string
  isCorrect?: boolean
  selectedAnswer?: string
  correctAnswer?: string
}

export interface SaveAdventureAttemptPayload {
  chapter: string
  levelKey: AdventureLevelKey
  totalCount?: number
  correctCount?: number
  vagueCount?: number
  unknownCount?: number
  accuracy?: number
  durationSeconds?: number
  itemResults?: AdventureItemResultPayload[]
  relatedSessionId?: string
}

export function saveAdventureAttempt(payload: SaveAdventureAttemptPayload) {
  return request.post('/adventure/attempts', payload)
}

export function getAdventureAttempts(params?: {
  chapter?: string
  levelKey?: AdventureLevelKey
  page?: number
  limit?: number
}) {
  return request.get('/adventure/attempts', { params })
}

export function getChapterWordAssessments(chapter: string) {
  return request.get<{
    code: number
    message: string
    data: {
      chapter: string
      assessments: Record<string, string>
      attemptId: string | null
      completedAt: string | null
    }
  }>(`/adventure/assessments/${encodeURIComponent(chapter)}`)
}
