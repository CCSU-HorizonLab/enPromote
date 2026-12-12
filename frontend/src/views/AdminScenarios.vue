<template>
  <AdminLayout title="AVG 剧本与 NPC 管理" subtitle="可视化编辑角色扮演危机情境、三回合战术博弈脚本、词条武器库与 Boss NPC 档案">
    <template #actions>
      <button v-if="isAdmin && activeTab === 'scenarios'" type="button" class="cms-btn cms-btn-primary" @click="openCreateScenario">
        + 新建剧本
      </button>
      <button v-if="isAdmin && activeTab === 'npcs'" type="button" class="cms-btn cms-btn-primary" @click="openCreateNpc">
        + 新建 NPC
      </button>
    </template>

    <div class="tab-bar">
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'scenarios' }"
        @click="activeTab = 'scenarios'"
      >
        剧本配置 ({{ scenarios.length }})
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'npcs' }"
        @click="activeTab = 'npcs'"
      >
        NPC 档案库 ({{ npcs.length }})
      </button>
    </div>

    <div v-if="feedbackMessage" class="cms-alert cms-alert-success">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="feedbackMessage = ''">关闭</button>
    </div>

    <div v-if="errorMessage" class="cms-alert cms-alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="loadAll">重试</button>
    </div>

    <!-- Tab 1: 剧本列表 -->
    <section v-if="activeTab === 'scenarios'" class="cms-panel">
      <div class="cms-panel-body">
        <div class="cms-table-wrap">
          <table class="cms-table">
            <thead>
              <tr>
                <th>剧本 ID</th>
                <th>剧本标题</th>
                <th>绑定章节</th>
                <th>Boss NPC</th>
                <th>武器数 / 回合数</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading">
                <td colspan="7" class="cms-empty">正在加载剧本…</td>
              </tr>
              <tr v-else-if="scenarios.length === 0">
                <td colspan="7" class="cms-empty">暂无剧本数据</td>
              </tr>
              <tr v-for="sc in scenarios" v-else :key="sc.scenarioId">
                <td><code>{{ sc.scenarioId }}</code></td>
                <td>
                  <div class="col-stack">
                    <strong>{{ sc.title }}</strong>
                    <small>{{ sc.sceneVisual?.locationBadge || sc.objectiveDescription || '—' }}</small>
                  </div>
                </td>
                <td>
                  <span class="cms-badge cms-badge-blue">{{ sc.chapter || 'A' }}</span>
                </td>
                <td>{{ npcNameMap[sc.npcId] || sc.npcId || '—' }}</td>
                <td>
                  {{ sc.inventoryWeapons?.length ?? 0 }} 武器 · {{ sc.tacticalRounds?.length ?? 0 }} 回合
                </td>
                <td>
                  <span class="cms-badge" :class="sc.status === 'published' ? 'cms-badge-green' : 'cms-badge-amber'">
                    {{ sc.status === 'published' ? '已发布' : '草稿' }}
                  </span>
                </td>
                <td>
                  <div class="cms-actions-cell">
                    <button type="button" class="cms-btn cms-btn-sm" @click="openEditScenario(sc)">
                      {{ isAdmin ? '可视化编辑' : '查看详情' }}
                    </button>
                    <router-link :to="`/avg-test?scenarioId=${encodeURIComponent(sc.scenarioId)}`" class="cms-btn cms-btn-sm">
                      沙盒测试
                    </router-link>
                    <button
                      v-if="isAdmin"
                      type="button"
                      class="cms-btn cms-btn-sm cms-btn-danger"
                      @click="removeScenario(sc)"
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

    <!-- Tab 2: NPC 档案列表 -->
    <section v-if="activeTab === 'npcs'" class="cms-panel">
      <div class="cms-panel-body">
        <div class="cms-table-wrap">
          <table class="cms-table">
            <thead>
              <tr>
                <th>NPC ID</th>
                <th>角色形象 / 名称</th>
                <th>职位头衔</th>
                <th>年龄 / 音色</th>
                <th>性格人设摘要</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading">
                <td colspan="7" class="cms-empty">正在加载 NPC 档案…</td>
              </tr>
              <tr v-else-if="npcs.length === 0">
                <td colspan="7" class="cms-empty">暂无 NPC 数据</td>
              </tr>
              <tr v-for="npc in npcs" v-else :key="npc.npcId">
                <td><code>{{ npc.npcId }}</code></td>
                <td>
                  <div class="npc-cell">
                    <span class="npc-emoji">{{ npc.avatarEmoji || '👔' }}</span>
                    <strong>{{ npc.name }}</strong>
                  </div>
                </td>
                <td>{{ npc.title || '—' }}</td>
                <td>{{ npc.age || '—' }} 岁 · <code>{{ npc.ttsVoice || 'Charon' }}</code></td>
                <td class="persona-cell">{{ npc.persona || '—' }}</td>
                <td>
                  <span class="cms-badge" :class="npc.status === 'active' ? 'cms-badge-green' : 'cms-badge-red'">
                    {{ npc.status === 'active' ? '启用' : '停用' }}
                  </span>
                </td>
                <td>
                  <div class="cms-actions-cell">
                    <button type="button" class="cms-btn cms-btn-sm" @click="openEditNpc(npc)">
                      {{ isAdmin ? '编辑' : '查看' }}
                    </button>
                    <button
                      v-if="isAdmin"
                      type="button"
                      class="cms-btn cms-btn-sm cms-btn-danger"
                      @click="removeNpc(npc)"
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

    <!-- 剧本可视化编辑器弹窗 -->
    <div v-if="scenarioModalOpen" class="cms-modal-backdrop" @click.self="scenarioModalOpen = false">
      <form class="cms-modal cms-modal-lg" @submit.prevent="submitScenario">
        <div class="cms-modal-header">
          <h3>
            {{ scenarioMode === 'create' ? '新建 AVG 角色扮演剧本' : `${isAdmin ? '编辑' : '查看'}剧本：${scForm.scenarioId}` }}
          </h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="scenarioModalOpen = false">关闭</button>
        </div>

        <div class="modal-subtabs">
          <button
            v-for="tab in scenarioInnerTabs"
            :key="tab.key"
            type="button"
            class="subtab-btn"
            :class="{ active: scenarioInnerTab === tab.key }"
            @click="scenarioInnerTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="cms-modal-body">
          <div v-if="modalError" class="cms-alert cms-alert-error">{{ modalError }}</div>

          <!-- Inner 1: 基础与情境 -->
          <div v-show="scenarioInnerTab === 'basic'" class="cms-form-grid">
            <div class="cms-form-field">
              <label>剧本 ID (3~48 位字母/数字/下划线) *</label>
              <input
                v-model="scForm.scenarioId"
                class="cms-input"
                required
                :disabled="scenarioMode === 'edit' || !isAdmin"
                placeholder="如 hotel_lobby_v1"
              />
            </div>
            <div class="cms-form-field">
              <label>剧本标题 *</label>
              <input v-model="scForm.title" class="cms-input" required :disabled="!isAdmin" placeholder="如：深夜礼宾部房间升级谈判" />
            </div>
            <div class="cms-form-field">
              <label>关联章节</label>
              <select v-model="scForm.chapter" class="cms-select" :disabled="!isAdmin">
                <option v-for="ch in chapterOptions" :key="ch.chapterId" :value="ch.chapterId">
                  {{ ch.chapterId }} - {{ ch.name }}
                </option>
              </select>
            </div>
            <div class="cms-form-field">
              <label>对手 Boss NPC</label>
              <select v-model="scForm.npcId" class="cms-select" :disabled="!isAdmin">
                <option v-for="npc in npcs" :key="npc.npcId" :value="npc.npcId">
                  {{ npc.npcId }} - {{ npc.name }}
                </option>
              </select>
            </div>
            <div class="cms-form-field">
              <label>高潮判定起始回合 (climaxThresholdRound)</label>
              <input v-model.number="scForm.climaxThresholdRound" type="number" min="1" max="10" class="cms-input" :disabled="!isAdmin" />
            </div>
            <div class="cms-form-field">
              <label>发布状态</label>
              <select v-model="scForm.status" class="cms-select" :disabled="!isAdmin">
                <option value="published">已发布 (published)</option>
                <option value="draft">草稿 (draft)</option>
              </select>
            </div>
            <div class="cms-form-field">
              <label>场景地点徽章 (locationBadge)</label>
              <input v-model="scForm.sceneVisual.locationBadge" class="cms-input" :disabled="!isAdmin" placeholder="如 Grand Hotel Lobby · 23:40" />
            </div>
            <div class="cms-form-field">
              <label>氛围标签 (ambientTag)</label>
              <input v-model="scForm.sceneVisual.ambientTag" class="cms-input" :disabled="!isAdmin" placeholder="如 暴雨夜 · 前台危机" />
            </div>
            <div class="cms-form-field full">
              <label>危机冲突背景 (dramaticContext.crisis)</label>
              <textarea v-model="scForm.dramaticContext.crisis" rows="2" class="cms-textarea" :disabled="!isAdmin" />
            </div>
            <div class="cms-form-field">
              <label>核心赌注 (stakes)</label>
              <input v-model="scForm.dramaticContext.stakes" class="cms-input" :disabled="!isAdmin" />
            </div>
            <div class="cms-form-field">
              <label>时间压力 (timePressure)</label>
              <input v-model="scForm.dramaticContext.timePressure" class="cms-input" :disabled="!isAdmin" />
            </div>
            <div class="cms-form-field full">
              <label>NPC 开场白 (openingLine)</label>
              <textarea v-model="scForm.openingLine" rows="2" class="cms-textarea" :disabled="!isAdmin" />
            </div>
            <div class="cms-form-field full">
              <label>玩家通关任务描述 (objectiveDescription)</label>
              <textarea v-model="scForm.objectiveDescription" rows="2" class="cms-textarea" :disabled="!isAdmin" />
            </div>
          </div>

          <!-- Inner 2: 词条武器库 -->
          <div v-show="scenarioInnerTab === 'weapons'" class="array-section">
            <div class="array-header">
              <p class="cms-hint">配置学生在实战对话中可点击装配的词汇卡片（对应前端词卡弹药库）</p>
              <button v-if="isAdmin" type="button" class="cms-btn cms-btn-sm cms-btn-primary" @click="addWeapon">
                + 添加词条武器
              </button>
            </div>
            <div v-if="scForm.inventoryWeapons.length === 0" class="cms-empty">暂无武器词条，点击右上角添加</div>
            <div v-for="(wp, idx) in scForm.inventoryWeapons" :key="idx" class="item-card">
              <div class="item-card-head">
                <strong>武器 #{{ idx + 1 }}</strong>
                <button v-if="isAdmin" type="button" class="cms-btn cms-btn-sm cms-btn-danger" @click="scForm.inventoryWeapons.splice(idx, 1)">
                  删除
                </button>
              </div>
              <div class="cms-form-grid">
                <div class="cms-form-field">
                  <label>ID</label>
                  <input v-model="wp.id" class="cms-input" :disabled="!isAdmin" placeholder="如 wp_reservation" />
                </div>
                <div class="cms-form-field">
                  <label>英文词条</label>
                  <input v-model="wp.word" class="cms-input" :disabled="!isAdmin" placeholder="reservation" />
                </div>
                <div class="cms-form-field">
                  <label>中文释义</label>
                  <input v-model="wp.meaning" class="cms-input" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field">
                  <label>词性与战局定位</label>
                  <div style="display: flex; gap: 6px">
                    <input v-model="wp.pos" class="cms-input" style="width: 80px" :disabled="!isAdmin" placeholder="noun" />
                    <input v-model="wp.combatRole" class="cms-input" style="flex: 1" :disabled="!isAdmin" placeholder="domain_chunk" />
                  </div>
                </div>
                <div class="cms-form-field full">
                  <label>使用提示 / 例句</label>
                  <input v-model="wp.example" class="cms-input" :disabled="!isAdmin" placeholder="示例例句" />
                </div>
              </div>
            </div>
          </div>

          <!-- Inner 3: 战术回合与 NG+ 反转 -->
          <div v-show="scenarioInnerTab === 'rounds'" class="array-section">
            <div class="array-header">
              <strong>三回合战术剧本 (tacticalRounds)</strong>
              <button v-if="isAdmin" type="button" class="cms-btn cms-btn-sm cms-btn-primary" @click="addRound">
                + 添加回合
              </button>
            </div>
            <div v-for="(rd, idx) in scForm.tacticalRounds" :key="idx" class="item-card">
              <div class="item-card-head">
                <strong>Round {{ rd.round }}：{{ rd.stageTitle || '未命名阶段' }}</strong>
                <button v-if="isAdmin" type="button" class="cms-btn cms-btn-sm cms-btn-danger" @click="scForm.tacticalRounds.splice(idx, 1)">
                  删除
                </button>
              </div>
              <div class="cms-form-grid">
                <div class="cms-form-field">
                  <label>回合序号</label>
                  <input v-model.number="rd.round" type="number" min="1" class="cms-input" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field">
                  <label>阶段名称</label>
                  <input v-model="rd.stageTitle" class="cms-input" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field">
                  <label>NPC 目标情绪</label>
                  <input v-model="rd.npcMoodTarget" class="cms-input" :disabled="!isAdmin" placeholder="guarded / receptive" />
                </div>
                <div class="cms-form-field">
                  <label>推荐武器词（逗号分隔）</label>
                  <input
                    :value="(rd.recommendedWeapons || []).join(', ')"
                    class="cms-input"
                    :disabled="!isAdmin"
                    @input="rd.recommendedWeapons = ($event.target as HTMLInputElement).value.split(/[,，]/).map(s => s.trim()).filter(Boolean)"
                  />
                </div>
                <div class="cms-form-field full">
                  <label>NPC 系统提示词引导 (npcPromptHint)</label>
                  <textarea v-model="rd.npcPromptHint" rows="2" class="cms-textarea" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field full">
                  <label>玩家策略建议 (playerStrategyTip)</label>
                  <input v-model="rd.playerStrategyTip" class="cms-input" :disabled="!isAdmin" />
                </div>
              </div>
            </div>

            <div class="array-header" style="margin-top: 18px">
              <strong>高难度突发反转事件 (ngPlusTwists)</strong>
              <button v-if="isAdmin" type="button" class="cms-btn cms-btn-sm" @click="addTwist">
                + 添加反转事件
              </button>
            </div>
            <div v-for="(tw, idx) in scForm.ngPlusTwists" :key="idx" class="item-card">
              <div class="item-card-head">
                <strong>反转事件 #{{ idx + 1 }}</strong>
                <button v-if="isAdmin" type="button" class="cms-btn cms-btn-sm cms-btn-danger" @click="scForm.ngPlusTwists.splice(idx, 1)">
                  删除
                </button>
              </div>
              <div class="cms-form-grid">
                <div class="cms-form-field">
                  <label>触发回合</label>
                  <input v-model.number="tw.triggerRound" type="number" min="1" class="cms-input" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field">
                  <label>事件标题</label>
                  <input v-model="tw.eventTitle" class="cms-input" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field full">
                  <label>事件描述与额外约束</label>
                  <textarea v-model="tw.eventDescription" rows="2" class="cms-textarea" :disabled="!isAdmin" />
                </div>
              </div>
            </div>
          </div>

          <!-- Inner 4: 结局与智能补全矩阵 -->
          <div v-show="scenarioInnerTab === 'endings'" class="array-section">
            <div v-for="endKey in (['perfect', 'standard', 'failed'] as const)" :key="endKey" class="item-card">
              <div class="item-card-head">
                <strong>
                  {{ endKey === 'perfect' ? '完美三星结局 (perfect)' : endKey === 'standard' ? '标准通关结局 (standard)' : '失败退场结局 (failed)' }}
                </strong>
              </div>
              <div class="cms-form-grid">
                <div class="cms-form-field">
                  <label>结局称号</label>
                  <input v-model="scForm.endings[endKey].title" class="cms-input" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field">
                  <label>最低信任值门槛 (minTrust)</label>
                  <input v-model.number="scForm.endings[endKey].minTrust" type="number" class="cms-input" :disabled="!isAdmin" />
                </div>
                <div class="cms-form-field full">
                  <label>结算描述文案</label>
                  <textarea v-model="scForm.endings[endKey].description" rows="2" class="cms-textarea" :disabled="!isAdmin" />
                </div>
              </div>
            </div>

            <div class="cms-form-field full" style="margin-top: 12px">
              <label>智能助阵矩阵 JSON (smartSnapMatrix)</label>
              <textarea
                v-model="smartSnapJsonText"
                rows="6"
                class="cms-textarea"
                style="font-family: ui-monospace, monospace"
                :disabled="!isAdmin"
              />
            </div>

            <div v-if="isAdmin" class="cms-form-field full" style="margin-top: 12px">
              <label>审计备注 (reason)</label>
              <input v-model="scForm.reason" class="cms-input" maxlength="200" placeholder="可选，记录剧本修改原因" />
            </div>
          </div>
        </div>

        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="scenarioModalOpen = false">
            {{ isAdmin ? '取消' : '关闭' }}
          </button>
          <button v-if="isAdmin" type="submit" class="cms-btn cms-btn-primary" :disabled="submitting">
            {{ submitting ? '保存中…' : '保存剧本配置' }}
          </button>
        </div>
      </form>
    </div>

    <!-- NPC 弹窗 -->
    <div v-if="npcModalOpen" class="cms-modal-backdrop" @click.self="npcModalOpen = false">
      <form class="cms-modal" @submit.prevent="submitNpc">
        <div class="cms-modal-header">
          <h3>{{ npcMode === 'create' ? '新建 NPC 角色档案' : `${isAdmin ? '编辑' : '查看'} NPC：${npcForm.npcId}` }}</h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="npcModalOpen = false">关闭</button>
        </div>
        <div class="cms-modal-body">
          <div v-if="modalError" class="cms-alert cms-alert-error">{{ modalError }}</div>
          <div class="cms-form-grid">
            <div class="cms-form-field">
              <label>NPC ID (2~32 位小写字母/数字) *</label>
              <input v-model="npcForm.npcId" class="cms-input" required :disabled="npcMode === 'edit' || !isAdmin" placeholder="如 arthur" />
            </div>
            <div class="cms-form-field">
              <label>NPC 名称 *</label>
              <input v-model="npcForm.name" class="cms-input" required :disabled="!isAdmin" placeholder="如 Arthur Vance" />
            </div>
            <div class="cms-form-field">
              <label>角色头衔</label>
              <input v-model="npcForm.title" class="cms-input" :disabled="!isAdmin" placeholder="如：Grand Hotel 首席礼宾官" />
            </div>
            <div class="cms-form-field">
              <label>年龄与形象图标</label>
              <div style="display: flex; gap: 8px">
                <input v-model.number="npcForm.age" type="number" class="cms-input" style="width: 90px" :disabled="!isAdmin" />
                <input v-model="npcForm.avatarEmoji" class="cms-input" style="flex: 1" :disabled="!isAdmin" placeholder="👔" />
              </div>
            </div>
            <div class="cms-form-field">
              <label>语音合成音色 (ttsVoice)</label>
              <input v-model="npcForm.ttsVoice" class="cms-input" :disabled="!isAdmin" placeholder="Charon / Aoede / Kore" />
            </div>
            <div class="cms-form-field">
              <label>状态</label>
              <select v-model="npcForm.status" class="cms-select" :disabled="!isAdmin">
                <option value="active">启用 (active)</option>
                <option value="disabled">停用 (disabled)</option>
              </select>
            </div>
            <div class="cms-form-field full">
              <label>人物性格与背景人设 (persona)</label>
              <textarea v-model="npcForm.persona" rows="3" class="cms-textarea" :disabled="!isAdmin" />
            </div>
            <div class="cms-form-field full">
              <label>沟通偏好 (tonePreference)</label>
              <input v-model="npcForm.tonePreference" class="cms-input" :disabled="!isAdmin" />
            </div>
            <div class="cms-form-field full">
              <label>忌讳语气 (tabooTone)</label>
              <input v-model="npcForm.tabooTone" class="cms-input" :disabled="!isAdmin" />
            </div>
          </div>
        </div>
        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="npcModalOpen = false">{{ isAdmin ? '取消' : '关闭' }}</button>
          <button v-if="isAdmin" type="submit" class="cms-btn cms-btn-primary" :disabled="submitting">
            {{ submitting ? '保存中…' : '保存 NPC 档案' }}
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
  createCmsNpc,
  createCmsScenario,
  deleteCmsNpc,
  deleteCmsScenario,
  getCmsChapters,
  getCmsNpcs,
  getCmsScenarios,
  updateCmsNpc,
  updateCmsScenario
} from '@/api/adminCms'
import type { CmsChapter, CmsNpc, CmsPublishStatus, CmsScenario, CmsScenarioEnding } from '@/api/adminCms'
import { user } from '@/stores/userStore'
import { extractArrayData, getApiErrorMessage } from '@/utils/adminHelpers'

