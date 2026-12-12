<template>
  <AdminLayout title="词库内容管理" subtitle="统一维护章节核心词汇、音标、词性、战局定位与场景例句，支持单条维护与批量导入">
    <template #actions>
      <button v-if="isAdmin" type="button" class="cms-btn" @click="openImportModal">
        批量导入词汇
      </button>
      <button v-if="isAdmin" type="button" class="cms-btn cms-btn-primary" @click="openCreateModal">
        + 新增单词
      </button>
    </template>

    <div v-if="feedbackMessage" class="cms-alert cms-alert-success">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="feedbackMessage = ''">关闭</button>
    </div>

    <div v-if="errorMessage" class="cms-alert cms-alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="loadWords">重试</button>
    </div>

    <section class="cms-panel">
      <div class="cms-panel-body">
        <form class="cms-toolbar" @submit.prevent="applyFilters">
          <div class="cms-filters">
            <input
              v-model="searchDraft"
              type="search"
              class="cms-input"
              style="min-width: 220px; flex: 1; max-width: 300px"
              placeholder="搜索英文单词 / 中文释义 / 场景"
            />
            <select v-model="chapterDraft" class="cms-select" aria-label="按章节筛选">
              <option value="">全部章节</option>
              <option v-for="ch in chapters" :key="ch.chapterId" :value="ch.chapterId">
                {{ ch.chapterId }} - {{ ch.name }}
              </option>
            </select>
            <select v-model="sourceDraft" class="cms-select" aria-label="按来源筛选">
              <option value="">全部来源</option>
              <option value="scene_bank">场景主线词库 (scene_bank)</option>
              <option value="manual">人工录入 (manual)</option>
              <option value="cet4_import">CET4 导入 (cet4_import)</option>
            </select>
            <button type="submit" class="cms-btn cms-btn-primary" :disabled="loading">筛选</button>
            <button type="button" class="cms-btn" :disabled="loading" @click="resetFilters">重置</button>
          </div>
        </form>

        <div class="cms-table-wrap">
          <table class="cms-table">
            <thead>
              <tr>
                <th>排序</th>
                <th>单词 / 音标</th>
                <th>词性与中文释义</th>
                <th>战局定位</th>
                <th>章节 / 场景</th>
                <th>例句</th>
                <th>来源</th>
                <th v-if="isAdmin">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading">
                <td :colspan="isAdmin ? 8 : 7" class="cms-empty">正在加载词库…</td>
              </tr>
              <tr v-else-if="words.length === 0">
                <td :colspan="isAdmin ? 8 : 7" class="cms-empty">暂无匹配的词条</td>
              </tr>
              <tr v-for="item in words" v-else :key="item._id">
                <td>{{ item.sortOrder ?? 0 }}</td>
                <td>
                  <div class="word-main">
                    <strong>{{ item.word }}</strong>
                    <small v-if="item.phonetic">{{ item.phonetic }}</small>
                  </div>
                </td>
                <td>
                  <div class="word-meaning">
                    <span v-if="item.partOfSpeech" class="cms-badge cms-badge-slate">{{ item.partOfSpeech }}</span>
                    <span>{{ item.chineseMeaning || '—' }}</span>
                  </div>
                </td>
                <td>
                  <span class="cms-badge cms-badge-blue">{{ item.combatRole || 'domain_chunk' }}</span>
                </td>
                <td>
                  <div class="word-main">
                    <strong>{{ item.chapter }}</strong>
                    <small>{{ item.scenario || '—' }}</small>
                  </div>
                </td>
                <td class="example-cell">{{ item.example || '—' }}</td>
                <td>
                  <span class="cms-badge cms-badge-slate">{{ item.source || 'scene_bank' }}</span>
                </td>
                <td v-if="isAdmin">
                  <div class="cms-actions-cell">
                    <button type="button" class="cms-btn cms-btn-sm" @click="openEditModal(item)">编辑</button>
                    <button type="button" class="cms-btn cms-btn-sm cms-btn-danger" @click="removeWord(item)">删除</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer class="cms-pagination">
          <span>共 {{ pagination.total }} 个词条 · 第 {{ pagination.page }} / {{ Math.max(pagination.totalPages, 1) }} 页</span>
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

    <!-- 新增 / 编辑单词弹窗 -->
    <div v-if="wordModalOpen" class="cms-modal-backdrop" @click.self="wordModalOpen = false">
      <form class="cms-modal" @submit.prevent="submitWord">
        <div class="cms-modal-header">
          <h3>{{ wordModalMode === 'create' ? '新增词汇条目' : `编辑单词：${wordForm.word}` }}</h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="wordModalOpen = false">关闭</button>
        </div>
        <div class="cms-modal-body">
          <div v-if="modalError" class="cms-alert cms-alert-error">{{ modalError }}</div>
          <div class="cms-form-grid">
            <div class="cms-form-field">
              <label>英文单词 / 短语 *</label>
              <input v-model="wordForm.word" class="cms-input" required placeholder="如 reservation" />
            </div>
            <div class="cms-form-field">
              <label>音标</label>
              <input v-model="wordForm.phonetic" class="cms-input" placeholder="如 /ˌrezərˈveɪʃn/" />
            </div>
            <div class="cms-form-field">
              <label>所属章节 *</label>
              <select v-model="wordForm.chapter" class="cms-select">
                <option v-for="ch in chapters" :key="ch.chapterId" :value="ch.chapterId">
                  {{ ch.chapterId }} - {{ ch.name }}
                </option>
              </select>
            </div>
            <div class="cms-form-field">
              <label>场景标识</label>
              <input v-model="wordForm.scenario" class="cms-input" placeholder="如 hotel, airport" />
            </div>
            <div class="cms-form-field">
              <label>词性</label>
              <input v-model="wordForm.partOfSpeech" class="cms-input" placeholder="noun / verb / adj / phrase" />
            </div>
            <div class="cms-form-field">
              <label>中文释义 *</label>
              <input v-model="wordForm.chineseMeaning" class="cms-input" required placeholder="如：预订；保留" />
            </div>
            <div class="cms-form-field">
              <label>战局定位 (combatRole)</label>
              <select v-model="wordForm.combatRole" class="cms-select">
                <option value="domain_chunk">场景核心词 (domain_chunk)</option>
                <option value="opener">破冰切入 (opener)</option>
                <option value="softener">礼貌缓冲 (softener)</option>
                <option value="negotiation">博弈谈判 (negotiation)</option>
                <option value="closer">收尾定音 (closer)</option>
              </select>
            </div>
            <div class="cms-form-field">
              <label>排序与来源</label>
              <div style="display: flex; gap: 8px">
                <input v-model.number="wordForm.sortOrder" type="number" class="cms-input" style="width: 90px" />
                <select v-model="wordForm.source" class="cms-select" style="flex: 1">
                  <option value="scene_bank">scene_bank</option>
                  <option value="manual">manual</option>
                  <option value="cet4_import">cet4_import</option>
                </select>
              </div>
            </div>
            <div class="cms-form-field full">
              <label>地道场景例句</label>
              <textarea
                v-model="wordForm.example"
                rows="3"
                class="cms-textarea"
                placeholder="例如：Here is my booking confirmation number for your verification."
              />
            </div>
          </div>
        </div>
        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="wordModalOpen = false">取消</button>
          <button type="submit" class="cms-btn cms-btn-primary" :disabled="submitting">
            {{ submitting ? '保存中…' : '保存词条' }}
          </button>
        </div>
      </form>
    </div>

    <!-- 批量导入弹窗 -->
    <div v-if="importModalOpen" class="cms-modal-backdrop" @click.self="importModalOpen = false">
      <form class="cms-modal cms-modal-lg" @submit.prevent="submitImport">
        <div class="cms-modal-header">
          <h3>批量导入章节词汇</h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="importModalOpen = false">关闭</button>
        </div>
        <div class="cms-modal-body">
          <div v-if="modalError" class="cms-alert cms-alert-error">{{ modalError }}</div>
          <div class="cms-form-grid" style="margin-bottom: 12px">
            <div class="cms-form-field">
              <label>目标章节 *</label>
              <select v-model="importForm.chapter" class="cms-select">
                <option v-for="ch in chapters" :key="ch.chapterId" :value="ch.chapterId">
                  {{ ch.chapterId }} - {{ ch.name }}
                </option>
              </select>
            </div>
            <div class="cms-form-field">
              <label>默认场景标识</label>
              <input v-model="importForm.scenario" class="cms-input" placeholder="如 hotel / airport" />
            </div>
          </div>
          <div class="cms-form-field full">
            <label>词汇数据（支持 JSON 数组，或每行一条 `单词 | 音标 | 中文释义 | 例句 | 词性`）</label>
            <textarea
              v-model="importForm.rawText"
              rows="10"
              class="cms-textarea"
              style="font-family: ui-monospace, monospace"
              placeholder="示例格式 1（逐行）：
