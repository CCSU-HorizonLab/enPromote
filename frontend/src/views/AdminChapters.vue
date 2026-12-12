<template>
  <AdminLayout title="章节与关卡管理" subtitle="配置学习主线章节、场景描述、绑定 AVG Boss 战剧本与 AI 出题提示词，保存后立即同步学生端">
    <template #actions>
      <button v-if="isAdmin" type="button" class="cms-btn cms-btn-primary" @click="openCreateModal">
        + 新增章节
      </button>
    </template>

    <div v-if="feedbackMessage" class="cms-alert cms-alert-success">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="feedbackMessage = ''">关闭</button>
    </div>

    <div v-if="errorMessage" class="cms-alert cms-alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="loadAll">重试</button>
    </div>

    <section class="cms-panel">
      <div class="cms-panel-body">
        <div class="cms-toolbar">
          <div class="cms-filters">
            <input
              v-model="searchKeyword"
              type="search"
              class="cms-input"
              style="min-width: 240px"
              placeholder="搜索章节编号 / 名称 / 场景 / Boss"
            />
            <select v-model="statusFilter" class="cms-select">
              <option value="">全部状态</option>
              <option value="published">已发布 (published)</option>
              <option value="draft">草稿 (draft)</option>
            </select>
          </div>
          <span class="cms-hint">共 {{ filteredChapters.length }} 个章节</span>
        </div>

        <div class="cms-table-wrap">
          <table class="cms-table">
            <thead>
              <tr>
                <th>排序</th>
                <th>章节 ID</th>
                <th>章节名称 / 简称</th>
                <th>分类</th>
                <th>绑定 AVG 剧本 / Boss</th>
                <th>词汇量</th>
                <th>发布状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading">
                <td colspan="8" class="cms-empty">正在加载章节列表…</td>
              </tr>
              <tr v-else-if="filteredChapters.length === 0">
                <td colspan="8" class="cms-empty">暂无符合条件的章节</td>
              </tr>
              <tr v-for="chapter in filteredChapters" v-else :key="chapter.chapterId">
                <td>{{ chapter.sortOrder ?? 0 }}</td>
                <td>
                  <div class="chapter-id-cell">
                    <span class="color-dot" :style="{ background: chapter.color || '#4A90E2' }" />
                    <strong>{{ chapter.chapterId }}</strong>
                  </div>
                </td>
                <td>
                  <div class="chapter-name-cell">
                    <strong>{{ chapter.name }}</strong>
                    <small>{{ chapter.shortName }} · {{ chapter.scenarioLabel || chapter.scenario }}</small>
                  </div>
                </td>
                <td>
                  <span class="cms-badge cms-badge-blue">{{ chapter.categoryLabel || chapter.category }}</span>
                </td>
                <td>
                  <div class="chapter-name-cell">
                    <span>{{ chapter.bossAvatar || '👔' }} {{ chapter.bossName || '未指定 Boss' }}</span>
                    <small>剧本: {{ chapter.avgScenarioId || '未绑定' }}</small>
                  </div>
                </td>
                <td>
                  <router-link :to="`/admin/words?chapter=${chapter.chapterId}`" class="word-count-link">
                    {{ chapter.wordCount ?? 0 }} 词 →
                  </router-link>
                </td>
                <td>
                  <span class="cms-badge" :class="chapter.status === 'published' ? 'cms-badge-green' : 'cms-badge-amber'">
                    {{ chapter.status === 'published' ? '已发布' : '草稿' }}
                  </span>
                </td>
                <td>
                  <div class="cms-actions-cell">
                    <button type="button" class="cms-btn cms-btn-sm" @click="openEditModal(chapter)">
                      {{ isAdmin ? '编辑' : '查看' }}
                    </button>
                    <button
                      v-if="isAdmin"
                      type="button"
                      class="cms-btn cms-btn-sm"
                      :class="chapter.status === 'published' ? '' : 'cms-btn-success'"
                      @click="togglePublish(chapter)"
                    >
                      {{ chapter.status === 'published' ? '转为草稿' : '发布上线' }}
                    </button>
                    <button
                      v-if="isAdmin"
                      type="button"
                      class="cms-btn cms-btn-sm cms-btn-danger"
                      @click="removeChapter(chapter)"
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- 新建 / 编辑章节弹窗 -->
    <div v-if="modalOpen" class="cms-modal-backdrop" @click.self="modalOpen = false">
      <form class="cms-modal cms-modal-lg" @submit.prevent="submitChapter">
        <div class="cms-modal-header">
          <h3>
            {{ modalMode === 'create' ? '新增学习章节' : `${isAdmin ? '编辑' : '查看'}章节：${form.chapterId}` }}
          </h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="modalOpen = false">关闭</button>
        </div>

        <div class="cms-modal-body">
          <div v-if="modalError" class="cms-alert cms-alert-error">{{ modalError }}</div>
          <div class="cms-form-grid">
            <div class="cms-form-field">
              <label>章节编号 (1~12 位大写字母/数字) *</label>
              <input
                v-model="form.chapterId"
                class="cms-input"
                required
                maxlength="12"
                :disabled="modalMode === 'edit' || !isAdmin"
                placeholder="如 A, B, C, VIP_1"
              />
            </div>

            <div class="cms-form-field">
              <label>章节全称 *</label>
              <input
                v-model="form.name"
                class="cms-input"
                required
                :disabled="!isAdmin"
                placeholder="如：酒店大堂入住谈判"
              />
            </div>

            <div class="cms-form-field">
              <label>章节简称</label>
              <input v-model="form.shortName" class="cms-input" :disabled="!isAdmin" placeholder="如：酒店入住" />
            </div>

            <div class="cms-form-field">
              <label>学习分类</label>
              <select v-model="form.category" class="cms-select" :disabled="!isAdmin">
                <option value="travel">travel - 旅行出行</option>
                <option value="food">food - 餐饮购物</option>
                <option value="work">work - 校园职场</option>
                <option value="life">life - 生活服务</option>
              </select>
            </div>

            <div class="cms-form-field">
              <label>场景标识 (scenario key)</label>
              <input v-model="form.scenario" class="cms-input" :disabled="!isAdmin" placeholder="如 hotel, airport" />
            </div>

            <div class="cms-form-field">
              <label>场景副标题 (scenarioLabel)</label>
              <input v-model="form.scenarioLabel" class="cms-input" :disabled="!isAdmin" placeholder="如：Hotel Lobby" />
            </div>

            <div class="cms-form-field">
              <label>故事标题 (storyTitle)</label>
              <input v-model="form.storyTitle" class="cms-input" :disabled="!isAdmin" placeholder="如：深夜礼宾柜台的博弈" />
            </div>

            <div class="cms-form-field">
              <label>绑定 AVG 剧本 ID</label>
              <select v-model="form.avgScenarioId" class="cms-select" :disabled="!isAdmin">
                <option value="">不绑定（或手动指定）</option>
                <option v-for="sc in scenarios" :key="sc.scenarioId" :value="sc.scenarioId">
                  {{ sc.scenarioId }} - {{ sc.title }}
                </option>
              </select>
            </div>

            <div class="cms-form-field">
              <label>Boss 名称</label>
              <input v-model="form.bossName" class="cms-input" :disabled="!isAdmin" placeholder="如 Arthur" />
            </div>

            <div class="cms-form-field">
              <label>Boss 头衔 / 职责</label>
              <input v-model="form.bossRole" class="cms-input" :disabled="!isAdmin" placeholder="如：夜班礼宾主管" />
            </div>

            <div class="cms-form-field">
              <label>Boss 图标 & 主题色</label>
              <div class="inline-pair">
                <input v-model="form.bossAvatar" class="cms-input" style="width: 84px" :disabled="!isAdmin" placeholder="🛎️" />
                <input v-model="form.color" type="color" class="color-picker" :disabled="!isAdmin" />
                <input v-model="form.color" class="cms-input" style="flex: 1" :disabled="!isAdmin" />
              </div>
            </div>

            <div class="cms-form-field">
              <label>排序权重 & 发布状态</label>
              <div class="inline-pair">
                <input v-model.number="form.sortOrder" type="number" class="cms-input" style="width: 110px" :disabled="!isAdmin" />
                <select v-model="form.status" class="cms-select" style="flex: 1" :disabled="!isAdmin">
                  <option value="published">已发布 (published)</option>
                  <option value="draft">草稿 (draft)</option>
                </select>
              </div>
            </div>

            <div class="cms-form-field full">
              <label>预览关键词（逗号分隔）</label>
              <input
                v-model="previewVocabText"
                class="cms-input"
                :disabled="!isAdmin"
                placeholder="例如：reservation, upgrade, deposit, receipt"
              />
            </div>

            <div class="cms-form-field full">
              <label>章节背景简介 (description)</label>
              <textarea
                v-model="form.description"
                rows="2"
                class="cms-textarea"
                :disabled="!isAdmin"
                placeholder="展示在学生端章节选择页的描述文本"
              />
            </div>

            <div class="cms-form-field full">
              <label>Level 4 AI 出题情景提示词 (aiPrompt)</label>
              <textarea
                v-model="form.aiPrompt"
                rows="3"
                class="cms-textarea"
                :disabled="!isAdmin"
                placeholder="用于向 AI 出题生成器补充该章节的语境、角色设定与考察重点"
              />
            </div>

            <div v-if="isAdmin" class="cms-form-field full">
              <label>审计备注 (reason)</label>
              <input v-model="form.reason" class="cms-input" maxlength="200" placeholder="可选，记录本次配置调整原因" />
            </div>
          </div>
        </div>

        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="modalOpen = false">
            {{ isAdmin ? '取消' : '关闭' }}
          </button>
          <button v-if="isAdmin" type="submit" class="cms-btn cms-btn-primary" :disabled="submitting">
            {{ submitting ? '保存中…' : '保存章节配置' }}
          </button>
        </div>
      </form>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import {
  createCmsChapter,
  deleteCmsChapter,
  getCmsChapters,
  getCmsScenarios,
  updateCmsChapter
} from '@/api/adminCms'
import type { CmsCategory, CmsChapter, CmsPublishStatus, CmsScenario } from '@/api/adminCms'
import { user } from '@/stores/userStore'
import { extractArrayData, getApiErrorMessage } from '@/utils/adminHelpers'

