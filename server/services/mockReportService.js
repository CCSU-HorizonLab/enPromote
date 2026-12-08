/**
 * 学习报告 Mock 数据生成服务
 *
 * 控制优先级：
 * 1. 请求查询参数 ?mock=true|1 或 ?mock=false|0
 * 2. 环境变量 USE_MOCK_REPORT=true
 *
 * 用于本地/演示环境下生成稳定、日期连续且数值自洽的学习报告与质量评估数据，
 * 不写入或覆盖 MongoDB 中的真实 StudyRecord / UserWord 数据。
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const roundNumber = (value, precision = 2) => {
  const num = Number(value) || 0;
  return Number(num.toFixed(precision));
};

const parseLocalDate = (dateInput) => {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [year, month, day] = dateInput.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const now = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(now.getTime())) {
    const fallback = new Date();
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const formatLocalDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getTodayLocal = () => parseLocalDate(new Date());

// 基于日期字符串和盐值的确定性伪随机 [0, 1)
const seededUnit = (dateStr, salt = 1) => {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < dateStr.length; i += 1) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
};

const isEnvMockEnabled = () => process.env.USE_MOCK_REPORT === 'true';

/**
 * 解析当前请求是否应走 Mock 数据
 */
const resolveUseMockReport = (req) => {
  const flag = String(req?.query?.mock ?? '').trim().toLowerCase();
  if (flag === 'true' || flag === '1') return true;
  if (flag === 'false' || flag === '0') return false;
  return isEnvMockEnabled(); s
};

/**
 * 为某一天构建底层自洽的学习快照
 */
const buildDaySnapshot = (dateInput) => {
  const targetDate = parseLocalDate(dateInput);
  const today = getTodayLocal();
  const dateStr = formatLocalDate(targetDate);
  const diffDays = Math.round((today.getTime() - targetDate.getTime()) / DAY_MS);




  // 未来日期或超过 90 天前的远古日期视为暂无记录（切换昨天/近30天均有丰富数据）
  if (diffDays < 0 || diffDays > 90) {
    return {
      date: dateStr,
      hasRecord: false,
      totalStudyTime: 0,
      moduleStudyTime: { vocabulary: 0, listening: 0, spelling: 0, aiPractice: 0 },
      newWords: 0,
      reviewWords: 0,
      wordsCount: 0,
      vocabularyRecognitionAccuracy: 0,
      spellingAccuracy: 0,
      listeningCompletion: 0,
      aiPracticeCount: 0,
      wordsPerMinute: 0,
      masteryRate: 0,
      masterySpeed: 0,
      memoryScore: 0,
      understandingScore: 0,
      applicationScore: 0,
      overallScore: 0
    };
  }

  // 今日使用精心设计的高光演示数字；历史日期呈现逐周进步趋势
  if (diffDays === 0) {
    const moduleStudyTime = {
      vocabulary: 16,
      listening: 12,
      spelling: 10,
      aiPractice: 10
    };
    const totalStudyTime = 48;
    const newWords = 18;
    const reviewWords = 26;
    const wordsCount = newWords + reviewWords;
    const wordsPerMinute = roundNumber(wordsCount / totalStudyTime, 2);
    const masteryRate = 0.78;
    const masterySpeed = roundNumber(wordsPerMinute * masteryRate, 3);

    const spellingAccuracy = 89.5;
    const listeningCompletion = 92;
    const aiPracticeCount = 8;
    const memoryScore = roundNumber(spellingAccuracy * 0.6 + masteryRate * 100 * 0.4, 1);
    const understandingScore = listeningCompletion;
    const applicationScore = Math.min(aiPracticeCount * 10, 100);
    const overallScore = roundNumber(
      memoryScore * 0.4 + understandingScore * 0.3 + applicationScore * 0.3,
      1
    );

    return {
      date: dateStr,
      hasRecord: true,
      totalStudyTime,
      moduleStudyTime,
      newWords,
      reviewWords,
      wordsCount,
      vocabularyRecognitionAccuracy: 91.2,
      spellingAccuracy,
      listeningCompletion,
      aiPracticeCount,
      wordsPerMinute,
      masteryRate,
      masterySpeed,
      memoryScore,
      understandingScore,
      applicationScore,
      overallScore
    };
  }

  // 历史天数 (1 ~ 90)：随着时间越接近今天，时长、掌握率、正确率整体阶梯上升
  const progressFactor = Math.max(0, 1 - diffDays / 45);
  const n1 = seededUnit(dateStr, 11);
  const n2 = seededUnit(dateStr, 23);
  const n3 = seededUnit(dateStr, 37);
  const n4 = seededUnit(dateStr, 53);

  // 周末稍微更专注一些
  const weekday = targetDate.getDay();
  const weekendBoost = (weekday === 0 || weekday === 6) ? 6 : 0;

  const vocabulary = Math.round(9 + progressFactor * 7 + n1 * 5);
  const listening = Math.round(6 + progressFactor * 5 + n2 * 4);
  const spelling = Math.round(5 + progressFactor * 5 + n3 * 4);
  const aiPractice = Math.round(4 + progressFactor * 5 + n4 * 4 + weekendBoost * 0.5);
  const totalStudyTime = vocabulary + listening + spelling + aiPractice;

  const newWords = Math.round(8 + progressFactor * 9 + n1 * 4);
  const reviewWords = Math.round(10 + progressFactor * 14 + n2 * 6);
  const wordsCount = newWords + reviewWords;

  const wordsPerMinute = roundNumber(wordsCount / totalStudyTime, 2);
  const masteryRate = roundNumber(Math.min(0.84, 0.46 + progressFactor * 0.29 + n3 * 0.04), 2);
  const masterySpeed = roundNumber(wordsPerMinute * masteryRate, 3);

  const spellingAccuracy = roundNumber(Math.min(95, 70 + progressFactor * 18 + n2 * 5), 1);
  const listeningCompletion = roundNumber(Math.min(96, 68 + progressFactor * 22 + n4 * 6), 1);
  const aiPracticeCount = Math.max(3, Math.round(4 + progressFactor * 4 + n1 * 2));

  const memoryScore = roundNumber(spellingAccuracy * 0.6 + masteryRate * 100 * 0.4, 1);
  const understandingScore = listeningCompletion;
  const applicationScore = Math.min(aiPracticeCount * 10, 100);
  const overallScore = roundNumber(
    memoryScore * 0.4 + understandingScore * 0.3 + applicationScore * 0.3,
    1
  );

  return {
    date: dateStr,
    hasRecord: true,
    totalStudyTime,
    moduleStudyTime: { vocabulary, listening, spelling, aiPractice },
    newWords,
    reviewWords,
    wordsCount,
    vocabularyRecognitionAccuracy: roundNumber(Math.min(96, 74 + progressFactor * 16 + n1 * 4), 1),
    spellingAccuracy,
    listeningCompletion,
    aiPracticeCount,
    wordsPerMinute,
    masteryRate,
    masterySpeed,
    memoryScore,
    understandingScore,
    applicationScore,
    overallScore
  };
};

