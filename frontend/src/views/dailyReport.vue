<template>
  <div class="daily-report-page">
    <div class="report-mode-bar-wrap">
      <div class="report-mode-bar" :class="{ 'is-mock': mockMode }">
        <div class="mode-bar-info">
          <span class="mode-badge" :class="{ 'is-mock': mockMode }">
            {{ mockMode ? '🎭 Mock 演示模式' : '📡 真实学习数据' }}
          </span>
          <span class="mode-desc">
            {{
              mockMode
                ? (envMockEnabled
                    ? '后端 USE_MOCK_REPORT=true 已开启，当前展示 30 天拟真趋势与质量评估（不写入数据库）。'
                    : '正在预览拟真学习报告演示数据（不写入或修改真实学习记录）。')
                : '当前统计来自数据库真实学习记录；若暂无数据，可一键开启右侧 Mock 演示预览。'
            }}
          </span>
        </div>

        <button
          type="button"
          class="mode-toggle-btn"
          :class="{ active: mockMode }"
          @click="toggleMockMode"
        >
          {{ mockMode ? '退出 Mock · 看真实数据' : '✨ 开启 Mock 演示数据' }}
        </button>
      </div>
    </div>

    <template v-if="configLoaded">
      <DailyStudyReport :mock-mode="mockMode" />
      <StudyQualityAssessment :mock-mode="mockMode" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { getReportConfig } from '@/api/report';
import DailyStudyReport from '../components/DailyStudyReport.vue';
import StudyQualityAssessment from '../components/StudyQualityAssessment.vue';

const STORAGE_KEY = 'wordwise_report_mock_override';

const mockMode = ref(false);
const envMockEnabled = ref(false);
const configLoaded = ref(false);

const toggleMockMode = () => {
  mockMode.value = !mockMode.value;
  sessionStorage.setItem(STORAGE_KEY, String(mockMode.value));
};

onMounted(async () => {
  const savedOverride = sessionStorage.getItem(STORAGE_KEY);
  try {
    const res = await getReportConfig();
    if (res.data?.code === 200 && res.data.data) {
      envMockEnabled.value = Boolean(res.data.data.useMockReport);
    }
  } catch (error) {
    console.warn('获取学习报告 Mock 配置失败，回退默认配置:', error);
  }

  if (savedOverride === 'true' || savedOverride === 'false') {
    mockMode.value = savedOverride === 'true';
  } else {
    mockMode.value = envMockEnabled.value;
  }
  configLoaded.value = true;
});
</script>

<style scoped>
.daily-report-page {
  min-height: 100vh;
  background:
    radial-gradient(circle at 12% 4%, rgba(243, 178, 61, 0.14), transparent 26%),
    linear-gradient(180deg, var(--learn-surface-soft, #f6f2e8) 0%, #fffaf0 100%);
}

.report-mode-bar-wrap {
  width: min(1180px, calc(100% - 32px));
  margin: 0 auto;
  padding-top: 20px;
}

.report-mode-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border-radius: 18px;
  border: 1px solid rgba(32, 49, 45, 0.12);
  background: rgba(255, 253, 247, 0.92);
  box-shadow: 0 10px 24px rgba(47, 67, 62, 0.06);
}

.report-mode-bar.is-mock {
  border-color: rgba(240, 164, 58, 0.45);
  background: linear-gradient(135deg, rgba(255, 249, 235, 0.96), rgba(255, 253, 247, 0.96));
}

.mode-bar-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.mode-badge {
  display: inline-flex;
  align-items: center;
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 800;
  background: rgba(47, 125, 92, 0.12);
  color: #1f5c43;
}

.mode-badge.is-mock {
  background: #fff1cf;
  color: #9a5b13;
}

.mode-desc {
  font-size: 13px;
  color: #5b6965;
  font-weight: 600;
}

.mode-toggle-btn {
  padding: 8px 16px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(47, 125, 92, 0.3);
  color: #1f5c43;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.18s ease;
}

.mode-toggle-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(47, 125, 92, 0.14);
}

.mode-toggle-btn.active {
  background: #f0a43a;
  border-color: #e09626;
  color: #ffffff;
}

@media (max-width: 720px) {
  .report-mode-bar-wrap {
    width: min(100% - 20px, 1180px);
    padding-top: 14px;
  }

  .mode-toggle-btn {
    width: 100%;
    text-align: center;
  }
}
</style>