const isAdmin = computed(() => user.value?.role === 'admin')
const activeTab = ref<'scenarios' | 'npcs'>('scenarios')
const loading = ref(false)
const errorMessage = ref('')
const feedbackMessage = ref('')

const scenarios = ref<CmsScenario[]>([])
const npcs = ref<CmsNpc[]>([])
const chapters = ref<CmsChapter[]>([])

const npcNameMap = computed(() => {
  const map: Record<string, string> = {}
  for (const n of npcs.value) {
    map[n.npcId] = `${n.avatarEmoji || '👔'} ${n.name}`
  }
  return map
})

const chapterOptions = computed(() => {
  if (chapters.value.length > 0) return chapters.value
  return [{ chapterId: 'A', name: '酒店大堂入住谈判' } as CmsChapter]
})

const modalError = ref('')
const submitting = ref(false)

// Scenario editor state
const scenarioModalOpen = ref(false)
const scenarioMode = ref<'create' | 'edit'>('create')
const scenarioInnerTab = ref<'basic' | 'weapons' | 'rounds' | 'endings'>('basic')
const scenarioInnerTabs = [
  { key: 'basic' as const, label: '基础与危机情境' },
  { key: 'weapons' as const, label: '词条武器库' },
  { key: 'rounds' as const, label: '战术回合与反转' },
  { key: 'endings' as const, label: '结局与矩阵 JSON' }
]
const smartSnapJsonText = ref('{}')