const isAdmin = computed(() => user.value?.role === 'admin')

const chapters = ref<CmsChapter[]>([])
const scenarios = ref<CmsScenario[]>([])
const loading = ref(false)
const errorMessage = ref('')
const feedbackMessage = ref('')
const searchKeyword = ref('')
const statusFilter = ref('')

const modalOpen = ref(false)
const modalMode = ref<'create' | 'edit'>('create')
const modalError = ref('')
const submitting = ref(false)
const previewVocabText = ref('')

const form = ref({
  chapterId: '',
  name: '',
  shortName: '',
  category: 'travel' as CmsCategory,
  scenario: '',
  scenarioLabel: '',
  description: '',
  storyTitle: '',
  avgScenarioId: '',
  bossName: 'Arthur',
  bossRole: '',
  bossAvatar: '🛎️',
  color: '#4A90E2',
  aiPrompt: '',
  sortOrder: 0,
  status: 'published' as CmsPublishStatus,
  reason: ''
})

const filteredChapters = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  return chapters.value.filter(item => {
    if (statusFilter.value && item.status !== statusFilter.value) return false
    if (!kw) return true
    return [
      item.chapterId,
      item.name,
      item.shortName,
      item.scenario,
      item.scenarioLabel,
      item.bossName
    ]
      .filter(Boolean)
      .some(v => String(v).toLowerCase().includes(kw))
  })
})

