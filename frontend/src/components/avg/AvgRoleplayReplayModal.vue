<template>
  <Teleport to="body">
    <div v-if="sessionId" class="avg-replay-overlay" @click.self="handleClose">
      <div class="avg-replay-dialog" role="dialog" aria-modal="true" aria-label="角色扮演对局回放">
        <header class="replay-header">
          <div class="replay-head-meta">
            <span class="replay-kicker">ROLEPLAY ARCHIVE · 对局回放</span>
            <h2 v-if="detail">{{ detail.scenarioTitle || '午夜入住：消失的预订单' }}</h2>
            <h2 v-else>正在读取对局档案...</h2>
            <div v-if="detail" class="replay-subchips">
              <span class="subchip mode" :class="detail.runMode">
                {{ detail.runMode === 'ng_plus' ? '📞 二周目 · 午夜盲听' : '👔 一周目 · 大堂面谈' }}
              </span>
              <span class="subchip status" :class="detail.status">
                {{ statusLabel(detail.status) }}
              </span>
              <span v-if="detail.sceneName" class="subchip neutral">📍 {{ detail.sceneName }}</span>
              <span class="subchip neutral">🕒 {{ formatDateTime(detail.completedAt || detail.startedAt || detail.createdAt) }}</span>
              <span v-if="detail.aiModelId" class="subchip neutral">🤖 {{ detail.aiModelId }}</span>
            </div>
          </div>

          <button type="button" class="replay-close-btn" @click="handleClose" aria-label="关闭回放">✕</button>
        </header>

        <div v-if="loading" class="replay-state-box">
          <div class="spinner-ring"></div>
          <p>正在加载完整对白与结算明细...</p>
        </div>

        <div v-else-if="errorMsg" class="replay-state-box is-error">
          <p>⚠️ {{ errorMsg }}</p>
          <button type="button" class="btn-retry" @click="loadDetail">重新加载</button>
        </div>

        <div v-else-if="detail" class="replay-body">
          <!-- 1. 结案结算回执摘要 -->
          <section
            v-if="detail.settlement"
            class="replay-settlement-card"
            :class="['prestige-' + (detail.settlement.prestigeTier || 'standard')]"
          >
            <div class="rs-top-row">
              <div>
                <div class="rs-stars-row">
                  <span v-for="s in 3" :key="s" class="rs-star" :class="{ active: s <= (detail.settlement.stars || 0) }">★</span>
                  <strong class="rs-score">{{ detail.settlement.finalScore }} <small>/ 100 分</small></strong>
                </div>
                <h3>{{ detail.settlement.title }}</h3>
              </div>

              <div class="rs-stamp" :class="'stamp-' + (detail.settlement.prestigeTier || 'standard')">
                {{ detail.settlement.prestigeLabel || '🥉 基础交涉印记' }}
              </div>
            </div>

            <p v-if="detail.settlement.prestigeReason" class="rs-prestige-reason">
              {{ detail.settlement.prestigeReason }}
            </p>
            <p v-if="detail.settlement.storyText" class="rs-story-text">
              {{ detail.settlement.storyText }}
            </p>

            <!-- 突发变故复盘 -->
            <div v-if="detail.runMode === 'ng_plus' && detail.activeTwist?.title" class="rs-twist-box">
              <strong>📞 本局突发变故：{{ detail.activeTwist.title }}</strong>
              <p v-if="detail.activeTwist.phoneContextHint">{{ detail.activeTwist.phoneContextHint }}</p>
            </div>

            <!-- 得分账本明细 -->
            <div v-if="detail.settlement.scoreBreakdown" class="rs-breakdown-grid">
              <div class="rsb-item">
                <span>事实信息核验</span>
                <strong>+{{ detail.settlement.scoreBreakdown.factClarityScore ?? 0 }}</strong>
              </div>
              <div class="rsb-item">
                <span>社交润滑招式</span>
                <strong>+{{ detail.settlement.scoreBreakdown.pragmaticStanceScore ?? 0 }}</strong>
              </div>
              <div class="rsb-item">
                <span>场景业务零件</span>
                <strong>+{{ detail.settlement.scoreBreakdown.domainChunksScore ?? 0 }}</strong>
              </div>
              <div class="rsb-item">
                <span>礼貌得体度</span>
                <strong>+{{ detail.settlement.scoreBreakdown.toneScore ?? 0 }}</strong>
              </div>
              <div v-if="(detail.settlement.scoreBreakdown.deductions || 0) > 0" class="rsb-item is-deduct">
                <span>规则/提示扣减</span>
                <strong>-{{ detail.settlement.scoreBreakdown.deductions }}</strong>
              </div>
            </div>

            <!-- 结案 NPC 表态 -->
            <div v-if="detail.settlement.npcFinalReply" class="rs-final-quote">
              <div class="rsfq-head">
                <span>{{ detail.npcName || 'Arthur' }} 结案表态</span>
                <button
                  type="button"
                  class="mini-tts-btn"
                  :class="{ playing: playingKey === 'final_reply' }"
                  @click="playAudio(detail.settlement.npcFinalReply!, 'final_reply')"
                >
                  {{ loadingAudioKey === 'final_reply' ? '⏳ 加载' : (playingKey === 'final_reply' ? '⏹ 停止' : '🔊 听宣读') }}
                </button>
              </div>
              <p>“{{ detail.settlement.npcFinalReply }}”</p>
            </div>

            <!-- 破局金句与同步词汇 -->
            <div v-if="takeawaySentence" class="rs-takeaway-box">
              <div class="rst-head">
                <strong>🎯 本局破局金句 (One Key Takeaway)</strong>
                <button
                  type="button"
                  class="mini-tts-btn"
                  :class="{ playing: playingKey === 'takeaway' }"
                  @click="playAudio(takeawaySentence, 'takeaway')"
                >
                  {{ loadingAudioKey === 'takeaway' ? '⏳ 加载' : (playingKey === 'takeaway' ? '⏹ 停止' : '🔊 地道发音') }}
                </button>
              </div>
              <p class="rst-sentence">“{{ takeawaySentence }}”</p>
              <p v-if="detail.settlement.oneKeyTakeaway?.usageNote" class="rst-note">
                {{ detail.settlement.oneKeyTakeaway.usageNote }}
              </p>

              <div class="rst-sync-row">
                <div v-if="detail.syncedWords && detail.syncedWords.length > 0" class="synced-chips">
                  <span class="synced-label">✅ 已入复习池：</span>
                  <span v-for="w in detail.syncedWords" :key="w" class="word-chip">{{ w }}</span>
                </div>
                <button
                  v-else
                  type="button"
                  class="btn-sync-from-replay"
                  :disabled="syncing"
                  @click="handleSyncWords"
                >
                  {{ syncing ? '⏳ 同步中...' : '🎙️ 补同步本局核心词至复习池' }}
                </button>
              </div>
              <p v-if="syncNotice" class="sync-notice-text">{{ syncNotice }}</p>
            </div>
          </section>

          <!-- 未结案状态摘要 -->
          <section v-else class="replay-incomplete-banner">
            <strong>{{ detail.status === 'active' ? '⏳ 本局尚未结案（进行中）' : '📁 本局未完成即结束（已归档）' }}</strong>
            <p>已完成 {{ detail.round || 0 }}/3 回合 · 已核验事实 {{ (detail.factsVerified || []).length }} 项 · 命中词块 {{ (detail.allWeaponsHit || []).length }} 个</p>
          </section>

          <!-- 2. 命中词块总览 -->
          <section v-if="detail.allWeaponsHit && detail.allWeaponsHit.length > 0" class="replay-weapons-strip">
            <span class="rw-label">⚔️ 命中核心表达：</span>
            <div class="rw-chips">
              <span v-for="w in detail.allWeaponsHit" :key="w" class="rw-chip">{{ w }}</span>
            </div>
          </section>

          <!-- 3. 完整对话回放 -->
          <section class="replay-transcript-section">
            <div class="rts-head">
              <h3>📜 完整交涉对白回放</h3>
              <small>共 {{ (detail.history?.length || 0) + (detail.openingLine ? 1 : 0) }} 条发言</small>
            </div>

            <div class="transcript-list">
              <!-- 开场白 -->
              <div v-if="detail.openingLine" class="turn-bubble is-npc">
                <div class="tb-top">
                  <span class="tb-speaker">👔 {{ detail.npcName || 'Arthur' }} · 开场对白</span>
                  <button
                    type="button"
                    class="mini-tts-btn"
                    :class="{ playing: playingKey === 'opening' }"
                    @click="playAudio(detail.openingLine!, 'opening')"
                  >
                    {{ loadingAudioKey === 'opening' ? '⏳' : (playingKey === 'opening' ? '⏹ 停止' : '🔊 朗读') }}
                  </button>
                </div>
                <p class="tb-text">“{{ detail.openingLine }}”</p>
              </div>

              <!-- 每轮对白 -->
              <div
                v-for="(turn, idx) in detail.history || []"
                :key="idx"
                class="turn-bubble"
                :class="turn.role === 'user' ? 'is-user' : 'is-npc'"
              >
                <div class="tb-top">
                  <span class="tb-speaker">
                    {{
                      turn.role === 'user'
                        ? `👤 你 · 第 ${turn.round} 回合`
                        : `👔 ${detail.npcName || 'Arthur'} · 第 ${turn.round} 回合`
                    }}
                  </span>

                  <div class="tb-badges">
                    <span v-if="turn.role === 'user'" class="mode-badge">
                      {{ inputModeLabel(turn.inputMode, turn.isVoiceInput) }}
                    </span>
                    <span v-else-if="turn.emotion" class="emotion-badge" :class="turn.emotion">
                      {{ emotionLabel(turn.emotion) }}
                    </span>
                    <button
                      v-if="turn.role === 'assistant'"
                      type="button"
                      class="mini-tts-btn"
                      :class="{ playing: playingKey === `turn_${idx}` }"
                      @click="playAudio(turn.content, `turn_${idx}`)"
                    >
                      {{ loadingAudioKey === `turn_${idx}` ? '⏳' : (playingKey === `turn_${idx}` ? '⏹ 停止' : '🔊 朗读') }}
                    </button>
                  </div>
                </div>

                <p class="tb-text">“{{ turn.content }}”</p>

                <!-- 玩家回合评估明细 -->
                <div v-if="turn.role === 'user' && turn.evaluation" class="tb-eval">
                  <div class="tb-eval-pills">
                    <span v-if="typeof turn.evaluation.toneScore === 'number'" class="eval-pill tone">
                      🎩 礼貌 {{ turn.evaluation.toneScore }}/30
                    </span>
                    <span v-if="turn.evaluation.dynamicTag" class="eval-pill tag">
                      ⚡ {{ turn.evaluation.dynamicTag }}
                    </span>
                    <span v-if="detail.runMode === 'ng_plus' && turn.evaluation.twistAddressed === false" class="eval-pill warn">
                      ⚠️ 未直接回应突发变故
                    </span>
                    <span
                      v-for="hw in turn.evaluation.weaponsHitInTurn || []"
                      :key="hw"
                      class="eval-pill hit"
                    >
                      ✓ {{ hw }}
                    </span>
                  </div>
                  <p v-if="turn.evaluation.toneFeedback" class="tb-feedback">
                    💬 {{ turn.evaluation.toneFeedback }}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { getAvgRoleplayDetail, syncAvgRoleplayWords, type AvgHistoryDetail } from '@/api/avg'