function emptyEnding(minTrust: number): CmsScenarioEnding {
  return { title: '', minTrust, minTurns: 2, description: '' }
}

const scForm = ref({
  scenarioId: '',
  title: '',
  chapter: 'A',
  npcId: 'arthur',
  sceneVisual: {
    backdrop: '',
    ambientTag: '',
    locationBadge: '',
    bgGradient: ''
  },
  dramaticContext: {
    crisis: '',
    stakes: '',
    timePressure: ''
  },
  openingLine: '',
  objectiveDescription: '',
  inventoryWeapons: [] as CmsScenario['inventoryWeapons'],
  tacticalRounds: [] as CmsScenario['tacticalRounds'],
  ngPlusTwists: [] as CmsScenario['ngPlusTwists'],
  climaxThresholdRound: 2,
  endings: {
    perfect: emptyEnding(75),
    standard: emptyEnding(45),
    failed: emptyEnding(0)
  },
  status: 'published' as CmsPublishStatus,
  reason: ''
})

// NPC editor state
const npcModalOpen = ref(false)
const npcMode = ref<'create' | 'edit'>('create')
const npcForm = ref<CmsNpc>({
  npcId: '',
  name: '',
  title: '',
  age: 35,
  ttsVoice: 'Charon',
  persona: '',
  tonePreference: '',
  tabooTone: '',
  avatarEmoji: '👔',
  status: 'active'
})

