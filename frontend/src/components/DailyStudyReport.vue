<template>
  <div class="daily-report-container">
    <!-- 头部区域 -->
    <div class="report-header">
      <div class="header-content">
        <h2 class="report-title">每日学习报告</h2>
        <div class="date-selector">
          <button class="date-btn" @click="changeDate(-1)">
            <span class="btn-icon">◀</span>
          </button>
          <div class="current-date">{{ formatDate(selectedDate) }}</div>
          <button class="date-btn" @click="changeDate(1)" :disabled="isToday">
            <span class="btn-icon">▶</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 学习总览卡片 -->
    <div class="overview-cards">
      <div class="overview-card">
        <div class="card-icon">⏱️</div>
        <div class="card-content">
          <div class="card-value">{{ formatTime(reportData.totalStudyTime) }}</div>
          <div class="card-label">学习时长</div>
        </div>
      </div>
      <div class="overview-card">
        <div class="card-icon">📚</div>
        <div class="card-content">
          <div class="card-value">{{ reportData.wordsLearned.newWords + reportData.wordsLearned.reviewWords }}</div>
          <div class="card-label">学习单词</div>
        </div>
      </div>
      <div class="overview-card">
        <div class="card-icon">📊</div>
        <div class="card-content">
          <div class="card-value">{{ reportData.practiceStats.spellingAccuracy }}%</div>
          <div class="card-label">正确率</div>
        </div>
      </div>
      <div class="overview-card">
        <div class="card-icon">🔥</div>
        <div class="card-content">
          <div class="card-value">{{ reportData.achievements.continuousDays }}</div>
          <div class="card-label">连续天数</div>
        </div>
      </div>
    </div>

    <!-- 学习效率卡片 -->
    <div class="overview-cards">
      <div class="overview-card">
        <div class="card-icon">⚡</div>
        <div class="card-content">
          <div class="card-value">{{ reportData.efficiency.wordsPerMinute.toFixed(2) }}</div>
          <div class="card-label">单词/分钟</div>
        </div>
      </div>
      <div class="overview-card">
        <div class="card-icon">🎯</div>
        <div class="card-content">
          <div class="card-value">{{ (reportData.efficiency.masteryRate * 100).toFixed(1) }}%</div>
          <div class="card-label">掌握率</div>
        </div>
      </div>
      <div class="overview-card">
        <div class="card-icon">📈</div>
        <div class="card-content">
          <div class="card-value">{{ reportData.efficiency.masterySpeed.toFixed(3) }}</div>
          <div class="card-label">掌握速度</div>
        </div>
      </div>
    </div>

    <!-- 历史对比 -->
    <div class="comparison-section" v-if="hasEfficiencyData">
      <div class="section-header">
        <h3 class="section-title">历史对比</h3>
      </div>
      <div class="comparison-cards">
        <div class="comparison-card">
          <div class="comparison-title">上周</div>
          <div class="comparison-item">
            <span class="comparison-label">单词/分钟</span>
            <span class="comparison-value">{{ historicalComparison.lastWeek.wordsPerMinute.toFixed(2) }}</span>
            <span :class="getComparisonClass(reportData.efficiency.wordsPerMinute, historicalComparison.lastWeek.wordsPerMinute)">
              {{ getComparisonArrow(reportData.efficiency.wordsPerMinute, historicalComparison.lastWeek.wordsPerMinute) }}
            </span>
          </div>
          <div class="comparison-item">
            <span class="comparison-label">掌握率</span>
            <span class="comparison-value">{{ (historicalComparison.lastWeek.masteryRate * 100).toFixed(1) }}%</span>
            <span :class="getComparisonClass(reportData.efficiency.masteryRate, historicalComparison.lastWeek.masteryRate)">
              {{ getComparisonArrow(reportData.efficiency.masteryRate, historicalComparison.lastWeek.masteryRate) }}
            </span>
          </div>
          <div class="comparison-item">
            <span class="comparison-label">掌握速度</span>
            <span class="comparison-value">{{ historicalComparison.lastWeek.masterySpeed.toFixed(3) }}</span>
            <span :class="getComparisonClass(reportData.efficiency.masterySpeed, historicalComparison.lastWeek.masterySpeed)">
              {{ getComparisonArrow(reportData.efficiency.masterySpeed, historicalComparison.lastWeek.masterySpeed) }}
            </span>
          </div>
        </div>
        <div class="comparison-card">
          <div class="comparison-title">上月</div>
          <div class="comparison-item">
            <span class="comparison-label">单词/分钟</span>
            <span class="comparison-value">{{ historicalComparison.lastMonth.wordsPerMinute.toFixed(2) }}</span>
            <span :class="getComparisonClass(reportData.efficiency.wordsPerMinute, historicalComparison.lastMonth.wordsPerMinute)">
              {{ getComparisonArrow(reportData.efficiency.wordsPerMinute, historicalComparison.lastMonth.wordsPerMinute) }}
            </span>
          </div>
          <div class="comparison-item">
            <span class="comparison-label">掌握率</span>
            <span class="comparison-value">{{ (historicalComparison.lastMonth.masteryRate * 100).toFixed(1) }}%</span>
            <span :class="getComparisonClass(reportData.efficiency.masteryRate, historicalComparison.lastMonth.masteryRate)">
              {{ getComparisonArrow(reportData.efficiency.masteryRate, historicalComparison.lastMonth.masteryRate) }}
            </span>
          </div>
          <div class="comparison-item">
            <span class="comparison-label">掌握速度</span>
            <span class="comparison-value">{{ historicalComparison.lastMonth.masterySpeed.toFixed(3) }}</span>
            <span :class="getComparisonClass(reportData.efficiency.masterySpeed, historicalComparison.lastMonth.masterySpeed)">
              {{ getComparisonArrow(reportData.efficiency.masterySpeed, historicalComparison.lastMonth.masterySpeed) }}
            </span>
          </div>
        </div>
        <div class="comparison-card">
          <div class="comparison-title">历史平均</div>
          <div class="comparison-item">
            <span class="comparison-label">单词/分钟</span>
            <span class="comparison-value">{{ historicalComparison.allTime.wordsPerMinute.toFixed(2) }}</span>
            <span :class="getComparisonClass(reportData.efficiency.wordsPerMinute, historicalComparison.allTime.wordsPerMinute)">
              {{ getComparisonArrow(reportData.efficiency.wordsPerMinute, historicalComparison.allTime.wordsPerMinute) }}
            </span>
          </div>
          <div class="comparison-item">
            <span class="comparison-label">掌握率</span>
            <span class="comparison-value">{{ (historicalComparison.allTime.masteryRate * 100).toFixed(1) }}%</span>
            <span :class="getComparisonClass(reportData.efficiency.masteryRate, historicalComparison.allTime.masteryRate)">
              {{ getComparisonArrow(reportData.efficiency.masteryRate, historicalComparison.allTime.masteryRate) }}
            </span>
          </div>
          <div class="comparison-item">
            <span class="comparison-label">掌握速度</span>
            <span class="comparison-value">{{ historicalComparison.allTime.masterySpeed.toFixed(3) }}</span>
            <span :class="getComparisonClass(reportData.efficiency.masterySpeed, historicalComparison.allTime.masterySpeed)">
              {{ getComparisonArrow(reportData.efficiency.masterySpeed, historicalComparison.allTime.masterySpeed) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 学习时长分布 -->
    <div class="chart-section">
      <div class="section-header">
        <h3 class="section-title">学习时长分布</h3>
      </div>
      <div class="chart-container">
        <div class="chart-placeholder" v-if="!hasChartData">
          <div class="placeholder-icon">📊</div>
          <div class="placeholder-text">暂无数据</div>
        </div>
        <div v-else class="donut-chart">
          <div class="donut-segment" 
               v-for="(segment, index) in chartSegments" 
               :key="index"
               :style="segment.style">
          </div>
          <div class="donut-center">
            <div class="center-value">{{ formatTime(reportData.totalStudyTime) }}</div>
            <div class="center-label">总时长</div>
          </div>
        </div>
      </div>
      <div class="chart-legend" v-if="hasChartData">
        <div class="legend-item" v-for="(item, index) in legendItems" :key="index">
          <div class="legend-color" :style="{ backgroundColor: item.color }"></div>
          <div class="legend-label">{{ item.label }}</div>
          <div class="legend-value">{{ formatTime(item.value) }}</div>
        </div>
      </div>
    </div>

    <!-- 学习进度趋势 -->
    <div class="chart-section">
      <div class="section-header">
        <h3 class="section-title">学习进度趋势</h3>
        <div class="trend-selector">
          <button 
            class="trend-btn" 
            :class="{ active: trendPeriod === 7 }"
            @click="trendPeriod = 7">
            7天
          </button>
          <button 
            class="trend-btn" 
            :class="{ active: trendPeriod === 30 }"
            @click="trendPeriod = 30">
            30天
          </button>
        </div>
      </div>
      <div class="chart-container trend-chart-container">
        <div class="chart-placeholder" v-if="!hasTrendData">
          <div class="placeholder-icon">📈</div>
          <div class="placeholder-text">暂无数据</div>
        </div>
        <div v-else class="trend-chart-card">
          <div class="trend-chart-summary">
            <span>最高 {{ maxStudyTime }} 分钟</span>
            <strong>{{ latestStudyTime }} 分钟</strong>
          </div>
          <svg class="trend-svg" viewBox="0 0 100 70" preserveAspectRatio="xMidYMid meet" role="img" aria-label="学习进度趋势">
            <defs>
              <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" :stop-color="chartColors.primary" stop-opacity="0.6" />
                <stop offset="100%" :stop-color="chartColors.primary" stop-opacity="1" />
              </linearGradient>
              <linearGradient id="areaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" :stop-color="chartColors.primary" stop-opacity="0.3" />
                <stop offset="100%" :stop-color="chartColors.primary" stop-opacity="0" />
              </linearGradient>
              <filter id="shadow">
                <feDropShadow dx="0" dy="2" stdDeviation="2" :flood-color="chartColors.primary" flood-opacity="0.3" />
              </filter>
            </defs>
            <g class="trend-grid">
              <line v-for="line in chartGridLines" :key="`study-grid-${line}`" x1="6" :y1="line" x2="94" :y2="line" />
            </g>
            <polygon
              :points="areaPoints"
              fill="url(#areaGradient)"
            />
            <polyline
              :points="trendLinePoints"
              fill="none"
              stroke="url(#lineGradient)"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              filter="url(#shadow)"
            />
            <circle
              v-for="(point, index) in trendPoints"
              :key="index"
              :cx="point.x"
              :cy="point.y"
              r="2.4"
              :fill="chartColors.primary"
              stroke="white"
              stroke-width="1.2"
              class="trend-point"
            >
              <title>{{ trendPoints[index].value }}分钟</title>
            </circle>
          </svg>
          <div class="chart-labels">
            <div 
              class="chart-label" 
              v-for="(label, index) in trendLabels" 
              :key="index"
              :style="{ left: label.x + '%' }">
              {{ label.text }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 学习效率趋势 -->
    <div class="chart-section">
      <div class="section-header">
        <h3 class="section-title">学习效率趋势</h3>
        <div class="trend-selector">
          <button
            class="trend-btn"
            :class="{ active: trendPeriod === 7 }"
            @click="trendPeriod = 7">
            7天
          </button>
          <button
            class="trend-btn"
            :class="{ active: trendPeriod === 30 }"
            @click="trendPeriod = 30">
            30天
          </button>
        </div>
      </div>
      <div class="chart-container trend-chart-container">
        <div class="chart-placeholder" v-if="!hasEfficiencyTrendData">
          <div class="placeholder-icon">📊</div>
          <div class="placeholder-text">暂无数据</div>
        </div>
        <div v-else class="trend-chart-card">
          <div class="trend-chart-summary">
            <span>最高 {{ maxWordsPerMinute.toFixed(2) }} 词/分钟</span>
            <strong>{{ latestWordsPerMinute.toFixed(2) }}</strong>
          </div>
          <svg class="trend-svg" viewBox="0 0 100 70" preserveAspectRatio="xMidYMid meet" role="img" aria-label="学习效率趋势">
            <defs>
              <linearGradient id="efficiencyLineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" :stop-color="chartColors.secondary" stop-opacity="0.6" />
                <stop offset="100%" :stop-color="chartColors.secondary" stop-opacity="1" />
              </linearGradient>
              <linearGradient id="efficiencyAreaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" :stop-color="chartColors.secondary" stop-opacity="0.3" />
                <stop offset="100%" :stop-color="chartColors.secondary" stop-opacity="0" />
              </linearGradient>
              <filter id="efficiencyShadow">
                <feDropShadow dx="0" dy="2" stdDeviation="2" :flood-color="chartColors.secondary" flood-opacity="0.3" />
              </filter>
            </defs>
            <g class="trend-grid">
              <line v-for="line in chartGridLines" :key="`efficiency-grid-${line}`" x1="6" :y1="line" x2="94" :y2="line" />
            </g>
            <polygon
              :points="efficiencyAreaPoints"
              fill="url(#efficiencyAreaGradient)"
            />
            <polyline
              :points="efficiencyTrendLinePoints"
              fill="none"
              stroke="url(#efficiencyLineGradient)"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              filter="url(#efficiencyShadow)"
            />
            <circle
              v-for="(point, index) in efficiencyTrendPoints"
              :key="index"
              :cx="point.x"
              :cy="point.y"
              r="2.4"
              :fill="chartColors.secondary"
              stroke="white"
              stroke-width="1.2"
              class="trend-point"
            >
              <title>{{ efficiencyTrendPoints[index].value.toFixed(2) }}</title>
            </circle>
          </svg>
          <div class="chart-labels">
            <div
              class="chart-label"
              v-for="(label, index) in efficiencyTrendLabels"
              :key="index"
              :style="{ left: label.x + '%' }">
              {{ label.text }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 学习建议 -->
    <div class="suggestions-section" v-if="suggestions.length > 0">
      <div class="section-header">
        <h3 class="section-title">学习建议</h3>
      </div>
      <div class="suggestions-list">
        <div 
          class="suggestion-card" 
          v-for="(suggestion, index) in suggestions" 
          :key="index">
          <div class="suggestion-icon">{{ suggestion.icon }}</div>
          <div class="suggestion-content">
            <div class="suggestion-title">{{ suggestion.title }}</div>
            <div class="suggestion-description">{{ suggestion.description }}</div>
          </div>
          <button class="suggestion-btn" @click="handleSuggestionAction(suggestion)">
            开始练习
          </button>
        </div>
      </div>
    </div>

    <!-- 成就展示 -->
    <div class="achievements-section">
      <div class="section-header">
        <h3 class="section-title">成就展示</h3>
        <button class="view-all-btn" @click="viewAllAchievements">
          查看全部
        </button>
      </div>
      <div class="achievements-grid">
        <div 
          class="achievement-card" 
          v-for="(achievement, index) in displayAchievements" 
          :key="index"
          :class="{ unlocked: achievement.unlocked }"
          @click="showAchievementDetail(achievement)">
          <div class="achievement-icon">{{ achievement.icon }}</div>
          <div class="achievement-name">{{ achievement.name }}</div>
          <div class="achievement-status" v-if="achievement.unlocked">
            {{ formatDate(achievement.unlockedDate) }}解锁
          </div>
          <div class="achievement-status" v-else>
            {{ achievement.progress ? `${achievement.progress.current}/${achievement.progress.target}` : '未解锁' }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import * as api from '@/api/report';

const props = withDefaults(defineProps<{
  mockMode?: boolean;
}>(), {
  mockMode: undefined
});

const router = useRouter();

// 数据类型定义
interface DailyStudyReport {
  date: string;
  totalStudyTime: number;
  moduleStudyTime: {
    vocabulary: number;
    listening: number;
    spelling: number;
    aiPractice: number;
  };
  wordsLearned: {
    newWords: number;
    reviewWords: number;
  };
  practiceStats: {
    spellingAccuracy: number;
    listeningCompletion: number;
    aiPracticeCount: number;
  };
  achievements: {
    continuousDays: number;
    totalDays: number;
    unlockedAchievements: string[];
  };
  efficiency: {
    wordsPerMinute: number;
    masteryRate: number;
    masterySpeed: number;
  };
}

interface EfficiencyTrend {
  date: string;
  studyTime: number;
  wordsCount: number;
  wordsPerMinute: number;
  masteryRate: number;
  masterySpeed: number;
}

interface HistoricalComparison {
  lastWeek: {
    wordsPerMinute: number;
    masteryRate: number;
    masterySpeed: number;
  };
  lastMonth: {
    wordsPerMinute: number;
    masteryRate: number;
    masterySpeed: number;
  };
  allTime: {
    wordsPerMinute: number;
    masteryRate: number;
    masterySpeed: number;
  };
}

interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedDate?: string;
  progress?: {
    current: number;
    target: number;
  };
}

interface Suggestion {
  id: string;
  type: string;
  icon: string;
  title: string;
  description: string;
  actionUrl: string;
}

// 状态
const selectedDate = ref(new Date());
const reportData = ref<DailyStudyReport>({
  date: new Date().toISOString().split('T')[0],
  totalStudyTime: 0,
  moduleStudyTime: {
    vocabulary: 0,
    listening: 0,
    spelling: 0,
    aiPractice: 0,
  },
  wordsLearned: {
    newWords: 0,
    reviewWords: 0,
  },
  practiceStats: {
    spellingAccuracy: 0,
    listeningCompletion: 0,
    aiPracticeCount: 0,
  },
  achievements: {
    continuousDays: 0,
    totalDays: 0,
    unlockedAchievements: [],
  },
  efficiency: {
    wordsPerMinute: 0,
    masteryRate: 0,
    masterySpeed: 0,
  },
});

const trendPeriod = ref(7);
const trendData = ref<Array<{ date: string; studyTime: number; wordsCount: number }>>([]);
const efficiencyTrendData = ref<EfficiencyTrend[]>([]);
const historicalComparison = ref<HistoricalComparison>({
  lastWeek: {
    wordsPerMinute: 0,
    masteryRate: 0,
    masterySpeed: 0,
  },
  lastMonth: {
    wordsPerMinute: 0,
    masteryRate: 0,
    masterySpeed: 0,
  },
  allTime: {
    wordsPerMinute: 0,
    masteryRate: 0,
    masterySpeed: 0,
  },
});
const achievements = ref<Achievement[]>([]);
const suggestions = ref<Suggestion[]>([]);

// 颜色配置
const chartColors = {
  primary: '#2f7d5c',
  secondary: '#f3b23d',
  vocabulary: '#2f7d5c',
  listening: '#4277b8',
  spelling: '#f3b23d',
  aiPractice: '#c66f4b',
};

// 计算属性
const isToday = computed(() => {
  const today = new Date();
  return selectedDate.value.toDateString() === today.toDateString();
});

const hasChartData = computed(() => {
  return reportData.value.totalStudyTime > 0;
});

const hasTrendData = computed(() => {
  return trendData.value.length > 0;
});

const hasEfficiencyData = computed(() => {
  return reportData.value.efficiency.wordsPerMinute > 0;
});

const hasEfficiencyTrendData = computed(() => {
  return efficiencyTrendData.value.length > 0;
});

const chartGridLines = [14, 26, 38, 50, 62];

const chartSegments = computed(() => {
  const segments: Array<{ style: { background: string } }> = [];
  let startAngle = 0;
  const colors = [
    chartColors.vocabulary,
    chartColors.listening,
    chartColors.spelling,
    chartColors.aiPractice,
  ];

  const moduleTimes = [
    reportData.value.moduleStudyTime.vocabulary,
    reportData.value.moduleStudyTime.listening,
    reportData.value.moduleStudyTime.spelling,
    reportData.value.moduleStudyTime.aiPractice,
  ];

  const totalTime = reportData.value.totalStudyTime;

  moduleTimes.forEach((time, index) => {
    if (time > 0) {
      const percentage = (time / totalTime) * 100;
      const angle = (percentage / 100) * 360;
      const endAngle = startAngle + angle;

      segments.push({
        style: {
          background: `conic-gradient(${colors[index]} ${startAngle}deg ${endAngle}deg)`,
        },
      });

      startAngle = endAngle;
    }
  });

  return segments;
});


const legendItems = computed(() => {
  const items = [
    { label: '词汇', value: reportData.value.moduleStudyTime.vocabulary, color: chartColors.vocabulary },
    { label: '听力', value: reportData.value.moduleStudyTime.listening, color: chartColors.listening },
    { label: '拼写', value: reportData.value.moduleStudyTime.spelling, color: chartColors.spelling },
    { label: 'AI练习', value: reportData.value.moduleStudyTime.aiPractice, color: chartColors.aiPractice },
  ];

  return items.filter(item => item.value > 0);
});

const displayAchievements = computed(() => {
  return achievements.value.slice(0, 6);
});

const latestStudyTime = computed(() => {
  if (!trendData.value.length) return 0;
  return trendData.value[trendData.value.length - 1].studyTime || 0;
});

const maxStudyTime = computed(() => {
  if (!trendData.value.length) return 0;
  return Math.max(...trendData.value.map(item => item.studyTime || 0));
});

const latestWordsPerMinute = computed(() => {
  if (!efficiencyTrendData.value.length) return 0;
  return efficiencyTrendData.value[efficiencyTrendData.value.length - 1].wordsPerMinute || 0;
});

const maxWordsPerMinute = computed(() => {
  if (!efficiencyTrendData.value.length) return 0;
  return Math.max(...efficiencyTrendData.value.map(item => item.wordsPerMinute || 0));
});

const trendPoints = computed(() => {
  if (!trendData.value || trendData.value.length === 0) return [];

  const studyTimes = trendData.value.map(d => d.studyTime || 0);
  const maxTime = Math.max(...studyTimes, 1);
  const minTime = Math.min(...studyTimes);
  const range = maxTime - minTime || 1; // 避免除零
  const maxIndex = trendData.value.length - 1;

  return trendData.value.map((d, i) => {
    const x = maxIndex === 0 ? 50 : 8 + (i / maxIndex) * 84;
    // 将数据映射到 14-58 的 y 坐标范围，留出 SVG 内边距。
    const normalizedValue = range > 0 ? ((d.studyTime || 0) - minTime) / range : 0.5;
    const y = 58 - (normalizedValue * 44);
    return { x, y, value: d.studyTime || 0 };
  });
});

const trendLinePoints = computed(() => {
  if (!trendPoints.value || trendPoints.value.length === 0) return '';
  return trendPoints.value.map(p => `${p.x},${p.y}`).join(' ');
});

const areaPoints = computed(() => {
  if (!trendPoints.value || trendPoints.value.length === 0) return '';
  const points = trendPoints.value.map(p => `${p.x},${p.y}`);
  // 添加底部点以形成封闭区域
  return `${points[0]} ${points.join(' ')} ${trendPoints.value[trendPoints.value.length - 1].x},64 ${trendPoints.value[0].x},64`;
});

const trendLabels = computed(() => {
  if (!trendData.value || trendData.value.length === 0) return [];
  const maxIndex = trendData.value.length - 1;
  // 根据数据点数量决定显示间隔，最多显示 7 个标签
  const displayCount = Math.min(7, trendData.value.length);
  const step = Math.ceil(trendData.value.length / displayCount);
  
  return trendData.value
    .filter((_, i) => i % step === 0)
    .map((d, i) => ({
      x: maxIndex === 0 ? 50 : 8 + (trendData.value.indexOf(d) / maxIndex) * 84,
      text: new Date(d.date).getDate() + '日',
    }));
});

const efficiencyTrendPoints = computed(() => {
  if (!efficiencyTrendData.value || efficiencyTrendData.value.length === 0) return [];

  const efficiencies = efficiencyTrendData.value.map(d => d.wordsPerMinute || 0);
  const maxEfficiency = Math.max(...efficiencies, 1);
  const minEfficiency = Math.min(...efficiencies);
  const range = maxEfficiency - minEfficiency || 1; // 避免除零
  const maxIndex = efficiencyTrendData.value.length - 1;

  return efficiencyTrendData.value.map((d, i) => {
    const x = maxIndex === 0 ? 50 : 8 + (i / maxIndex) * 84;
    // 将数据映射到 14-58 的 y 坐标范围，留出 SVG 内边距。
    const normalizedValue = range > 0 ? ((d.wordsPerMinute || 0) - minEfficiency) / range : 0.5;
    const y = 58 - (normalizedValue * 44);
    return { x, y, value: d.wordsPerMinute || 0 };
  });
});

const efficiencyTrendLinePoints = computed(() => {
  if (!efficiencyTrendPoints.value || efficiencyTrendPoints.value.length === 0) return '';
  return efficiencyTrendPoints.value.map(p => `${p.x},${p.y}`).join(' ');
});

const efficiencyAreaPoints = computed(() => {
  if (!efficiencyTrendPoints.value || efficiencyTrendPoints.value.length === 0) return '';
  const points = efficiencyTrendPoints.value.map(p => `${p.x},${p.y}`);
  // 添加底部点以形成封闭区域
  return `${points[0]} ${points.join(' ')} ${efficiencyTrendPoints.value[efficiencyTrendPoints.value.length - 1].x},64 ${efficiencyTrendPoints.value[0].x},64`;
});

const efficiencyTrendLabels = computed(() => {
  if (!efficiencyTrendData.value || efficiencyTrendData.value.length === 0) return [];
  const maxIndex = efficiencyTrendData.value.length - 1;
  // 根据数据点数量决定显示间隔，最多显示 7 个标签
  const displayCount = Math.min(7, efficiencyTrendData.value.length);
  const step = Math.ceil(efficiencyTrendData.value.length / displayCount);
  
  return efficiencyTrendData.value
    .filter((_, i) => i % step === 0)
    .map((d, i) => ({
      x: maxIndex === 0 ? 50 : 8 + (efficiencyTrendData.value.indexOf(d) / maxIndex) * 84,
      text: new Date(d.date).getDate() + '日',
    }));
});

// 方法
const formatDate = (date: Date | string | undefined): string => {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}年${month}月${day}日`;
};

// 格式化日期为API所需的格式 (YYYY-MM-DD)
const formatDateForApi = (date: Date | string): string => {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};


const formatTime = (minutes: number): string => {
  if (minutes < 60) {
    return `${minutes}分钟`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}小时${mins}分钟` : `${hours}小时`;
};

const changeDate = (days: number): void => {
  const newDate = new Date(selectedDate.value);
  newDate.setDate(newDate.getDate() + days);
  selectedDate.value = newDate;
  loadDailyReport();
};

const loadDailyReport = async (): Promise<void> => {
  try {
    const response = await api.getDailyStudyReport(formatDateForApi(selectedDate.value), props.mockMode);
    if (response.data?.code === 200 && response.data.data) {
      reportData.value = response.data.data;
    } else {
      // 如果没有数据，使用默认值
      reportData.value = {
        date: formatDate(selectedDate.value),
        totalStudyTime: 0,
        moduleStudyTime: {
          vocabulary: 0,
          listening: 0,
          spelling: 0,
          aiPractice: 0,
        },
        wordsLearned: {
          newWords: 0,
          reviewWords: 0,
        },
        practiceStats: {
          spellingAccuracy: 0,
          listeningCompletion: 0,
          aiPracticeCount: 0,
        },
        achievements: {
          continuousDays: 0,
          totalDays: 0,
          unlockedAchievements: [],
        },
        efficiency: {
          wordsPerMinute: 0,
          masteryRate: 0,
          masterySpeed: 0,
        },
      };
    }
  } catch (error) {
    console.error('加载每日报告失败:', error);
  }
};

const loadTrendData = async (): Promise<void> => {
  try {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - trendPeriod.value + 1);

    const startDateStr = formatDateForApi(startDate);
    const endDateStr = formatDateForApi(endDate);
    console.log('[趋势图表] 加载学习进度趋势:', startDateStr, '至', endDateStr);
    
    const response = await api.getStudyProgressTrend(startDateStr, endDateStr, props.mockMode);
    console.log('[趋势图表] 学习进度趋势响应:', response.data);
    
    if (response.data?.code === 200 && response.data.data) {
      trendData.value = response.data.data || [];
      console.log('[趋势图表] 学习进度趋势数据:', trendData.value.length, '条记录');
      if (trendData.value.length > 0) {
        console.log('[趋势图表] 第一条数据:', trendData.value[0]);
        console.log('[趋势图表] 最后一条数据:', trendData.value[trendData.value.length - 1]);
      }
    } else {
      console.warn('[趋势图表] 无学习进度趋势数据');
      trendData.value = [];
    }

    // 同时加载效率趋势数据
    await loadEfficiencyTrendData();
  } catch (error) {
    console.error('[趋势图表] 加载趋势数据失败:', error);
    trendData.value = [];
    efficiencyTrendData.value = [];
  }
};

const loadEfficiencyTrendData = async (): Promise<void> => {
  try {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - trendPeriod.value + 1);

    const startDateStr = formatDateForApi(startDate);
    const endDateStr = formatDateForApi(endDate);
    console.log('[趋势图表] 加载学习效率趋势:', startDateStr, '至', endDateStr);
    
    const response = await api.getEfficiencyTrend(startDateStr, endDateStr, props.mockMode);
    console.log('[趋势图表] 学习效率趋势响应:', response.data);
    
    if (response.data?.code === 200 && response.data.data) {
      efficiencyTrendData.value = response.data.data || [];
      console.log('[趋势图表] 学习效率趋势数据:', efficiencyTrendData.value.length, '条记录');
      if (efficiencyTrendData.value.length > 0) {
        console.log('[趋势图表] 第一条数据:', efficiencyTrendData.value[0]);
        console.log('[趋势图表] 最后一条数据:', efficiencyTrendData.value[efficiencyTrendData.value.length - 1]);
      }
    } else {
      console.warn('[趋势图表] 无学习效率趋势数据');
      efficiencyTrendData.value = [];
    }
  } catch (error) {
    console.error('[趋势图表] 加载效率趋势数据失败:', error);
    efficiencyTrendData.value = [];
  }
};

const loadHistoricalComparison = async (): Promise<void> => {
  try {
    const response = await api.getHistoricalComparison(props.mockMode);

    if (response.data?.code === 200 && response.data.data) {
      historicalComparison.value = response.data.data;
    } else {
      historicalComparison.value = {
        lastWeek: {
          wordsPerMinute: 0,
          masteryRate: 0,
          masterySpeed: 0,
        },
        lastMonth: {
          wordsPerMinute: 0,
          masteryRate: 0,
          masterySpeed: 0,
        },
        allTime: {
          wordsPerMinute: 0,
          masteryRate: 0,
          masterySpeed: 0,
        },
      };
    }
  } catch (error) {
    console.error('加载历史对比数据失败:', error);
  }
};

const getComparisonClass = (current: number, historical: number): string => {
  if (current > historical) return 'comparison-up';
  if (current < historical) return 'comparison-down';
  return 'comparison-same';
};

const getComparisonArrow = (current: number, historical: number): string => {
  if (current > historical) return '↑';
  if (current < historical) return '↓';
  return '→';
};

const loadAchievements = async (): Promise<void> => {
  try {
    const response = await api.getAchievements(props.mockMode);

    if (response.data?.code === 200 && response.data.data) {
      achievements.value = response.data.data;
    } else {
      achievements.value = [];
    }
  } catch (error) {
    console.error('加载成就数据失败:', error);
  }
};

const loadSuggestions = async (): Promise<void> => {
  try {
    const response = await api.getStudySuggestions(props.mockMode);

    if (response.data?.code === 200 && response.data.data) {
      suggestions.value = response.data.data.suggestions || [];
    } else {
      suggestions.value = [];
    }
  } catch (error) {
    console.error('加载学习建议失败:', error);
  }
};

const ALLOWED_SUGGESTION_ROUTES: Record<string, string> = {
  '/wordReview': '/wordReview',
  '/review': '/wordReview',
  '/spelling': '/adventure',
  '/adventure': '/adventure',
  '/adventure-story': '/adventure-story',
  '/chapters': '/chapters',
  '/aiChatExer': '/aiChatExer',
  '/ai-chat': '/aiChatExer'
};

const handleSuggestionAction = (suggestion: Suggestion): void => {
  const target = ALLOWED_SUGGESTION_ROUTES[suggestion.actionUrl] || '/chapters';
  router.push(target);
};

const viewAllAchievements = (): void => {
  console.log('查看全部成就');
  // 这里可以添加导航到成就详情页面的逻辑
};

const showAchievementDetail = (achievement: Achievement): void => {
  console.log('显示成就详情:', achievement);
  // 这里可以添加显示成就详情模态框的逻辑
};

const reloadAllReportData = (): void => {
  loadDailyReport();
  loadTrendData();
  loadHistoricalComparison();
  loadAchievements();
  loadSuggestions();
};

// 监听 Mock 开关变化
watch(() => props.mockMode, () => {
  reloadAllReportData();
});

// 监听日期变化
watch(selectedDate, () => {
  loadDailyReport();
});

// 监听趋势周期变化
watch(trendPeriod, () => {
  loadTrendData();
});

// 组件挂载时加载数据
onMounted(() => {
  reloadAllReportData();
});
</script>

<style scoped>
@import '../assets/css/dailyStudyReport.css';
</style>
