import request from '@/utils/request'

export interface PublicChapterItem {
  chapterId: string
  name: string
  shortName: string
  category: 'travel' | 'food' | 'work' | 'life'
  categoryLabel: string
  scenario: string
  scenarioLabel: string
  description: string
  storyTitle: string
  avgScenarioId?: string
  bossName?: string
  bossRole?: string
  bossAvatar?: string
  color?: string
  previewVocabulary?: string[]
  wordCount?: number
  sortOrder?: number
}

export function getPublishedChapters() {
  return request.get('/chapters')
}