async function loadAll() {
  loading.value = true
  errorMessage.value = ''
  try {
    const [scRes, npcRes, chRes] = await Promise.all([
      getCmsScenarios(),
      getCmsNpcs(),
      getCmsChapters()
    ])
    scenarios.value = extractArrayData<CmsScenario>(scRes.data)
    npcs.value = extractArrayData<CmsNpc>(npcRes.data)
    chapters.value = extractArrayData<CmsChapter>(chRes.data)
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '加载剧本与 NPC 数据失败')
  } finally {
    loading.value = false
  }
}

function openCreateScenario() {
  scenarioMode.value = 'create'
  scenarioInnerTab.value = 'basic'
  modalError.value = ''
  scForm.value = {
    scenarioId: '',
    title: '',
    chapter: chapterOptions.value[0]?.chapterId || 'A',
    npcId: npcs.value[0]?.npcId || 'arthur',
    sceneVisual: { backdrop: '', ambientTag: '', locationBadge: '', bgGradient: '' },
    dramaticContext: { crisis: '', stakes: '', timePressure: '' },
    openingLine: '',
    objectiveDescription: '',
    inventoryWeapons: [],
    tacticalRounds: [
      {
        round: 1,
        stageTitle: '破冰建联',
        npcMoodTarget: 'guarded',
        recommendedWeapons: [],
        npcPromptHint: '',
        playerStrategyTip: ''
      }
    ],
    ngPlusTwists: [],
    climaxThresholdRound: 2,
    endings: {
      perfect: emptyEnding(75),
      standard: emptyEnding(45),
      failed: emptyEnding(0)
    },
    status: 'published',
    reason: ''
  }
  smartSnapJsonText.value = '{}'
  scenarioModalOpen.value = true
}

