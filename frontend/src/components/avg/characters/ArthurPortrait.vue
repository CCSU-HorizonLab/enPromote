<template>
  <svg
    viewBox="0 0 320 340"
    class="arthur-flat-svg"
    :class="[`emotion-${emotion}`, { 'is-speaking': speaking, 'is-thinking': thinking }]"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    :aria-label="`${nameTag} (${roleTag}) - ${emotion}`"
  >
    <defs>
      <clipPath :id="`${uid}-stage-clip`">
        <rect x="0" y="0" width="320" height="340" rx="18" />
      </clipPath>
    </defs>

    <g :clip-path="`url(#${uid}-stage-clip)`">
      <!-- 1. 简约柔和的背板光圈（随情绪温柔切换，无刺眼霓虹） -->
      <circle cx="160" cy="176" r="126" :fill="auraFill" class="aura-circle" />
      <circle cx="160" cy="176" r="102" fill="none" :stroke="auraStroke" stroke-width="1.5" stroke-dasharray="5 5" opacity="0.55" />

      <!-- 2. 身体着装：几何扁平插画风深墨绿英伦管家西装 -->
      <g class="arthur-body-group">
        <!-- 西装肩身 -->
        <path
          d="M 48 340 L 60 258 Q 68 220 116 212 L 204 212 Q 252 220 260 258 L 272 340 Z"
          fill="#1B3B35"
        />
        <!-- 右半侧极简双色赛璐璐明暗分割 -->
        <path
          d="M 160 212 L 204 212 Q 252 220 260 258 L 272 340 L 160 340 Z"
          fill="#142E29"
        />

        <!-- 简洁温润的米白衬衫 V 领 -->
        <polygon points="128,212 192,212 160,295" fill="#FFFDF7" />

        <!-- 干净利落的酒红领结/领带（几何绘本感） -->
        <path d="M 152 226 L 168 226 L 173 290 L 160 306 L 147 290 Z" fill="#C44D3B" />
        <rect x="150" y="218" width="20" height="12" rx="4" fill="#9E3727" />
        <rect x="148" y="258" width="24" height="4" rx="2" fill="#E8B04B" />

        <!-- 利落翻领剪影 -->
        <polygon points="128,212 108,242 134,274 152,295" fill="#234A43" />
        <polygon points="192,212 212,242 186,274 168,295" fill="#183630" />

        <!-- 胸前干净的圆角黄铜名牌 -->
        <g transform="translate(194, 250)">
          <rect x="0" y="0" width="48" height="20" rx="5" fill="#F0B94C" />
          <text x="24" y="10.5" font-size="6.8" font-weight="900" font-family="system-ui, sans-serif" fill="#3D2607" text-anchor="middle" letter-spacing="0.4">
            {{ nameTag }}
          </text>
          <text x="24" y="17" font-size="4.4" font-weight="700" font-family="system-ui, sans-serif" fill="#6E460E" text-anchor="middle">
            MANAGER
          </text>
        </g>

        <!-- 胸袋小白巾 -->
        <polygon points="200,238 208,229 216,238 224,230 230,238" fill="#FFFDF7" />

        <!-- 情绪道具：折服赞许时递出极简 VIP 黑金房卡 + 星芒 -->
        <g v-if="emotion === 'pleased'" class="pleased-card-pop">
          <g transform="translate(56, 254) rotate(-10)">
            <rect x="0" y="0" width="66" height="42" rx="6" fill="#24312F" stroke="#F0B94C" stroke-width="2.2" />
            <rect x="7" y="14" width="10" height="7" rx="1.5" fill="#F0B94C" />
            <text x="39" y="19" font-size="6.8" font-weight="900" fill="#FCD34D" text-anchor="middle" font-family="system-ui, sans-serif">
              VIP SUITE
            </text>
            <text x="39" y="30" font-size="6.5" font-weight="800" fill="#FFFDF7" text-anchor="middle">
              ★ ★ ★
            </text>
          </g>
          <!-- 简笔高光小星星 -->
          <path d="M 48 242 L 50 236 L 52 242 L 58 244 L 52 246 L 50 252 L 48 246 L 42 244 Z" fill="#F0A43A" />
        </g>
      </g>

      <!-- 3. 头部：干净极简绘本造型（零写实皱纹、零渐变肌理、无恐怖谷） -->
      <g class="arthur-head-pose">
        <!-- 脖子 -->
        <rect x="142" y="182" width="36" height="36" rx="12" fill="#E8C2A2" />

        <!-- 圆润几何双耳 -->
        <circle cx="96" cy="142" r="12" fill="#F0CCA8" />
        <circle cx="224" cy="142" r="12" fill="#E8C09B" />

        <!-- 脸部轮廓（纯色扁平温润造型） -->
        <rect x="100" y="72" width="120" height="126" rx="54" fill="#F8DEC4" />

        <!-- 淡淡的卡通腮红点缀（增加亲和绘本感，消除僵硬感） -->
        <ellipse cx="122" cy="154" rx="10" ry="5.5" :fill="emotion === 'annoyed' ? '#E9685B' : '#F2A98E'" opacity="0.35" />
        <ellipse cx="198" cy="154" rx="10" ry="5.5" :fill="emotion === 'annoyed' ? '#E9685B' : '#F2A98E'" opacity="0.35" />

        <!-- 简约银灰分头发型（大块面几何造型） -->
        <path
          d="M 96 130
             C 92 78 124 50 164 50
             C 202 50 226 78 222 126
             C 212 104 192 94 166 94
             C 146 94 134 102 126 98
             C 116 106 104 114 96 130 Z"
          fill="#64748B"
        />
        <!-- 一抹俏皮银白挑染流线 -->
        <path
          d="M 136 62 Q 168 54 196 70 Q 170 64 138 72 Z"
          fill="#CBD5E1"
        />

        <!-- 极简圆点/弯弧插画眼眸（无眼白/瞳孔/眼袋，彻底告别恐怖谷） -->
        <g v-if="emotion === 'pleased'" class="eyes-pleased">
          <!-- 开心弯弯笑眼 -->
          <path d="M 126 136 Q 136 126 146 136" fill="none" stroke="#24312F" stroke-width="4" stroke-linecap="round" />
          <path d="M 174 136 Q 184 126 194 136" fill="none" stroke="#24312F" stroke-width="4" stroke-linecap="round" />
        </g>
        <g v-else-if="emotion === 'skeptical'" class="eyes-skeptical">
          <!-- 审视半眯左眼 + 专注右眼 -->
          <circle cx="136" cy="136" r="5.5" fill="#24312F" />
          <circle cx="138" cy="134" r="1.8" fill="#FFFFFF" />
          <rect x="128" y="128" width="16" height="5" rx="2" fill="#F8DEC4" />
          <circle cx="184" cy="135" r="5.8" fill="#24312F" />
          <circle cx="186" cy="133" r="1.9" fill="#FFFFFF" />
        </g>
        <g v-else class="eyes-calm">
          <!-- 纯净大圆眼点 + 一点灵动高光 -->
          <circle cx="136" cy="135" r="5.8" fill="#24312F" />
          <circle cx="138" cy="133" r="2" fill="#FFFFFF" />
          <circle cx="184" cy="135" r="5.8" fill="#24312F" />
          <circle cx="186" cy="133" r="2" fill="#FFFFFF" />
        </g>

        <!-- 标志性圆框金丝眼镜（清透有型） -->
        <g>
          <circle cx="136" cy="135" r="18" fill="rgba(255, 253, 247, 0.25)" stroke="#D99B26" stroke-width="3" />
          <circle cx="184" cy="135" r="18" fill="rgba(255, 253, 247, 0.25)" stroke="#D99B26" stroke-width="3" />
          <path d="M 154 134 Q 160 130 166 134" fill="none" stroke="#D99B26" stroke-width="2.8" stroke-linecap="round" />
          <line x1="104" y1="133" x2="118" y2="134" stroke="#D99B26" stroke-width="2.5" stroke-linecap="round" />
          <line x1="202" y1="134" x2="216" y2="133" stroke="#D99B26" stroke-width="2.5" stroke-linecap="round" />
          <!-- 简笔镜片高光 -->
          <line x1="126" y1="127" x2="132" y2="122" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.7" />
          <line x1="174" y1="127" x2="180" y2="122" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.7" />
        </g>

        <!-- 卡通圆润小鼻头 -->
        <path d="M 158 144 Q 160 151 164 148" fill="none" stroke="#D49E76" stroke-width="2.8" stroke-linecap="round" />

        <!-- 可爱优雅的双瓣几何银灰八字胡 -->
        <path
          d="M 160 162
             C 150 154 136 161 136 168
             C 145 170 154 166 160 164
             C 166 166 175 170 184 168
             C 184 161 170 154 160 162 Z"
          fill="#94A3B8"
        />

        <!-- 简洁表情嘴巴 -->
        <g class="arthur-mouth">
          <path
            v-if="emotion === 'pleased'"
            d="M 149 173 Q 160 184 171 173"
            fill="none"
            stroke="#8C4F3E"
            stroke-width="3.2"
            stroke-linecap="round"
          />
          <path
            v-else-if="emotion === 'annoyed'"
            d="M 150 178 Q 160 172 170 178"
            fill="none"
            stroke="#8C4F3E"
            stroke-width="3.2"
            stroke-linecap="round"
          />
          <path
            v-else-if="emotion === 'skeptical'"
            d="M 151 176 Q 161 174 170 173"
            fill="none"
            stroke="#8C4F3E"
            stroke-width="3"
            stroke-linecap="round"
          />
          <path
            v-else
            d="M 152 175 Q 160 177 168 175"
            fill="none"
            stroke="#8C4F3E"
            stroke-width="3"
            stroke-linecap="round"
          />
        </g>

        <!-- 情绪眉毛（清晰好懂的插画眉形） -->
        <g v-if="emotion === 'skeptical'">
          <path d="M 122 110 Q 136 101 150 110" fill="none" stroke="#475569" stroke-width="4" stroke-linecap="round" />
          <path d="M 171 116 Q 184 114 196 117" fill="none" stroke="#475569" stroke-width="4" stroke-linecap="round" />
        </g>
        <g v-else-if="emotion === 'annoyed'">
          <path d="M 124 110 L 149 118" fill="none" stroke="#334155" stroke-width="4.2" stroke-linecap="round" />
          <path d="M 196 110 L 171 118" fill="none" stroke="#334155" stroke-width="4.2" stroke-linecap="round" />
          <!-- 漫画风生气小十字符号 -->
          <path d="M 218 76 Q 223 82 228 76 M 218 88 Q 223 82 228 88" fill="none" stroke="#E9685B" stroke-width="2.4" stroke-linecap="round" />
        </g>
        <g v-else-if="emotion === 'pleased'">
          <path d="M 124 111 Q 136 105 148 111" fill="none" stroke="#475569" stroke-width="3.8" stroke-linecap="round" />
          <path d="M 172 111 Q 184 105 196 111" fill="none" stroke="#475569" stroke-width="3.8" stroke-linecap="round" />
        </g>
        <g v-else>
          <path d="M 124 113 Q 136 109 148 113" fill="none" stroke="#475569" stroke-width="3.8" stroke-linecap="round" />
          <path d="M 172 113 Q 184 109 196 113" fill="none" stroke="#475569" stroke-width="3.8" stroke-linecap="round" />
        </g>
      </g>
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';

