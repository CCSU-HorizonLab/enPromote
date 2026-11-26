<template>
  <div class="editorial-backdrop" :class="{ 'is-night': runMode === 'ng_plus' }" :data-scene="sceneId">
    <!-- 柔和温暖的英伦精品酒店大堂插画背景，与主站暖米纸风格统一 -->
    <svg
      viewBox="0 0 1200 520"
      class="backdrop-svg"
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient :id="`${uid}-wall`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" :stop-color="runMode === 'ng_plus' ? '#1E2A38' : '#FBF6EA'" />
          <stop offset="100%" :stop-color="runMode === 'ng_plus' ? '#151E29' : '#EFE7D4'" />
        </linearGradient>
        <radialGradient :id="`${uid}-lamp`" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#F0A43A" :stop-opacity="runMode === 'ng_plus' ? '0.35' : '0.22'" />
          <stop offset="100%" stop-color="#F0A43A" stop-opacity="0" />
        </radialGradient>
      </defs>

      <!-- 墙面基底 -->
      <rect width="1200" height="520" :fill="`url(#${uid}-wall)`" />

      <!-- 半护墙板装饰线 (Wainscoting) -->
      <rect
        x="0"
        y="340"
        width="1200"
        height="180"
        :fill="runMode === 'ng_plus' ? '#18222F' : '#DCEAE3'"
        opacity="0.85"
      />
      <line
        x1="0"
        y1="340"
        x2="1200"
        y2="340"
        :stroke="runMode === 'ng_plus' ? '#36465C' : '#B7D1C5'"
        stroke-width="3"
      />

      <!-- 优雅拱形酒店夜色窗景（居中偏左构图） -->
      <g transform="translate(86, 48)" opacity="0.9">
        <path
          d="M 0 190 L 0 85 A 78 78 0 0 1 156 85 L 156 190 Z"
          :fill="runMode === 'ng_plus' ? '#121924' : '#244740'"
          :stroke="runMode === 'ng_plus' ? '#475569' : '#C59B57'"
          stroke-width="4"
        />
        <!-- 窗框格栅 -->
        <line x1="78" y1="8" x2="78" y2="190" :stroke="runMode === 'ng_plus' ? '#334155' : '#C59B57'" stroke-width="2.5" />
        <line x1="0" y1="108" x2="156" y2="108" :stroke="runMode === 'ng_plus' ? '#334155' : '#C59B57'" stroke-width="2.5" />
        <!-- 窗外新月与点点繁星 -->
        <circle cx="114" cy="54" r="11" fill="#FDE68A" opacity="0.9" />
        <circle cx="119" cy="51" r="10" :fill="runMode === 'ng_plus' ? '#121924' : '#244740'" />
        <circle cx="42" cy="64" r="2.2" fill="#FEF3C7" opacity="0.8" />
        <circle cx="56" cy="40" r="1.8" fill="#FEF3C7" opacity="0.7" />
        <circle cx="104" cy="84" r="1.8" fill="#FEF3C7" opacity="0.7" />
      </g>

      <!-- 右侧淡雅极简钥匙格柜剪影（弱化视觉干扰，把注意力留给台词） -->
      <g transform="translate(880, 62)" :opacity="runMode === 'ng_plus' ? 0.55 : 0.42">
        <rect
          x="0"
          y="0"
          width="240"
          height="146"
          rx="10"
          :fill="runMode === 'ng_plus' ? '#0F172A' : '#E2D6BE'"
          :stroke="runMode === 'ng_plus' ? '#475569' : '#C5B493'"
          stroke-width="2"
        />
        <g :fill="runMode === 'ng_plus' ? '#1E293B' : '#D2C3A3'">
          <rect x="18" y="22" width="42" height="26" rx="4" />
          <rect x="72" y="22" width="42" height="26" rx="4" />
          <rect x="126" y="22" width="42" height="26" rx="4" />
          <rect x="180" y="22" width="42" height="26" rx="4" />
          <rect x="18" y="60" width="42" height="26" rx="4" />
          <rect x="72" y="60" width="42" height="26" rx="4" />
          <rect x="126" y="60" width="42" height="26" rx="4" />
          <rect x="180" y="60" width="42" height="26" rx="4" />
          <rect x="18" y="98" width="42" height="26" rx="4" />
          <rect x="72" y="98" width="42" height="26" rx="4" />
          <rect x="126" y="98" width="42" height="26" rx="4" />
          <rect x="180" y="98" width="42" height="26" rx="4" stroke="#E0A43A" stroke-width="2" />
        </g>
      </g>

      <!-- 温暖壁灯柔和光晕 -->
      <circle cx="320" cy="140" r="140" :fill="`url(#${uid}-lamp)`" />
      <circle cx="850" cy="120" r="120" :fill="`url(#${uid}-lamp)`" />
    </svg>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue';

withDefaults(defineProps<{
  sceneId?: string;
  runMode?: 'standard' | 'ng_plus' | string;
}>(), {
  sceneId: 'scenario_hotel_01',
  runMode: 'standard'
});

const uid = `backdrop-${useId()}`;
</script>

<style scoped>
.editorial-backdrop {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
  border-radius: inherit;
}

.backdrop-svg {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
</style>