function openEditScenario(sc: CmsScenario) {
  scenarioMode.value = 'edit'
  scenarioInnerTab.value = 'basic'
  modalError.value = ''
  scForm.value = {
    scenarioId: sc.scenarioId,
    title: sc.title,
    chapter: sc.chapter || 'A',
    npcId: sc.npcId || 'arthur',
    sceneVisual: { ...(sc.sceneVisual || {}) },
    dramaticContext: { ...(sc.dramaticContext || {}) },
    openingLine: sc.openingLine || '',
    objectiveDescription: sc.objectiveDescription || '',
    inventoryWeapons: JSON.parse(JSON.stringify(sc.inventoryWeapons || [])),
    tacticalRounds: JSON.parse(JSON.stringify(sc.tacticalRounds || [])),
    ngPlusTwists: JSON.parse(JSON.stringify(sc.ngPlusTwists || [])),
    climaxThresholdRound: sc.climaxThresholdRound || 2,
    endings: {
      perfect: { ...emptyEnding(75), ...(sc.endings?.perfect || {}) },
      standard: { ...emptyEnding(45), ...(sc.endings?.standard || {}) },
      failed: { ...emptyEnding(0), ...(sc.endings?.failed || {}) }
    },
    status: sc.status || 'published',
    reason: ''
  }
  smartSnapJsonText.value = JSON.stringify(sc.smartSnapMatrix || {}, null, 2)
  scenarioModalOpen.value = true
}