export type ArthurEmotion = 'neutral' | 'skeptical' | 'annoyed' | 'pleased' | string;

const props = withDefaults(defineProps<{
  emotion?: ArthurEmotion;
  speaking?: boolean;
  thinking?: boolean;
  nameTag?: string;
  roleTag?: string;
  cardBrand?: string;
}>(), {
  emotion: 'neutral',
  speaking: false,
  thinking: false,
  nameTag: 'ARTHUR',
  roleTag: 'DUTY MANAGER',
  cardBrand: 'ROYAL GARDEN'
});

const uid = `arthur-flat-${useId()}`;

const auraFill = computed(() => {
  switch (props.emotion) {
    case 'pleased':
      return '#DFF3E8';
    case 'annoyed':
      return '#FFE2DC';
    case 'skeptical':
      return '#FFF1CF';
    default:
      return '#E3EDF9';
  }
});

const auraStroke = computed(() => {
  switch (props.emotion) {
    case 'pleased':
      return '#1F8A70';
    case 'annoyed':
      return '#E9685B';
    case 'skeptical':
      return '#F0A43A';
    default:
      return '#4277B8';
  }
});
</script>

<style scoped>
.arthur-flat-svg {
  width: 100%;
  max-width: 280px;
  height: auto;
  display: block;
  margin: 0 auto;
}