itinerary | /aɪˈtɪnəreri/ | 行程单 | Could you double-check my itinerary? | noun
boarding pass | /ˈbɔːrdɪŋ pæs/ | 登机牌 | Please have your boarding pass ready. | phrase

示例格式 2（JSON 数组）：
[{&quot;word&quot;: &quot;voucher&quot;, &quot;phonetic&quot;: &quot;/ˈvaʊtʃər/&quot;, &quot;chineseMeaning&quot;: &quot;代金券&quot;, &quot;example&quot;: &quot;I have a hotel voucher.&quot;}]"
            />
          </div>
        </div>
        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="importModalOpen = false">取消</button>
          <button type="submit" class="cms-btn cms-btn-primary" :disabled="submitting">
            {{ submitting ? '导入中…' : '开始批量导入' }}
          </button>
        </div>
      </form>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import {
  createCmsWord,
  deleteCmsWord,
  getCmsChapters,
  getCmsWords,
  importCmsWords,
  updateCmsWord
} from '@/api/adminCms'
import type { CmsChapter, CmsWordItem, CmsWordPayload } from '@/api/adminCms'
import { user } from '@/stores/userStore'
import { extractArrayData, extractPagedData, getApiErrorMessage } from '@/utils/adminHelpers'

const route = useRoute()
const isAdmin = computed(() => user.value?.role === 'admin')
const pageSize = 20