function addWeapon() {
  scForm.value.inventoryWeapons.push({
    id: `wp_${Date.now().toString().slice(-4)}`,
    word: '',
    pos: 'noun',
    meaning: '',
    combatRole: 'domain_chunk',
    example: ''
  })
}

function addRound() {
  const nextRound = scForm.value.tacticalRounds.length + 1
  scForm.value.tacticalRounds.push({
    round: nextRound,
    stageTitle: `第 ${nextRound} 回合`,
    npcMoodTarget: 'neutral',
    recommendedWeapons: [],
    npcPromptHint: '',
    playerStrategyTip: ''
  })
}

function addTwist() {
  scForm.value.ngPlusTwists.push({
    id: `twist_${Date.now().toString().slice(-4)}`,
    triggerRound: 2,
    eventTitle: '',
    eventDescription: ''
  })
}

async function submitScenario() {
  modalError.value = ''
  let parsedMatrix: Record<string, unknown> = {}
  try {
    parsedMatrix = smartSnapJsonText.value.trim() ? JSON.parse(smartSnapJsonText.value) : {}
  } catch {
    modalError.value = 'smartSnapMatrix JSON 格式不合法，请检查括号与引号'
    return
  }

  submitting.value = true
  try {
    const payload = {
      ...scForm.value,
      smartSnapMatrix: parsedMatrix
    }
    if (scenarioMode.value === 'create') {
      await createCmsScenario(payload)
      feedbackMessage.value = `剧本 ${payload.scenarioId} 创建成功`
    } else {
      await updateCmsScenario(payload.scenarioId, payload)
      feedbackMessage.value = `剧本 ${payload.scenarioId} 配置已保存`
    }
    scenarioModalOpen.value = false
    await loadAll()
  } catch (error) {
    modalError.value = getApiErrorMessage(error, '保存剧本失败')
  } finally {
    submitting.value = false
  }
}

