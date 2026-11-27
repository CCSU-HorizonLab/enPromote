<template>
  <div class="npc-stage-wrapper" :class="[emotion, { 'is-speaking': speaking, 'is-thinking': thinking }]">
    <div class="portrait-frame">
      <component
        :is="activePortraitComponent"
        :emotion="emotion"
        :speaking="speaking"
        :thinking="thinking"
        :name-tag="badgeName"
        :role-tag="badgeRole"
        :npc-name="npcName"
        :npc-title="npcTitle"
      />
    </div>

    <div class="npc-emotion-pill" :class="emotion">
      <span class="pill-dot"></span>
      <span>{{ emotionText }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h } from 'vue';
import ArthurPortrait from './characters/ArthurPortrait.vue';

const props = withDefaults(defineProps<{
  npcId?: string;
  emotion?: string;
  speaking?: boolean;
  thinking?: boolean;
  npcName?: string;
  npcTitle?: string;
}>(), {
  npcId: 'arthur',
  emotion: 'neutral',
  speaking: false,
  thinking: false,
  npcName: 'Arthur Pendelton',
  npcTitle: 'Duty Manager'
});

const GenericNpcFallback = defineComponent({
  name: 'GenericNpcFallback',
  props: {
    npcName: { type: String, default: 'NPC' },
    npcTitle: { type: String, default: '' }
  },
  setup(fallbackProps) {
    return () =>
      h('svg', { viewBox: '0 0 320 340', class: 'generic-flat-svg' }, [
        h('circle', { cx: 160, cy: 170, r: 118, fill: '#E3EDF9' }),
        h('path', { d: 'M 64 340 Q 82 225 160 225 Q 238 225 256 340 Z', fill: '#1F8A70' }),
        h('circle', { cx: 160, cy: 138, r: 54, fill: '#F8DEC4' }),
        h(
          'text',
          { x: 160, y: 292, 'font-size': 15, 'font-weight': 800, fill: '#FFFDF7', 'text-anchor': 'middle' },
          fallbackProps.npcName
        )
      ]);
  }
});

const PORTRAIT_REGISTRY: Record<string, any> = {
  arthur: ArthurPortrait
};

const activePortraitComponent = computed(() => {
  const key = String(props.npcId || 'arthur').toLowerCase();
  return PORTRAIT_REGISTRY[key] || GenericNpcFallback;
});

const badgeName = computed(() => {
  const firstWord = String(props.npcName || 'ARTHUR').trim().split(/\s+/)[0];
  return firstWord.toUpperCase().slice(0, 12);
});

const badgeRole = computed(() => {
  if (props.npcId === 'arthur') return 'DUTY MANAGER';
  return String(props.npcTitle || 'STAFF').toUpperCase().slice(0, 18);
});

const emotionText = computed(() => {
  if (props.thinking) return '正在权衡回应...';
  switch (props.emotion) {
    case 'pleased':
      return '欣然认可 · 态度融冰';
    case 'skeptical':
      return '挑眉审视 · 谨慎核查';
    case 'annoyed':
      return '眉头紧锁 · 明显不满';
    default:
      return '一丝不苟 · 照章接待';
  }
});
</script>

<style scoped>
.npc-stage-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  max-width: 280px;
  margin: 0 auto;
  position: relative;
}

.portrait-frame {
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: flex-end;
}

.generic-flat-svg {
  width: 100%;
  max-width: 280px;
  height: auto;
  display: block;
}

.npc-emotion-pill {
  margin-top: 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 13px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: #ffffff;
  color: #24312f;
  border: 1px solid rgba(36, 49, 47, 0.12);
  box-shadow: 0 6px 16px rgba(36, 49, 47, 0.08);
  transition: all 0.25s ease;
}

.pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4277b8;
}

.npc-emotion-pill.skeptical {
  background: #fff8e7;
  color: #9a5b13;
  border-color: rgba(240, 164, 58, 0.4);
}
.npc-emotion-pill.skeptical .pill-dot {
  background: #f0a43a;
}

.npc-emotion-pill.annoyed {
  background: #fff0ed;
  color: #b4362a;
  border-color: rgba(233, 104, 91, 0.45);
}
.npc-emotion-pill.annoyed .pill-dot {
  background: #e9685b;
}

.npc-emotion-pill.pleased {
  background: #e6f6ee;
  color: #11614f;
  border-color: rgba(31, 138, 112, 0.4);
}
.npc-emotion-pill.pleased .pill-dot {
  background: #1f8a70;
}
</style>
