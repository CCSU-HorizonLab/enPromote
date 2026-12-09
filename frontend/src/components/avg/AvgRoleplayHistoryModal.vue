<template>
  <Teleport to="body">
    <div v-if="visible" class="avg-history-modal-overlay" @click.self="emit('close')">
      <div class="avg-history-modal-card" role="dialog" aria-modal="true" aria-label="角色扮演历史记录">
        <header class="ahm-header">
          <div>
            <span class="ahm-kicker">ROLEPLAY HISTORY · 战绩档案</span>
            <h2>📜 角色扮演历史记录与对白回放</h2>
          </div>
          <button type="button" class="ahm-close-btn" @click="emit('close')" aria-label="关闭历史记录">✕</button>
        </header>

        <div class="ahm-body">
          <AvgRoleplayHistoryPanel
            :is-logged-in="isLoggedIn"
            :chapter="chapter"
            :compact="true"
            :refresh-trigger="refreshTrigger"
            @go-to-login="emit('goToLogin')"
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import AvgRoleplayHistoryPanel from './AvgRoleplayHistoryPanel.vue'

const props = withDefaults(
  defineProps<{
    visible: boolean
    isLoggedIn?: boolean
    chapter?: string
  }>(),
  {
    isLoggedIn: true,
    chapter: ''
  }
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'goToLogin'): void
}>()

const refreshTrigger = ref(0)

watch(
  () => props.visible,
  (open) => {
    if (open) {
      refreshTrigger.value += 1
    }
  }
)
</script>

<style scoped>
.avg-history-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1100;
  background: rgba(18, 28, 25, 0.56);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.avg-history-modal-card {
  width: min(820px, 100%);
  max-height: 88vh;
  background: #f7f4ea;
  color: #24312f;
  border-radius: 24px;
  border: 1px solid rgba(36, 49, 47, 0.14);
  box-shadow: 0 24px 56px rgba(15, 23, 42, 0.28);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.ahm-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding: 20px 24px 16px;
  background: #fffdf7;
  border-bottom: 1px solid rgba(36, 49, 47, 0.1);
}

.ahm-kicker {
  display: block;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 1px;
  color: #11614f;
  margin-bottom: 4px;
}

.ahm-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
}

.ahm-close-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.14);
  color: #24312f;
  font-size: 16px;
  cursor: pointer;
}

.ahm-close-btn:hover {
  background: #fee2e2;
  color: #b91c1c;
}

.ahm-body {
  padding: 18px 24px 24px;
  overflow-y: auto;
}

@media (max-width: 640px) {
  .avg-history-modal-overlay {
    padding: 10px;
  }
  .ahm-header,
  .ahm-body {
    padding-left: 14px;
    padding-right: 14px;
  }
}
</style>