async function removeScenario(sc: CmsScenario) {
  if (!window.confirm(`确定删除剧本 "${sc.title} (${sc.scenarioId})" 吗？`)) return
  try {
    await deleteCmsScenario(sc.scenarioId)
    feedbackMessage.value = `剧本 ${sc.scenarioId} 已删除`
    await loadAll()
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '删除剧本失败')
  }
}

function openCreateNpc() {
  npcMode.value = 'create'
  modalError.value = ''
  npcForm.value = {
    npcId: '',
    name: '',
    title: '',
    age: 35,
    ttsVoice: 'Charon',
    persona: '',
    tonePreference: '',
    tabooTone: '',
    avatarEmoji: '👔',
    status: 'active'
  }
  npcModalOpen.value = true
}

function openEditNpc(npc: CmsNpc) {
  npcMode.value = 'edit'
  modalError.value = ''
  npcForm.value = { ...npc }
  npcModalOpen.value = true
}

async function submitNpc() {
  submitting.value = true
  modalError.value = ''
  try {
    if (npcMode.value === 'create') {
      await createCmsNpc(npcForm.value)
      feedbackMessage.value = `NPC ${npcForm.value.npcId} 创建成功`
    } else {
      await updateCmsNpc(npcForm.value.npcId, npcForm.value)
      feedbackMessage.value = `NPC ${npcForm.value.npcId} 已保存`
    }
    npcModalOpen.value = false
    await loadAll()
  } catch (error) {
    modalError.value = getApiErrorMessage(error, '保存 NPC 失败')
  } finally {
    submitting.value = false
  }
}

async function removeNpc(npc: CmsNpc) {
  if (!window.confirm(`确定删除 NPC "${npc.name} (${npc.npcId})" 吗？`)) return
  try {
    await deleteCmsNpc(npc.npcId)
    feedbackMessage.value = `NPC ${npc.npcId} 已删除`
    await loadAll()
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '删除 NPC 失败')
  }
}

onMounted(loadAll)
</script>

<style scoped>
.tab-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.tab-btn {
  height: 36px;
  padding: 0 16px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: #ffffff;
  color: #475569;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.tab-btn.active {
  background: #0f172a;
  border-color: #0f172a;
  color: #ffffff;
}

.col-stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.col-stack small {
  color: #64748b;
  font-size: 11.5px;
}

.npc-cell {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.npc-emoji {
  font-size: 20px;
}

.persona-cell {
  max-width: 300px;
  font-size: 12.5px;
  color: #475569;
}

.modal-subtabs {
  display: flex;
  gap: 6px;
  padding: 10px 20px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  flex-wrap: wrap;
}

.subtab-btn {
  height: 30px;
  padding: 0 12px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #ffffff;
  color: #475569;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.subtab-btn.active {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
}

.array-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.array-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.item-card {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px;
  background: #f8fafc;
}

.item-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
</style>