async function loadAll() {
  loading.value = true
  errorMessage.value = ''
  try {
    const [chRes, scRes] = await Promise.all([getCmsChapters(), getCmsScenarios()])
    chapters.value = extractArrayData<CmsChapter>(chRes.data)
    scenarios.value = extractArrayData<CmsScenario>(scRes.data)
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '加载章节数据失败')
  } finally {
    loading.value = false
  }
}

function openCreateModal() {
  modalMode.value = 'create'
  modalError.value = ''
  previewVocabText.value = ''
  form.value = {
    chapterId: '',
    name: '',
    shortName: '',
    category: 'travel',
    scenario: '',
    scenarioLabel: '',
    description: '',
    storyTitle: '',
    avgScenarioId: scenarios.value[0]?.scenarioId || '',
    bossName: 'Arthur',
    bossRole: '',
    bossAvatar: '🛎️',
    color: '#4A90E2',
    aiPrompt: '',
    sortOrder: chapters.value.length + 1,
    status: 'published',
    reason: ''
  }
  modalOpen.value = true
}

function openEditModal(ch: CmsChapter) {
  modalMode.value = 'edit'
  modalError.value = ''
  previewVocabText.value = (ch.previewVocabulary || []).join(', ')
  form.value = {
    chapterId: ch.chapterId,
    name: ch.name,
    shortName: ch.shortName || '',
    category: ch.category || 'travel',
    scenario: ch.scenario || '',
    scenarioLabel: ch.scenarioLabel || '',
    description: ch.description || '',
    storyTitle: ch.storyTitle || '',
    avgScenarioId: ch.avgScenarioId || '',
    bossName: ch.bossName || '',
    bossRole: ch.bossRole || '',
    bossAvatar: ch.bossAvatar || '🛎️',
    color: ch.color || '#4A90E2',
    aiPrompt: ch.aiPrompt || '',
    sortOrder: ch.sortOrder ?? 0,
    status: ch.status || 'published',
    reason: ''
  }
  modalOpen.value = true
}