.aura-circle {
  transition: fill 0.35s ease;
}

.arthur-head-pose {
  transform-box: fill-box;
  transform-origin: center bottom;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.arthur-flat-svg.emotion-skeptical .arthur-head-pose {
  transform: rotate(-3deg);
}
.arthur-flat-svg.emotion-annoyed .arthur-head-pose {
  transform: translateY(2px);
}
.arthur-flat-svg.emotion-pleased .arthur-head-pose {
  transform: rotate(2deg) translateY(-2px);
}
.arthur-flat-svg.is-thinking .arthur-head-pose {
  transform: rotate(-4deg);
}

/* 说话时轻快微微点头/嘴型脉冲，不使用恐怖谷式眨眼 */
.arthur-flat-svg.is-speaking .arthur-mouth {
  transform-box: fill-box;
  transform-origin: center center;
  animation: flatSpeakBounce 0.36s ease-in-out infinite alternate;
}

.pleased-card-pop {
  transform-box: fill-box;
  transform-origin: center center;
  animation: cardPopIn 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes flatSpeakBounce {
  0% { transform: scaleY(0.88); }
  100% { transform: scaleY(1.22); }
}

@keyframes cardPopIn {
  from {
    opacity: 0;
    transform: translate(-8px, 14px) scale(0.9);
  }
  to {
    opacity: 1;
    transform: translate(0, 0) scale(1);
  }
}
</style>