const chapters = ref<CmsChapter[]>([])
const words = ref<CmsWordItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const feedbackMessage = ref('')

const searchDraft = ref('')
const chapterDraft = ref(typeof route.query.chapter === 'string' ? route.query.chapter.toUpperCase() : '')
const sourceDraft = ref('')
const searchApplied = ref('')
const chapterApplied = ref(chapterDraft.value)
const sourceApplied = ref('')
const pagination = ref({ page: 1, pageSize, total: 0, totalPages: 0 })

const wordModalOpen = ref(false)
const wordModalMode = ref<'create' | 'edit'>('create')
const editingWordId = ref('')
const modalError = ref('')
const submitting = ref(false)

const wordForm = ref<CmsWordPayload>({
  word: '',
  chineseMeaning: '',
  phonetic: '',
  partOfSpeech: 'noun',
  example: '',
  combatRole: 'domain_chunk',
  chapter: chapterDraft.value || 'A',
  scenario: 'hotel',
  sortOrder: 0,
  source: 'scene_bank'
})

const importModalOpen = ref(false)
const importForm = ref({
  chapter: chapterDraft.value || 'A',
  scenario: 'hotel',
  rawText: ''
})

async function loadChapters() {
  try {
    const res = await getCmsChapters()
    chapters.value = extractArrayData<CmsChapter>(res.data)
  } catch {
    chapters.value = []
  }
}

async function loadWords() {
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await getCmsWords({
      page: pagination.value.page,
      pageSize,
      chapter: chapterApplied.value || undefined,
      source: sourceApplied.value || undefined,
      search: searchApplied.value || undefined
    })
    const parsed = extractPagedData<CmsWordItem>(res.data, pageSize)
    words.value = parsed.items
    pagination.value = parsed.pagination
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '加载词库失败')
  } finally {
    loading.value = false
  }
}

function applyFilters() {
  searchApplied.value = searchDraft.value.trim()
  chapterApplied.value = chapterDraft.value
  sourceApplied.value = sourceDraft.value
  pagination.value.page = 1
  loadWords()
}

function resetFilters() {
  searchDraft.value = ''
  chapterDraft.value = ''
  sourceDraft.value = ''
  applyFilters()
}

function changePage(offset: number) {
  pagination.value.page += offset
  loadWords()
}

function inferScenarioForChapter(chapterId: string) {
  const found = chapters.value.find(c => c.chapterId === chapterId)
  return found?.scenario || chapterId.toLowerCase()
}