async function submitChapter() {
  submitting.value = true
  modalError.value = ''
  const previewVocabulary = previewVocabText.value
    .split(/[,，\n]/)
    .map(w => w.trim())
    .filter(Boolean)

  const payload = {
    ...form.value,
    chapterId: form.value.chapterId.trim().toUpperCase(),
    previewVocabulary
  }

  try {
    if (modalMode.value === 'create') {
      await createCmsChapter(payload)
      feedbackMessage.value = `章节 ${payload.chapterId} 创建成功，已同步至前台`
    } else {
      await updateCmsChapter(payload.chapterId, payload)
      feedbackMessage.value = `章节 ${payload.chapterId} 已更新`
    }
    modalOpen.value = false
    await loadAll()
  } catch (error) {
    modalError.value = getApiErrorMessage(error, '保存章节失败')
  } finally {
    submitting.value = false
  }
}

async function togglePublish(ch: CmsChapter) {
  const nextStatus: CmsPublishStatus = ch.status === 'published' ? 'draft' : 'published'
  try {
    await updateCmsChapter(ch.chapterId, {
      status: nextStatus,
      reason: `后台切换章节状态为 ${nextStatus}`
    })
    feedbackMessage.value = `章节 ${ch.chapterId} 已${nextStatus === 'published' ? '发布上线' : '转为草稿'}`
    await loadAll()
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '切换发布状态失败')
  }
}

async function removeChapter(ch: CmsChapter) {
  if (!window.confirm(`确定删除章节 "${ch.chapterId} - ${ch.name}" 吗？关联词库不会被自动清空，建议提前转移。`)) {
    return
  }
  try {
    await deleteCmsChapter(ch.chapterId, '后台删除章节配置')
    feedbackMessage.value = `章节 ${ch.chapterId} 已删除`
    await loadAll()
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '删除章节失败')
  }
}

onMounted(loadAll)
</script>

<style scoped>
.chapter-id-cell {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.color-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.chapter-name-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.chapter-name-cell small {
  color: #64748b;
  font-size: 11.5px;
}

.word-count-link {
  color: #2563eb;
  font-weight: 600;
  text-decoration: none;
}

.word-count-link:hover {
  text-decoration: underline;
}

.inline-pair {
  display: flex;
  align-items: center;
  gap: 8px;
}

.color-picker {
  width: 40px;
  height: 36px;
  padding: 2px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  background: #ffffff;
  cursor: pointer;
}
</style>