const props = defineProps<{
  sessionId: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'synced', payload: { id: string; words: string[] }): void
}>()

const loading = ref(false)
const errorMsg = ref('')
const detail = ref<AvgHistoryDetail | null>(null)
const syncing = ref(false)
const syncNotice = ref('')

// TTS 音频播放控制
const playingKey = ref<string | null>(null)
const loadingAudioKey = ref<string | null>(null)
let currentAudio: HTMLAudioElement | null = null
const audioCache = new Map<string, string>()

const takeawaySentence = computed(() => {
  return (
    detail.value?.settlement?.oneKeyTakeaway?.nativeSentence ||
    detail.value?.settlement?.oneKeyTakeaway?.english ||
    ''
  )
})

function stopAudio() {
  if (currentAudio) {
    try {
      currentAudio.pause()
      currentAudio.currentTime = 0
    } catch {
      // ignore
    }
    currentAudio = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore
    }
  }
  playingKey.value = null
}

function speakFallback(text: string, key: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'en-GB'
    utter.rate = 0.95
    playingKey.value = key
    utter.onend = () => {
      if (playingKey.value === key) playingKey.value = null
    }
    utter.onerror = () => {
      if (playingKey.value === key) playingKey.value = null
    }
    window.speechSynthesis.speak(utter)
  } catch {
    if (playingKey.value === key) playingKey.value = null
  }
}

