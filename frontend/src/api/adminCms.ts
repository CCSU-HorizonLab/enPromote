import request from '@/utils/request'

export type CmsCategory = 'travel' | 'food' | 'work' | 'life'
export type CmsPublishStatus = 'published' | 'draft'

export interface CmsChapter {
  _id?: string
  chapterId: string
  name: string
  shortName: string
  category: CmsCategory
  categoryLabel: string
  scenario: string
  scenarioLabel: string
  description: string
  storyTitle: string
  avgScenarioId: string
  bossName: string
  bossRole: string
  bossAvatar: string
  color: string
  previewVocabulary: string[]
  aiPrompt: string
  sortOrder: number
  status: CmsPublishStatus
  wordCount?: number
  updatedByUsername?: string
  updatedAt?: string
}

export interface CmsWordItem {
  _id: string
  word: string
  chineseMeaning: string
  phonetic: string
  partOfSpeech: string
  example: string
  combatRole: string
  chapter: string
  scenario: string
  sortOrder: number
  source: string
  createTime?: string
}

export interface CmsWordPayload {
  word: string
  chineseMeaning: string
  phonetic?: string
  partOfSpeech?: string
  example?: string
  combatRole?: string
  chapter: string
  scenario?: string
  sortOrder?: number
  source?: string
}

export interface CmsNpc {
  _id?: string
  npcId: string
  name: string
  title: string
  age: number
  ttsVoice: string
  persona: string
  tonePreference: string
  tabooTone: string
  avatarEmoji: string
  avatarAssets?: Record<string, string>
  status: 'active' | 'disabled'
  updatedByUsername?: string
  updatedAt?: string
}

export interface CmsScenarioWeapon {
  id: string
  word: string
  pos?: string
  phonetic?: string
  meaning: string
  combatRole?: string
  hint?: string
  example?: string
}

export interface CmsScenarioRound {
  round: number
  stageTitle: string
  npcMoodTarget: string
  recommendedWeapons: string[]
  npcPromptHint: string
  playerStrategyTip: string
}

export interface CmsScenarioTwist {
  id?: string
  triggerRound: number
  eventTitle: string
  eventDescription: string
  extraConstraint?: string
}

export interface CmsScenarioEnding {
  title: string
  minTrust: number
  minTurns?: number
  description: string
}

export interface CmsScenario {
  _id?: string
  scenarioId: string
  title: string
  chapter: string
  npcId: string
  sceneVisual: {
    backdrop?: string
    ambientTag?: string
    locationBadge?: string
    bgGradient?: string
  }
  dramaticContext: {
    crisis?: string
    stakes?: string
    timePressure?: string
  }
  openingLine: string
  objectiveDescription: string
  inventoryWeapons: CmsScenarioWeapon[]
  tacticalRounds: CmsScenarioRound[]
  smartSnapMatrix: Record<string, unknown>
  ngPlusTwists: CmsScenarioTwist[]
  climaxThresholdRound: number
  endings: {
    perfect?: CmsScenarioEnding
    standard?: CmsScenarioEnding
    failed?: CmsScenarioEnding
  }
  status: CmsPublishStatus
  updatedByUsername?: string
  updatedAt?: string
}

// 1. 章节 CMS
export function getCmsChapters() {
  return request.get('/admin/cms/chapters')
}

export function createCmsChapter(payload: Partial<CmsChapter> & { reason?: string }) {
  return request.post('/admin/cms/chapters', payload)
}

export function updateCmsChapter(chapterId: string, payload: Partial<CmsChapter> & { reason?: string }) {
  return request.put(`/admin/cms/chapters/${encodeURIComponent(chapterId)}`, payload)
}

export function deleteCmsChapter(chapterId: string, reason = '') {
  return request.delete(`/admin/cms/chapters/${encodeURIComponent(chapterId)}`, { data: { reason } })
}

// 2. 词库 CMS
export function getCmsWords(params: {
  page: number
  pageSize: number
  chapter?: string
  source?: string
  search?: string
}) {
  return request.get('/admin/cms/words', { params })
}

export function createCmsWord(payload: CmsWordPayload) {
  return request.post('/admin/cms/words', payload)
}

export function importCmsWords(payload: {
  chapter: string
  scenario?: string
  items: Array<Partial<CmsWordPayload>>
}) {
  return request.post('/admin/cms/words/import', payload)
}

export function updateCmsWord(wordId: string, payload: Partial<CmsWordPayload>) {
  return request.put(`/admin/cms/words/${encodeURIComponent(wordId)}`, payload)
}

export function deleteCmsWord(wordId: string) {
  return request.delete(`/admin/cms/words/${encodeURIComponent(wordId)}`)
}

// 3. 剧本 CMS
export function getCmsScenarios() {
  return request.get('/admin/cms/scenarios')
}

export function createCmsScenario(payload: Partial<CmsScenario> & { reason?: string }) {
  return request.post('/admin/cms/scenarios', payload)
}

export function updateCmsScenario(scenarioId: string, payload: Partial<CmsScenario> & { reason?: string }) {
  return request.put(`/admin/cms/scenarios/${encodeURIComponent(scenarioId)}`, payload)
}

export function deleteCmsScenario(scenarioId: string) {
  return request.delete(`/admin/cms/scenarios/${encodeURIComponent(scenarioId)}`)
}

// 4. NPC 档案 CMS
export function getCmsNpcs() {
  return request.get('/admin/cms/npcs')
}

export function createCmsNpc(payload: Partial<CmsNpc>) {
  return request.post('/admin/cms/npcs', payload)
}

export function updateCmsNpc(npcId: string, payload: Partial<CmsNpc>) {
  return request.put(`/admin/cms/npcs/${encodeURIComponent(npcId)}`, payload)
}

export function deleteCmsNpc(npcId: string) {
  return request.delete(`/admin/cms/npcs/${encodeURIComponent(npcId)}`)
}