const getScoreLevel = (score) => {
  if (score >= 90) return '优秀';
  if (score >= 80) return '良好';
  if (score >= 60) return '一般';
  return '需改进';
};

const getDimensionDescription = (dimension, score) => {
  const tier = score >= 90 ? 'excellent' : score >= 80 ? 'good' : score >= 60 ? 'average' : 'poor';
  const descriptions = {
    memory: {
      excellent: '您的单词记忆能力非常出色，能够快速掌握并长期保持',
      good: '您的单词记忆能力较好，结合间隔重复已形成稳定记忆曲线',
      average: '您的单词记忆能力一般，建议针对拼写错词加强巩固',
      poor: '您的单词记忆能力需要提升，建议使用闪卡和科学复习计划'
    },
    understanding: {
      excellent: '您对词汇在真实语境中的听力与语义理解非常出色',
      good: '您对词汇的理解能力良好，能够准确抓取听力核心信息',
      average: '您的听力与语境理解能力还有提升空间，建议多做盲听训练',
      poor: '建议先完成场景词汇听力辨音，打牢语音与词义连接'
    },
    application: {
      excellent: '您的语言应用能力非常出色，能够在场景交涉中灵活表达',
      good: '您的单词应用能力良好，已能在 AI 对话与 Boss 战中自然运用核心短语',
      average: '您的口语和情景应用频次偏少，建议多进入第五关与 AVG 实战演练',
      poor: '建议优先完成场景实战对话，把被动识记转化为真实开口输出'
    }
  };
  return descriptions[dimension]?.[tier] || '';
};