async function playAudio(text: string, key: string) {
  if (!text) return
  if (playingKey.value === key) {
    stopAudio()
    return
  }
  stopAudio()

  let url = audioCache.get(text)
  if (!url) {
    loadingAudioKey.value = key
    try {
      const res = await fetch('/api/avg-test/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceName: detail.value?.ttsVoice || 'Charon',
          npcId: detail.value?.npcId || 'arthur'
        })
      })
      const json = await res.json()
      if (json?.success && json.data?.audio) {
        url = json.data.audio
        if (url) audioCache.set(text, url)
      }
    } catch {
      // fallback below
    } finally {
      loadingAudioKey.value = null
    }
  }

  if (url) {
    try {
      const audio = new Audio(url)
      currentAudio = audio
      playingKey.value = key
      audio.onended = () => {
        if (playingKey.value === key) {
          playingKey.value = null
          currentAudio = null
        }
      }
      audio.onerror = () => {
        if (playingKey.value === key) {
          playingKey.value = null
          currentAudio = null
        }
      }
      await audio.play()
      return
    } catch {
      currentAudio = null
      playingKey.value = null
    }
  }

  speakFallback(text, key)
}

async function loadDetail() {
  if (!props.sessionId) {
    detail.value = null
    return
  }
  loading.value = true
  errorMsg.value = ''
  syncNotice.value = ''
  try {
    const res = await getAvgRoleplayDetail(props.sessionId)
    const body = res.data as any
    if (body?.success && body?.data) {
      detail.value = body.data
    } else {
      errorMsg.value = body?.message || '未能读取该条角色扮演记录'
    }
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.message || err?.message || '加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

async function handleSyncWords() {
  if (!detail.value || syncing.value) return
  syncing.value = true
  syncNotice.value = ''
  try {
    const res = await syncAvgRoleplayWords({
      sessionKey: detail.value.sessionKey,
      chapter: detail.value.chapter,
      takeaway: takeawaySentence.value
    })
    const body = res.data as any
    if (body?.success && body?.data) {
      const words = (body.data.syncedWords || []).map((w: any) => w.word || w).filter(Boolean)
      detail.value.syncedWords = words
      syncNotice.value = body.data.message || `已同步 ${words.length} 个核心词至复习池`
      emit('synced', { id: detail.value._id, words })
    } else {
      syncNotice.value = body?.message || '同步失败'
    }
  } catch (err: any) {
    syncNotice.value = err?.response?.data?.message || '同步请求失败，请检查网络'
  } finally {
    syncing.value = false
  }
}

function handleClose() {
  stopAudio()
  emit('close')
}

function statusLabel(status: string) {
  if (status === 'completed') return '已结案'
  if (status === 'abandoned') return '未完归档'
  return '进行中'
}

function inputModeLabel(mode?: string, isVoice?: boolean) {
  if (isVoice || mode === 'voice') return '🎙️ 语音输入'
  if (mode === 'cards') return '🎴 策略卡牌'
  return '⌨️ 自由键入'
}

function emotionLabel(emotion?: string) {
  switch (emotion) {
    case 'pleased':
      return '🎩 欣然认可'
    case 'skeptical':
      return '🤨 挑眉审视'
    case 'annoyed':
      return '💢 明显不满'
    default:
      return '👔 一丝不苟'
  }
}

function formatDateTime(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

watch(
  () => props.sessionId,
  (id) => {
    stopAudio()
    if (id) {
      loadDetail()
    } else {
      detail.value = null
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  stopAudio()
})
</script>

<style scoped>
.avg-replay-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(18, 28, 25, 0.62);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.avg-replay-dialog {
  width: min(860px, 100%);
  max-height: 90vh;
  background: #fffdf7;
  color: #24312f;
  border-radius: 26px;
  border: 1px solid rgba(36, 49, 47, 0.14);
  box-shadow: 0 28px 64px rgba(15, 23, 42, 0.28);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.replay-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 22px 26px 18px;
  background: linear-gradient(135deg, rgba(31, 138, 112, 0.08), rgba(240, 164, 58, 0.08)), #fffdf7;
  border-bottom: 1px solid rgba(36, 49, 47, 0.1);
}

.replay-kicker {
  display: inline-block;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 1px;
  color: #11614f;
  margin-bottom: 4px;
}

.replay-header h2 {
  margin: 0 0 10px;
  font-size: 21px;
  font-weight: 900;
}

.replay-subchips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.subchip {
  font-size: 12px;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.07);
  color: #46534f;
}

.subchip.mode.ng_plus {
  background: #1e293b;
  color: #fbbf24;
}

.subchip.mode.standard {
  background: #dff3e8;
  color: #11614f;
}

.subchip.status.completed {
  background: #dcfce7;
  color: #166534;
}

.subchip.status.active {
  background: #fef3c7;
  color: #92400e;
}

.subchip.status.abandoned {
  background: #f1f5f9;
  color: #64748b;
}

.replay-close-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.14);
  color: #24312f;
  font-size: 16px;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.15s ease;
}

.replay-close-btn:hover {
  background: #fee2e2;
  color: #b91c1c;
  border-color: #fca5a5;
}

.replay-state-box {
  padding: 64px 24px;
  text-align: center;
  color: #69736f;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.spinner-ring {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 3px solid rgba(31, 138, 112, 0.2);
  border-top-color: #1f8a70;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.btn-retry {
  padding: 8px 18px;
  border-radius: 999px;
  background: #1f8a70;
  color: #fff;
  font-weight: 700;
  cursor: pointer;
}

.replay-body {
  padding: 20px 26px 28px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.replay-settlement-card {
  padding: 20px 22px;
  border-radius: 20px;
  background: #ffffff;
  border: 1.5px solid rgba(36, 49, 47, 0.12);
  box-shadow: 0 10px 24px rgba(50, 59, 52, 0.06);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.replay-settlement-card.prestige-black_gold {
  background: linear-gradient(135deg, #1b2432 0%, #243146 100%);
  color: #f8fafc;
  border-color: #f59e0b;
}

.rs-top-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.rs-stars-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.rs-star {
  font-size: 20px;
  color: rgba(148, 163, 184, 0.45);
}

.rs-star.active {
  color: #f59e0b;
}

.rs-score {
  margin-left: 6px;
  font-size: 18px;
  font-weight: 900;
}

.rs-score small {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.75;
}

.replay-settlement-card h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 900;
}

.rs-stamp {
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 800;
  background: rgba(31, 138, 112, 0.12);
  color: #11614f;
}

.rs-stamp.stamp-black_gold {
  background: linear-gradient(135deg, #f59e0b, #fbbf24);
  color: #111827;
}

.rs-stamp.stamp-authentic {
  background: #e0f2fe;
  color: #0369a1;
}

.rs-stamp.stamp-assisted {
  background: #fef3c7;
  color: #92400e;
}

.rs-prestige-reason,
.rs-story-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  opacity: 0.9;
}

.rs-twist-box {
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.32);
  font-size: 13px;
}

.rs-twist-box p {
  margin: 4px 0 0;
  opacity: 0.9;
}

.rs-breakdown-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
  gap: 8px;
}

.rsb-item {
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(36, 49, 47, 0.05);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}

.replay-settlement-card.prestige-black_gold .rsb-item {
  background: rgba(255, 255, 255, 0.08);
}

.rsb-item strong {
  font-size: 15px;
}

.rsb-item.is-deduct strong {
  color: #e11d48;
}

.rs-final-quote,
.rs-takeaway-box {
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(31, 138, 112, 0.07);
  border: 1px solid rgba(31, 138, 112, 0.18);
}

.replay-settlement-card.prestige-black_gold .rs-final-quote,
.replay-settlement-card.prestige-black_gold .rs-takeaway-box {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.16);
}