function openCreateModal() {
  wordModalMode.value = 'create'
  editingWordId.value = ''
  modalError.value = ''
  const defaultChapter = chapterApplied.value || chapters.value[0]?.chapterId || 'A'
  wordForm.value = {
    word: '',
    chineseMeaning: '',
    phonetic: '',
    partOfSpeech: 'noun',
    example: '',
    combatRole: 'domain_chunk',
    chapter: defaultChapter,
    scenario: inferScenarioForChapter(defaultChapter),
    sortOrder: pagination.value.total + 1,
    source: 'scene_bank'
  }
  wordModalOpen.value = true
}

function openEditModal(item: CmsWordItem) {
  wordModalMode.value = 'edit'
  editingWordId.value = item._id
  modalError.value = ''
  wordForm.value = {
    word: item.word,
    chineseMeaning: item.chineseMeaning || '',
    phonetic: item.phonetic || '',
    partOfSpeech: item.partOfSpeech || 'noun',
    example: item.example || '',
    combatRole: item.combatRole || 'domain_chunk',
    chapter: item.chapter || 'A',
    scenario: item.scenario || 'hotel',
    sortOrder: item.sortOrder ?? 0,
    source: item.source || 'scene_bank'
  }
  wordModalOpen.value = true
}

async function submitWord() {
  submitting.value = true
  modalError.value = ''
  try {
    if (wordModalMode.value === 'create') {
      await createCmsWord(wordForm.value)
      feedbackMessage.value = `单词 "${wordForm.value.word.trim()}" 已入库`
    } else {
      await updateCmsWord(editingWordId.value, wordForm.value)
      feedbackMessage.value = `单词 "${wordForm.value.word.trim()}" 已更新`
    }
    wordModalOpen.value = false
    await loadWords()
  } catch (error) {
    modalError.value = getApiErrorMessage(error, '保存单词失败')
  } finally {
    submitting.value = false
  }
}

async function removeWord(item: CmsWordItem) {
  if (!window.confirm(`确定删除单词 "${item.word}"（章节 ${item.chapter}）吗？`)) return
  try {
    await deleteCmsWord(item._id)
    feedbackMessage.value = `单词 "${item.word}" 已删除`
    await loadWords()
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '删除单词失败')
  }
}

function openImportModal() {
  const defaultChapter = chapterApplied.value || chapters.value[0]?.chapterId || 'A'
  importForm.value = {
    chapter: defaultChapter,
    scenario: inferScenarioForChapter(defaultChapter),
    rawText: ''
  }
  modalError.value = ''
  importModalOpen.value = true
}

function parseImportLines(raw: string): Array<Partial<CmsWordPayload>> {
  const trimmed = raw.trim()
  if (!trimmed) return []
  if (trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed)
    if (!Array.isArray(parsed)) throw new Error('JSON 格式必须是数组')
    return parsed
  }

  return trimmed
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const cols = line.split('|').map(c => c.trim())
      return {
        word: cols[0] || '',
        phonetic: cols[1] || '',
        chineseMeaning: cols[2] || '',
        example: cols[3] || '',
        partOfSpeech: cols[4] || 'noun',
        combatRole: cols[5] || 'domain_chunk',
        sortOrder: index + 1
      }
    })
    .filter(item => item.word)
}

async function submitImport() {
  modalError.value = ''
  let items: Array<Partial<CmsWordPayload>> = []
  try {
    items = parseImportLines(importForm.value.rawText)
  } catch (error) {
    modalError.value = (error as Error).message || '导入内容格式解析失败'
    return
  }

  if (items.length === 0) {
    modalError.value = '请先输入至少一条有效词汇记录'
    return
  }

  submitting.value = true
  try {
    const res = await importCmsWords({
      chapter: importForm.value.chapter,
      scenario: importForm.value.scenario.trim(),
      items
    })
    const summary = res.data?.data as {
      createdCount?: number
      updatedCount?: number
      skippedCount?: number
    } | undefined
    feedbackMessage.value = `批量导入完成：新增 ${summary?.createdCount ?? 0} 条，更新 ${summary?.updatedCount ?? 0} 条，跳过 ${summary?.skippedCount ?? 0} 条`
    importModalOpen.value = false
    await loadWords()
  } catch (error) {
    modalError.value = getApiErrorMessage(error, '批量导入失败')
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadChapters(), loadWords()])
})
</script>

<style scoped>
.word-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.word-main small {
  font-size: 11.5px;
  color: #64748b;
}

.word-meaning {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.example-cell {
  max-width: 280px;
  font-size: 12.5px;
  color: #475569;
  line-height: 1.45;
}
</style>