const getDateRangeList = (startDateStr, endDateStr) => {
  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);
  if (end < start) return [];

  const list = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 120) {
    list.push(formatLocalDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return list;
};

const getMockDailyReport = (dateInput) => {
  const snapshot = buildDaySnapshot(dateInput);
  return {
    date: snapshot.date,
    totalStudyTime: snapshot.totalStudyTime,
    moduleStudyTime: snapshot.moduleStudyTime,
    wordsLearned: {
      newWords: snapshot.newWords,
      reviewWords: snapshot.reviewWords
    },
    practiceStats: {
      vocabularyRecognitionAccuracy: snapshot.vocabularyRecognitionAccuracy,
      spellingAccuracy: snapshot.spellingAccuracy,
      listeningCompletion: snapshot.listeningCompletion,
      aiPracticeCount: snapshot.aiPracticeCount
    },
    achievements: {
      continuousDays: 14,
      totalDays: 38,
      unlockedAchievements: ['first_week', 'word_master_100']
    },
    efficiency: {
      wordsPerMinute: snapshot.wordsPerMinute,
      masteryRate: snapshot.masteryRate,
      masterySpeed: snapshot.masterySpeed
    },
    dataQuality: {
      hasRecord: snapshot.hasRecord,
      sessionCount: snapshot.hasRecord ? 4 : 0,
      isEstimated: false
    }
  };
};

const getMockProgressTrend = (startDateStr, endDateStr) => {
  return getDateRangeList(startDateStr, endDateStr)
    .map(buildDaySnapshot)
    .filter((s) => s.hasRecord)
    .map((s) => ({
      date: s.date,
      studyTime: s.totalStudyTime,
      wordsCount: s.wordsCount
    }));
};

const getMockEfficiencyTrend = (startDateStr, endDateStr) => {
  return getDateRangeList(startDateStr, endDateStr)
    .map(buildDaySnapshot)
    .filter((s) => s.hasRecord)
    .map((s) => ({
      date: s.date,
      studyTime: s.totalStudyTime,
      wordsCount: s.wordsCount,
      wordsPerMinute: s.wordsPerMinute,
      masteryRate: s.masteryRate,
      masterySpeed: s.masterySpeed
    }));
};

const averageSnapshots = (daysBackStart, daysBackEnd) => {
  const today = getTodayLocal();
  const snapshots = [];
  for (let d = daysBackStart; d <= daysBackEnd; d += 1) {
    const dt = new Date(today.getTime() - d * DAY_MS);
    const snap = buildDaySnapshot(dt);
    if (snap.hasRecord) snapshots.push(snap);
  }
  if (snapshots.length === 0) {
    return { wordsPerMinute: 0, masteryRate: 0, masterySpeed: 0 };
  }
  const totalTime = snapshots.reduce((sum, s) => sum + s.totalStudyTime, 0);
  const totalWords = snapshots.reduce((sum, s) => sum + s.wordsCount, 0);
  const avgRate = snapshots.reduce((sum, s) => sum + s.masteryRate, 0) / snapshots.length;
  const avgSpeed = snapshots.reduce((sum, s) => sum + s.masterySpeed, 0) / snapshots.length;
  return {
    wordsPerMinute: totalTime > 0 ? roundNumber(totalWords / totalTime, 2) : 0,
    masteryRate: roundNumber(avgRate, 3),
    masterySpeed: roundNumber(avgSpeed, 3)
  };
};

const getMockHistoricalComparison = () => ({
  lastWeek: averageSnapshots(1, 7),
  lastMonth: averageSnapshots(1, 30),
  allTime: averageSnapshots(1, 45)
});

const getMockAchievements = () => {
  const today = getTodayLocal();
  const daysAgoStr = (days) => formatLocalDate(new Date(today.getTime() - days * DAY_MS));

  return [
    {
      id: 'first_week',
      name: '初出茅庐',
      description: '连续学习7天',
      icon: '🌱',
      unlocked: true,
      unlockedDate: daysAgoStr(7)
    },
    {
      id: 'word_master_100',
      name: '词汇达人',
      description: '累计学习100个单词',
      icon: '📚',
      unlocked: true,
      unlockedDate: daysAgoStr(3)
    },
    {
      id: 'spelling_master',
      name: '拼写大师',
      description: '拼写正确率达到90%',
      icon: '✏️',
      unlocked: false,
      progress: { current: 87, target: 90 }
    },
    {
      id: 'listening_pro',
      name: '听力专家',
      description: '完成50次听力练习',
      icon: '🎧',
      unlocked: false,
      progress: { current: 36, target: 50 }
    },
    {
      id: 'ai_chat_master',
      name: '对话高手',
      description: '完成100次AI对话练习',
      icon: '🤖',
      unlocked: false,
      progress: { current: 68, target: 100 }
    },
    {
      id: 'continuous_month',
      name: '坚持不懈',
      description: '连续学习30天',
      icon: '🔥',
      unlocked: false,
      progress: { current: 14, target: 30 }
    }
  ];
};

const getMockSuggestions = () => ({
  suggestions: [
    {
      id: 'vocabulary_review',
      type: 'vocabulary',
      icon: '📚',
      title: '复习已学及实战回流单词',
      description: '您有 12 个待复习词（含酒店场景 Boss 战金句高频词），今天复练可显著巩固保持率',
      actionUrl: '/wordReview'
    },
    {
      id: 'spelling_practice',
      type: 'spelling',
      icon: '✏️',
      title: '冲刺拼写大师徽章',
      description: '近 7 天拼写正确率为 87%，再提升 3% 即可解锁【拼写大师】成就',
      actionUrl: '/adventure'
    },
    {
      id: 'ai_boss_challenge',
      type: 'aiPractice',
      icon: '🎭',
      title: '巩固场景语用输出',
      description: '今日词汇与听力表现优异，推荐前往剧情中枢或 AI 对话继续强化真实表达',
      actionUrl: '/adventure-story'
    }
  ]
});

const getMockQualityAssessment = (dateInput, daysInput = 7) => {
  const days = Math.min(Math.max(parseInt(daysInput, 10) || 7, 2), 60);
  const queryDate = parseLocalDate(dateInput);
  const startDate = new Date(queryDate.getTime() - (days - 1) * DAY_MS);

  const trend = getDateRangeList(formatLocalDate(startDate), formatLocalDate(queryDate))
    .map(buildDaySnapshot)
    .filter((s) => s.hasRecord)
    .map((s) => ({
      date: s.date,
      overallScore: s.overallScore,
      memoryScore: s.memoryScore,
      understandingScore: s.understandingScore,
      applicationScore: s.applicationScore
    }));

  const count = trend.length || 1;
  const memoryScore = Math.round(trend.reduce((sum, item) => sum + item.memoryScore, 0) / count);
  const understandingScore = Math.round(trend.reduce((sum, item) => sum + item.understandingScore, 0) / count);
  const applicationScore = Math.round(trend.reduce((sum, item) => sum + item.applicationScore, 0) / count);
  const overallScore = Math.round(memoryScore * 0.4 + understandingScore * 0.3 + applicationScore * 0.3);

  const snapshots = getDateRangeList(formatLocalDate(startDate), formatLocalDate(queryDate)).map(buildDaySnapshot).filter((s) => s.hasRecord);
  const avgAccuracy = Math.round(snapshots.reduce((sum, s) => sum + s.spellingAccuracy, 0) / count);
  const avgRetention = Math.round((snapshots.reduce((sum, s) => sum + s.masteryRate, 0) / count) * 100);
  const avgAiCount = Math.round(snapshots.reduce((sum, s) => sum + s.aiPracticeCount, 0) / count);

  const suggestions = [
    {
      id: 'application_improve',
      type: 'application',
      icon: '💬',
      title: '提升真实语境应用频次',
      description: '当前应用维度仍有上升空间，建议多使用自由开口模式完成第 5 关或 Boss 盲听挑战',
      priority: '高',
      actionUrl: '/adventure-story'
    },
    {
      id: 'memory_improve',
      type: 'memory',
      icon: '🔄',
      title: '定期清理到期生词本',
      description: '坚持间隔重复与闪卡自测，有助于将当前记忆保持率从 78% 推进至 85% 以上',
      priority: '中',
      actionUrl: '/wordReview'
    }
  ];

  return {
    overallScore,
    dimensions: {
      memory: {
        score: memoryScore,
        level: getScoreLevel(memoryScore),
        description: getDimensionDescription('memory', memoryScore),
        metrics: {
          accuracy: avgAccuracy,
          retention: avgRetention
        }
      },
      understanding: {
        score: understandingScore,
        level: getScoreLevel(understandingScore),
        description: getDimensionDescription('understanding', understandingScore),
        metrics: {
          comprehension: understandingScore
        }
      },
      application: {
        score: applicationScore,
        level: getScoreLevel(applicationScore),
        description: getDimensionDescription('application', applicationScore),
        metrics: {
          usage: avgAiCount
        }
      }
    },
    trend,
    suggestions
  };
};

module.exports = {
  isEnvMockEnabled,
  resolveUseMockReport,
  getMockDailyReport,
  getMockProgressTrend,
  getMockEfficiencyTrend,
  getMockHistoricalComparison,
  getMockAchievements,
  getMockSuggestions,
  getMockQualityAssessment
};