.rsfq-head,
.rst-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 800;
  margin-bottom: 6px;
}

.rs-final-quote p,
.rst-sentence {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1.55;
}

.rst-note {
  margin: 6px 0 0;
  font-size: 13px;
  opacity: 0.85;
}

.rst-sync-row {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.synced-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
}

.word-chip {
  padding: 2px 9px;
  border-radius: 999px;
  background: #dff3e8;
  color: #11614f;
  font-weight: 700;
}

.btn-sync-from-replay {
  padding: 6px 14px;
  border-radius: 999px;
  background: #1f8a70;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-sync-from-replay:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.sync-notice-text {
  margin: 6px 0 0;
  font-size: 12.5px;
  font-weight: 700;
  color: #16a34a;
}

.replay-incomplete-banner {
  padding: 14px 18px;
  border-radius: 16px;
  background: #fef3c7;
  color: #92400e;
  border: 1px solid #fde68a;
}

.replay-incomplete-banner p {
  margin: 4px 0 0;
  font-size: 13px;
}

.replay-weapons-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 16px;
  border-radius: 14px;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.1);
}

.rw-label {
  font-size: 13px;
  font-weight: 800;
  color: #46534f;
}

.rw-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.rw-chip {
  padding: 3px 10px;
  border-radius: 999px;
  background: #e3edf9;
  color: #25548d;
  font-size: 12.5px;
  font-weight: 700;
}

.replay-transcript-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rts-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.rts-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 900;
}

.rts-head small {
  color: #69736f;
  font-weight: 700;
}

.transcript-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.turn-bubble {
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid rgba(36, 49, 47, 0.1);
  background: #ffffff;
}

.turn-bubble.is-user {
  background: #f2faf6;
  border-color: rgba(31, 138, 112, 0.24);
}

.tb-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.tb-speaker {
  font-size: 12.5px;
  font-weight: 800;
  color: #46534f;
}

.tb-badges {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mode-badge,
.emotion-badge {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.08);
  color: #374151;
}

.emotion-badge.pleased {
  background: #dcfce7;
  color: #166534;
}

.emotion-badge.annoyed {
  background: #fee2e2;
  color: #b91c1c;
}

.emotion-badge.skeptical {
  background: #fef3c7;
  color: #92400e;
}

.mini-tts-btn {
  padding: 3px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(31, 138, 112, 0.28);
  color: #11614f;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.mini-tts-btn.playing {
  background: #1f8a70;
  color: #ffffff;
}

.tb-text {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.6;
  color: #1f2937;
}

.tb-eval {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(31, 138, 112, 0.2);
}

.tb-eval-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.eval-pill {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}

.eval-pill.tone {
  background: #e3edf9;
  color: #25548d;
}

.eval-pill.tag {
  background: #dff3e8;
  color: #11614f;
}

.eval-pill.warn {
  background: #ffe2dc;
  color: #b91c1c;
}

.eval-pill.hit {
  background: #fef3c7;
  color: #92400e;
}

.tb-feedback {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: #52605c;
  line-height: 1.5;
}

@media (max-width: 640px) {
  .avg-replay-overlay {
    padding: 10px;
  }
  .replay-header,
  .replay-body {
    padding-left: 16px;
    padding-right: 16px;
  }
}
</style>
