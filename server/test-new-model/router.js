const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const User = require('../modules/User');
const AvgRoleplaySession = require('../modules/AvgRoleplaySession');
const StudyRecordService = require('../modules/StudyRecordService');
const npcProfiles = require('./data/npcProfiles.json');
const scenarioGraph = require('./data/scenarioGraph.json');
const { inspectMessageObjectiveFeatures, evaluateRapportSettlement } = require('./services/rapportScaleEngine');
const { chatWithNpc, generateSettlementReceipt, transcribeUserAudio } = require('./services/aiService');
const { generateSpeech, TTS_MODEL } = require('./services/ttsService');
const { getSceneWordBank } = require('../config/sceneVocabularies');
const { syncUserWordsForScene } = require('../utils/sceneWordSync');
const cmsContentService = require('../services/cmsContentService');

async function loadScenarioAndNpcMaps() {
  try {
    const [scenarios, npcs] = await Promise.all([
      cmsContentService.getScenarioMap({ includeDraft: true }),
      cmsContentService.getNpcMap({ includeDisabled: true })
    ]);
    return {
      scenarioMap: scenarios && Object.keys(scenarios).length ? scenarios : scenarioGraph,
      npcMap: npcs && Object.keys(npcs).length ? npcs : npcProfiles
    };
  } catch {
    return { scenarioMap: scenarioGraph, npcMap: npcProfiles };
  }
}

// 内存运行时缓存 + MongoDB AvgRoleplaySession 持久化
const sessions = new Map();

function buildUniqueSessionKey(sessionGroupKey) {
  return `${sessionGroupKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function resolveScenarioAndNpc(options = {}, scenarioMap = scenarioGraph) {
  const requestedId = options.scenarioId;
  const scenario = (requestedId && scenarioMap[requestedId])
    ? scenarioMap[requestedId]
    : (scenarioMap['scenario_hotel_01'] || scenarioGraph['scenario_hotel_01']);
  const npcId = options.npcId || scenario.npcId || 'arthur';
  return { scenario, npcId };
}

function createFreshSession(sessionGroupKey, requestedRunMode = null, options = {}, scenarioMap = scenarioGraph) {
  const { scenario, npcId } = resolveScenarioAndNpc(options, scenarioMap);
  const runMode = requestedRunMode === 'ng_plus' ? 'ng_plus' : 'standard';
  return {
    userId: options.userId || null,
    sessionGroupKey,
    sessionKey: buildUniqueSessionKey(sessionGroupKey),
    chapter: String(options.chapter || 'A').toUpperCase(),
    scenarioId: scenario.scenarioId,
    npcId,
    runMode,
    activeTwist: runMode === 'ng_plus' ? selectRandomTwist(scenario) : null,
    twistAddressed: runMode !== 'ng_plus',
    subtitleRevealedCount: 0,
    revealedIndices: [],
    cluePeekCount: 0,
    peekedClueKeys: [],
    usedCardsMode: false,
    round: 0,
    status: 'active',
    history: [],
    factsVerified: new Set(),
    allWeaponsHit: new Set(),
    toneScores: [],
    penaltyPoints: 0,
    usedFullScaffold: false,
    settlement: null,
    syncedWords: [],
    aiModelId: '',
    startedAt: new Date(),
    completedAt: null
  };
}

function hydrateSessionFromDoc(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const twistObj = obj.activeTwist && obj.activeTwist.twistId ? obj.activeTwist : null;
  return {
    userId: obj.userId ? String(obj.userId) : null,
    sessionGroupKey: obj.sessionGroupKey,
    sessionKey: obj.sessionKey,
    chapter: obj.chapter || 'A',
    scenarioId: obj.scenarioId || 'scenario_hotel_01',
    npcId: obj.npcId || 'arthur',
    runMode: obj.runMode === 'ng_plus' ? 'ng_plus' : 'standard',
    activeTwist: twistObj,
    twistAddressed: obj.twistAddressed !== false,
    subtitleRevealedCount: obj.subtitleRevealedCount || 0,
    revealedIndices: Array.isArray(obj.revealedIndices) ? [...obj.revealedIndices] : [],
    cluePeekCount: obj.cluePeekCount || 0,
    peekedClueKeys: Array.isArray(obj.peekedClueKeys) ? [...obj.peekedClueKeys] : [],
    usedCardsMode: Boolean(obj.usedCardsMode),
    round: obj.round || 0,
    status: obj.status || 'active',
    history: Array.isArray(obj.history) ? obj.history : [],
    factsVerified: new Set(obj.factsVerified || []),
    allWeaponsHit: new Set(obj.allWeaponsHit || []),
    toneScores: Array.isArray(obj.toneScores) ? [...obj.toneScores] : [],
    penaltyPoints: obj.penaltyPoints || 0,
    usedFullScaffold: Boolean(obj.usedFullScaffold),
    settlement: obj.settlement || null,
    syncedWords: Array.isArray(obj.syncedWords) ? [...obj.syncedWords] : [],
    aiModelId: obj.aiModelId || '',
    startedAt: obj.startedAt ? new Date(obj.startedAt) : new Date(),
    completedAt: obj.completedAt ? new Date(obj.completedAt) : null
  };
}

function serializeSessionToPayload(session) {
  return {
    userId: session.userId && mongoose.isValidObjectId(session.userId) ? session.userId : null,
    sessionGroupKey: session.sessionGroupKey,
    sessionKey: session.sessionKey,
    chapter: session.chapter || 'A',
    scenarioId: session.scenarioId || 'scenario_hotel_01',
    npcId: session.npcId || 'arthur',
    runMode: session.runMode || 'standard',
    status: session.status || 'active',
    round: session.round || 0,
    activeTwist: session.activeTwist || undefined,
    twistAddressed: session.twistAddressed !== false,
    subtitleRevealedCount: session.subtitleRevealedCount || 0,
    revealedIndices: session.revealedIndices || [],
    cluePeekCount: session.cluePeekCount || 0,
    peekedClueKeys: session.peekedClueKeys || [],
    usedCardsMode: Boolean(session.usedCardsMode),
    usedFullScaffold: Boolean(session.usedFullScaffold),
    factsVerified: Array.from(session.factsVerified || []),
    allWeaponsHit: Array.from(session.allWeaponsHit || []),
    toneScores: session.toneScores || [],
    penaltyPoints: session.penaltyPoints || 0,
    history: session.history || [],
    settlement: session.settlement || null,
    syncedWords: session.syncedWords || [],
    aiModelId: session.aiModelId || '',
    startedAt: session.startedAt || new Date(),
    completedAt: session.completedAt || null
  };
}

async function persistAvgSession(session) {
  if (!session || mongoose.connection.readyState !== 1) return;
  try {
    await AvgRoleplaySession.findOneAndUpdate(
      { sessionKey: session.sessionKey },
      { $set: serializeSessionToPayload(session) },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.warn('[AVG Persist Session Warning]:', err.message);
  }
}

const PRESTIGE_RANK = {
  assisted: 1,
  standard: 2,
  authentic: 3,
  black_gold: 4
};

function resolveSessionId(req, explicitSessionId = null) {
  const baseId = explicitSessionId || req.body?.sessionId || req.query?.sessionId || 'default';
  if (req.session?.userid) {
    return `${baseId}_user_${req.session.userid}`;
  }
  return baseId;
}

/**
 * 将模块 B 结算星级、荣誉段位与黑金盲听免修特权持久化至模块 A 对应章节进度
 */
async function persistAvgSettlementToChapter({ userId, chapterId = 'A', settlement }) {
  if (!userId || !settlement) {
    return { persisted: false };
  }
  try {
    const user = await User.findById(userId);
    if (!user) return { persisted: false };

    const targetChapter = String(chapterId || 'A').toUpperCase();
    const existing = user.chapters.get(targetChapter) || {
      level: 1,
      score: 0,
      completedWords: 0,
      wordP: false,
      spellP: false,
      listenP: false,
      customsP: false,
      coverP: false,
      avgStars: 0,
      avgScore: 0,
      avgPrestigeTier: '',
      avgCompletedAt: null,
      privilegeExempted: false
    };

    const existingObj = typeof existing.toObject === 'function' ? existing.toObject() : { ...existing };
    const nextStars = Math.max(existingObj.avgStars || 0, settlement.stars || 0);
    const nextScore = Math.max(existingObj.avgScore || 0, settlement.finalScore || 0);
    const currentRank = PRESTIGE_RANK[existingObj.avgPrestigeTier] || 0;
    const incomingRank = PRESTIGE_RANK[settlement.prestigeTier] || 0;
    const nextTier = incomingRank >= currentRank ? (settlement.prestigeTier || existingObj.avgPrestigeTier) : existingObj.avgPrestigeTier;
    const unlockedBlackGold = Boolean(existingObj.privilegeExempted || settlement.prestigeTier === 'black_gold' || settlement.privilegeUnlocked);

    const updated = {
      ...existingObj,
      avgStars: nextStars,
      avgScore: nextScore,
      avgPrestigeTier: nextTier,
      avgCompletedAt: new Date(),
      privilegeExempted: unlockedBlackGold
    };

    // 二周目黑金盲听免修特权：点亮模块 A 酒店篇全关免修通行
    if (unlockedBlackGold) {
      updated.wordP = true;
      updated.spellP = true;
      updated.listenP = true;
      updated.customsP = true;
      updated.coverP = true;
      updated.level = Math.max(updated.level || 1, 6);
    }

    user.chapters.set(targetChapter, updated);
    user.markModified('chapters');
    await user.save();

    return {
      persisted: true,
      chapterId: targetChapter,
      avgStars: updated.avgStars,
      avgScore: updated.avgScore,
      avgPrestigeTier: updated.avgPrestigeTier,
      privilegeExempted: updated.privilegeExempted
    };
  } catch (err) {
    console.warn('[AVG Persist Settlement Warning]:', err.message);
    return { persisted: false, error: err.message };
  }
}

function selectRandomTwist(scenario) {
  const pool = scenario?.ngPlusTwists;
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx];
}

async function getOrCreateSession(sessionGroupKey = 'default', requestedRunMode = null, options = {}) {
  const { scenarioMap } = await loadScenarioAndNpcMaps();
  const { scenario, npcId } = resolveScenarioAndNpc(options, scenarioMap);
  const normalizedRunMode = (requestedRunMode === 'standard' || requestedRunMode === 'ng_plus') ? requestedRunMode : null;
  const resumeOnlyActive = options.resumeOnlyActive === true;

  if (resumeOnlyActive && sessions.has(sessionGroupKey)) {
    const cached = sessions.get(sessionGroupKey);
    if (cached && cached.status !== 'active') {
      // 已完结/已放弃的对局已持久化在历史记录中，重新进入舞台应开启新对局，不再回显旧结算页
      sessions.delete(sessionGroupKey);
    }
  }

  if (!sessions.has(sessionGroupKey) && mongoose.connection.readyState === 1) {
    try {
      const statusFilter = options.allowCompletedHydration ? { $ne: 'abandoned' } : 'active';
      const latestDoc = await AvgRoleplaySession.findOne({
        sessionGroupKey,
        status: statusFilter
      }).sort({ createdAt: -1 });
      if (latestDoc) {
        sessions.set(sessionGroupKey, hydrateSessionFromDoc(latestDoc));
      }
    } catch (err) {
      console.warn('[AVG Hydrate Session Warning]:', err.message);
    }
  }

  if (sessions.has(sessionGroupKey)) {
    const existing = sessions.get(sessionGroupKey);
    if (options.userId && !existing.userId) {
      existing.userId = options.userId;
    }
    if (options.chapter) {
      existing.chapter = String(options.chapter).toUpperCase();
    }

    const modeMismatch = Boolean(normalizedRunMode && existing.runMode !== normalizedRunMode);
    const scenarioMismatch = Boolean(
      options.scenarioId &&
      scenarioMap[options.scenarioId] &&
      existing.scenarioId !== scenario.scenarioId
    );

    if (resumeOnlyActive && existing.status === 'active' && (modeMismatch || scenarioMismatch)) {
      if (existing.round === 0 && existing.history.length === 0) {
        if (normalizedRunMode) {
          existing.runMode = normalizedRunMode;
          existing.activeTwist = normalizedRunMode === 'ng_plus' ? selectRandomTwist(scenario) : null;
          existing.twistAddressed = normalizedRunMode !== 'ng_plus';
        }
        if (scenarioMismatch) {
          existing.scenarioId = scenario.scenarioId;
          existing.npcId = npcId;
          existing.activeTwist = existing.runMode === 'ng_plus' ? selectRandomTwist(scenario) : null;
        }
        existing.subtitleRevealedCount = 0;
        existing.revealedIndices = [];
        existing.cluePeekCount = 0;
        existing.peekedClueKeys = [];
      } else {
        // 进行中的旧对局与用户显式点击进入的新模式/新场景不一致时，归档旧局并开启新局
        existing.status = 'abandoned';
        existing.completedAt = new Date();
        await persistAvgSession(existing);
        sessions.delete(sessionGroupKey);
      }
    } else if (!resumeOnlyActive && normalizedRunMode && existing.round === 0 && existing.history.length === 0 && existing.runMode !== normalizedRunMode) {
      existing.runMode = normalizedRunMode;
      existing.activeTwist = normalizedRunMode === 'ng_plus' ? selectRandomTwist(scenario) : null;
      existing.twistAddressed = normalizedRunMode !== 'ng_plus';
      existing.subtitleRevealedCount = 0;
      existing.revealedIndices = [];
      existing.cluePeekCount = 0;
      existing.peekedClueKeys = [];
    }
  }

  if (!sessions.has(sessionGroupKey)) {
    sessions.set(sessionGroupKey, createFreshSession(sessionGroupKey, normalizedRunMode, { ...options, scenarioId: scenario.scenarioId, npcId }, scenarioMap));
  }

  return sessions.get(sessionGroupKey);
}

// 计算当前交涉阶段节奏 (防一回杀节奏锁)
function getPacingInfo(round, factsVerified) {
  const hasName = factsVerified.has('hasNameStated');
  if (round <= 1 && !hasName) {
    return {
      phase: 'phase1',
      label: 'Phase 1: 核实破冰期',
      hint: '⚠️ Arthur 正在查验身份。请先礼貌报出预订姓名与证件/订单号，切勿直接要求升房！'
    };
  }
  return {
    phase: 'phase2',
    label: 'Phase 2: 权益博弈期',
    hint: '🔥 身份已核实！正是提出【免费升级 complimentary upgrade】与协商权益的最佳时机！'
  };
}

// 实时估算当前破防天平分 (0~100)
function computeLiveRapportScore(session) {
  let factScore = 0;
  if (session.factsVerified.has('hasNameStated')) factScore += 20;
  if (session.factsVerified.has('hasProofProvided')) factScore += 20;

  const chunkScore = Math.min(30, session.allWeaponsHit.size * 10);
  const avgTone = session.toneScores.length > 0
    ? session.toneScores.reduce((a, b) => a + b, 0) / session.toneScores.length
    : 15; // 默认初始15分
  const clueDeduction = session.runMode === 'ng_plus'
    ? (session.cluePeekCount >= 2 ? 10 : (session.cluePeekCount === 1 ? 5 : 0))
    : 0;
  const raw = factScore + chunkScore + Math.round(avgTone) - session.penaltyPoints - clueDeduction;
  const score = Math.max(10, Math.min(100, raw));
  // 若启用了全句小抄，实时得分上限压制在 75 (2星标准及格)
  return session.usedFullScaffold ? Math.min(75, score) : score;
}

/**
 * 统一计算结算账本、生成 NPC 结案评语并持久化回模块 A 章节
 */
async function buildAndFinalizeSettlement(session, { scenario, npc, finalStatement, userId, chapterId }) {
  const avgTone = session.toneScores.length > 0
    ? session.toneScores.reduce((a, b) => a + b, 0) / session.toneScores.length
    : 15;

  const settlementMath = evaluateRapportSettlement({
    factsVerified: session.factsVerified,
    allWeaponsHit: session.allWeaponsHit,
    avgToneScore: avgTone,
    penaltyPoints: session.penaltyPoints,
    usedFullScaffold: session.usedFullScaffold,
    usedCardsMode: session.usedCardsMode,
    runMode: session.runMode,
    subtitleRevealedCount: session.subtitleRevealedCount,
    cluePeekCount: session.cluePeekCount || 0,
    twistAddressed: session.twistAddressed,
    scenario
  });

  const receiptData = await generateSettlementReceipt({
    scenario,
    npc,
    history: session.history,
    finalStatement,
    settlement: settlementMath
  });

  const settlement = {
    finalScore: settlementMath.finalScore,
    stars: settlementMath.stars,
    outcome: settlementMath.outcome,
    runMode: settlementMath.runMode,
    prestigeTier: settlementMath.prestigeTier,
    prestigeLabel: settlementMath.prestigeLabel,
    prestigeReason: settlementMath.prestigeReason,
    privilegeUnlocked: settlementMath.privilegeUnlocked,
    twistAddressed: settlementMath.twistAddressed,
    subtitleRevealedCount: settlementMath.subtitleRevealedCount,
    cluePeekCount: settlementMath.cluePeekCount,
    usedCardsMode: settlementMath.usedCardsMode,
    title: settlementMath.title,
    storyText: settlementMath.storyText,
    scaffoldCapTriggered: settlementMath.scaffoldCapTriggered,
    usedFullScaffold: session.usedFullScaffold,
    scoreBreakdown: settlementMath.scoreBreakdown,
    npcFinalReply: receiptData.npcFinalReply,
    npcFinalEmotion: receiptData.npcFinalEmotion,
    oneKeyTakeaway: receiptData.oneKeyTakeaway
  };

  session.status = 'completed';
  session.completedAt = new Date();
  if (receiptData?._aiModelId && !session.aiModelId) {
    session.aiModelId = receiptData._aiModelId;
  }
  session.settlement = settlement;

  if (userId) {
    session.userId = userId;
    settlement.persistedChapter = await persistAvgSettlementToChapter({
      userId,
      chapterId,
      settlement
    });
    if (mongoose.connection.readyState === 1) {
      try {
        const startMs = session.startedAt ? new Date(session.startedAt).getTime() : Date.now();
        const elapsedMin = Math.max(0.5, Number(((Date.now() - startMs) / 60000).toFixed(2)));
        await StudyRecordService.recordStudyActivity(String(userId), 'avgRoleplay', {
          studyTime: elapsedMin,
          wordsCount: session.allWeaponsHit?.size || 0,
          accuracy: settlement.finalScore,
          score: settlement.finalScore,
          startTime: session.startedAt || new Date(),
          endTime: session.completedAt
        });
      } catch (srErr) {
        console.warn('[AVG StudyRecord Warning]:', srErr.message);
      }
    }
  }

  await persistAvgSession(session);
  return settlement;
}

/**
 * GET /api/avg-test/init
 */
router.get('/init', async (req, res) => {
  try {
    const sessionId = resolveSessionId(req, req.query.sessionId);
    const requestedRunMode = req.query.runMode || null;
    const chapter = String(req.query.chapter || 'A').toUpperCase();
    const scenarioId = req.query.scenarioId ? String(req.query.scenarioId) : undefined;
    const session = await getOrCreateSession(sessionId, requestedRunMode, {
      userId: req.session?.userid || null,
      chapter,
      scenarioId,
      resumeOnlyActive: true
    });
    const { scenarioMap, npcMap } = await loadScenarioAndNpcMaps();
    const scenario = scenarioMap[session.scenarioId] || scenarioGraph[session.scenarioId];
    const npc = npcMap[session.npcId] || npcProfiles[session.npcId];

    if (!scenario || !npc) {
      return res.status(404).json({ success: false, message: '场景或角色不存在' });
    }

    const liveScore = computeLiveRapportScore(session);
    const pacing = getPacingInfo(session.round, session.factsVerified);
    const effectiveOpeningLine = (session.runMode === 'ng_plus' && session.activeTwist?.openingLine)
      ? session.activeTwist.openingLine
      : scenario.openingLine;

    res.json({
      success: true,
      data: {
        isLoggedIn: Boolean(req.session?.userid),
        sessionKey: session.sessionKey,
        scenarioId: scenario.scenarioId,
        title: scenario.title,
        sceneVisual: scenario.sceneVisual,
        runMode: session.runMode,
        activeTwist: session.activeTwist
          ? {
              twistId: session.activeTwist.twistId,
              title: session.activeTwist.title,
              phoneContextHint: session.activeTwist.phoneContextHint,
              twistKeywords: session.activeTwist.twistKeywords || []
            }
          : null,
        twistAddressed: session.twistAddressed,
        subtitleRevealedCount: session.subtitleRevealedCount,
        revealedIndices: session.revealedIndices,
        cluePeekCount: session.cluePeekCount || 0,
        peekedClueKeys: session.peekedClueKeys || [],
        usedCardsMode: session.usedCardsMode,
        npc: {
          npcId: npc.npcId,
          name: npc.name,
          title: npc.title,
          persona: npc.persona,
          ttsVoice: npc.ttsVoice || 'Charon',
          avatarAssets: npc.avatarAssets
        },
        ttsModel: TTS_MODEL,
        dramaticContext: scenario.dramaticContext,
        openingLine: effectiveOpeningLine,
        objectiveDescription: scenario.objectiveDescription,
        inventoryWeapons: scenario.inventoryWeapons,
        smartSnapMatrix: scenario.smartSnapMatrix,
        tacticalRounds: scenario.tacticalRounds || [],
        climaxThresholdRound: scenario.climaxThresholdRound,
        currentRound: session.round,
        status: session.status,
        pacing,
        liveScore,
        usedFullScaffold: session.usedFullScaffold,
        factsVerified: Array.from(session.factsVerified),
        weaponsHit: Array.from(session.allWeaponsHit),
        history: session.history || [],
        settlement: session.settlement
      }
    });
  } catch (error) {
    console.error('[AVG Init Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/chat
 * 推进交涉：防一回杀节奏锁、客观词块捕获、LLM礼貌打分
 */
router.post('/chat', async (req, res) => {
  try {
    const { sessionId: rawSessionId = 'default', chapter = 'A', message, usedFullScaffold, ttsEnabled, audioBase64, audioMimeType, inputMode } = req.body || {};
    const sessionId = resolveSessionId(req, rawSessionId);

    let userMessage = message ? message.trim() : '';
    let isVoiceInput = false;

    // 若上传了语音音频，直接使用 Gemini 原生多模态转写口语
    if (audioBase64) {
      isVoiceInput = true;
      try {
        const transcribed = await transcribeUserAudio({
          audioBase64,
          mimeType: audioMimeType || 'audio/webm'
        });
        if (!transcribed || !transcribed.trim()) {
          return res.status(400).json({
            success: false,
            message: 'Gemini 未能从录音中听到清晰的英文，请尝试大声清晰地重录！'
          });
        }
        userMessage = transcribed.trim();
      } catch (voiceErr) {
        console.error('[AVG Voice Ingest Error]:', voiceErr);
        return res.status(500).json({ success: false, message: '语音解析异常: ' + voiceErr.message });
      }
    }

    if (!userMessage) {
      return res.status(400).json({ success: false, message: '输入内容或录音不能为空' });
    }

    const session = await getOrCreateSession(sessionId, null, {
      userId: req.session?.userid || null,
      chapter,
      allowCompletedHydration: true
    });
    if (usedFullScaffold === true) {
      session.usedFullScaffold = true;
    }
    if (!isVoiceInput && inputMode === 'cards') {
      session.usedCardsMode = true;
    }

    // 核心拦截：如果已结案落锁，直接拒绝发对白
    if (session.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: '本场景交涉已结案落幕。请点击“重新挑战”再次演练！',
        isCompleted: true
      });
    }

    const { scenarioMap, npcMap } = await loadScenarioAndNpcMaps();
    const scenario = scenarioMap[session.scenarioId] || scenarioGraph[session.scenarioId];
    const npc = npcMap[session.npcId] || npcProfiles[session.npcId];

    // 1. 客观特征与节奏锁扫描
    const objectiveTriggers = inspectMessageObjectiveFeatures({
      userMessage: userMessage,
      currentRound: session.round,
      inventoryWeapons: scenario.inventoryWeapons,
      accumulatedFacts: session.factsVerified
    });

    if (objectiveTriggers.hasNameStated) {
      session.factsVerified.add('hasNameStated');
    }
    if (objectiveTriggers.hasProofProvided) {
      session.factsVerified.add('hasProofProvided');
    }
    objectiveTriggers.weaponsHit.forEach(w => session.allWeaponsHit.add(w));

    // 防一回杀惩罚触发
    let penaltyTag = null;
    if (objectiveTriggers.prematureUpgradePenalty) {
      session.penaltyPoints += 15;
      penaltyTag = '⚠️ 操之过急 (-15: 未查实即索要升房)';
    }

    const currentPacing = getPacingInfo(session.round, session.factsVerified);

    // 2. 调用 AI 进行深入角色扮演与礼貌打分
    const aiResult = await chatWithNpc({
      scenario,
      npc,
      history: session.history,
      userMessage: userMessage,
      pacingPhase: currentPacing.label,
      runMode: session.runMode,
      activeTwist: session.activeTwist,
      twistAlreadyAddressed: session.twistAddressed
    });

    if (aiResult?._aiModelId) {
      session.aiModelId = aiResult._aiModelId;
    }
    if (session.runMode === 'ng_plus' && aiResult.evaluation?.twistAddressed === true) {
      session.twistAddressed = true;
    }

    session.round += 1;
    session.history.push({
      round: session.round,
      role: 'user',
      content: userMessage,
      inputMode: isVoiceInput ? 'voice' : (inputMode === 'cards' ? 'cards' : 'typing'),
      isVoiceInput,
      evaluation: {
        toneScore: aiResult.evaluation.toneScore,
        toneFeedback: aiResult.evaluation.toneFeedback,
        dynamicTag: penaltyTag || aiResult.evaluation.dynamicTag,
        twistAddressed: aiResult.evaluation.twistAddressed !== false,
        weaponsHitInTurn: objectiveTriggers.weaponsHit || []
      }
    });
    session.history.push({
      round: session.round,
      role: 'assistant',
      content: aiResult.npcReply,
      emotion: aiResult.emotion
    });

    // 记录礼貌分
    const toneScore = Math.max(0, Math.min(30, aiResult.evaluation.toneScore));
    session.toneScores.push(toneScore);

    const liveScore = computeLiveRapportScore(session);
    const updatedPacing = getPacingInfo(session.round, session.factsVerified);

    let autoSettlement = null;
    let isAutoCompleted = false;

    // 当完成第 3 回合对白时，自动触发结案落锁，打印消费结案小票
    if (session.round >= 3) {
      isAutoCompleted = true;
      autoSettlement = await buildAndFinalizeSettlement(session, {
        scenario,
        npc,
        finalStatement: userMessage,
        userId: req.session?.userid,
        chapterId: chapter
      });
    }

    // 3. TTS 语音生成（受前端 ttsEnabled 开关控制）
    let audioDataUrl = null;
    if (ttsEnabled === true) {
      try {
        const replyToSpeak = autoSettlement
          ? `${aiResult.npcReply} ${autoSettlement.npcFinalReply || ''}`
          : aiResult.npcReply;
        audioDataUrl = await generateSpeech({
          text: replyToSpeak,
          voiceName: npc.ttsVoice || 'Charon'
        });
        // 回写到最近一条助手记录中
        const lastMsg = session.history[session.history.length - 1];
        if (lastMsg && lastMsg.role === 'assistant') {
          lastMsg.audio = audioDataUrl;
        }
      } catch (ttsErr) {
        console.warn('[AVG Chat TTS Warning]:', ttsErr.message);
      }
    }

    if (!isAutoCompleted) {
      await persistAvgSession(session);
    }

    res.json({
      success: true,
      data: {
        sessionKey: session.sessionKey,
        transcription: isVoiceInput ? userMessage : null,
        isVoiceInput,
        npcReply: aiResult.npcReply,
        emotion: autoSettlement?.npcFinalEmotion || aiResult.emotion,
        audio: audioDataUrl,
        evaluation: {
          toneScore: aiResult.evaluation.toneScore,
          toneFeedback: aiResult.evaluation.toneFeedback,
          dynamicTag: penaltyTag || aiResult.evaluation.dynamicTag,
          twistAddressed: aiResult.evaluation.twistAddressed !== false
        },
        runMode: session.runMode,
        twistAddressed: session.twistAddressed,
        subtitleRevealedCount: session.subtitleRevealedCount,
        cluePeekCount: session.cluePeekCount || 0,
        usedCardsMode: session.usedCardsMode,
        currentRound: session.round,
        pacing: updatedPacing,
        liveScore: autoSettlement ? autoSettlement.finalScore : liveScore,
        usedFullScaffold: session.usedFullScaffold,
        factsVerified: Array.from(session.factsVerified),
        weaponsHit: Array.from(session.allWeaponsHit),
        isCompleted: isAutoCompleted,
        settlement: autoSettlement
      }
    });
  } catch (error) {
    console.error('[AVG Chat Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/transcribe
 * 单独使用 Gemini 原生多模态转写上传音频
 */
router.post('/transcribe', async (req, res) => {
  try {
    const { audioBase64, audioMimeType = 'audio/webm' } = req.body || {};
    if (!audioBase64) {
      return res.status(400).json({ success: false, message: '音频数据不能为空' });
    }
    const transcribed = await transcribeUserAudio({ audioBase64, mimeType: audioMimeType });
    res.json({
      success: true,
      data: {
        text: transcribed
      }
    });
  } catch (error) {
    console.error('[AVG Transcribe Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/tts
 * 手动/点播指定文本的 Gemini 3.8 Flash-Lite TTS 语音
 */
router.post('/tts', async (req, res) => {
  try {
    const { text, voiceName, npcId = 'arthur' } = req.body || {};
    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: '文本内容不能为空' });
    }
    const { npcMap } = await loadScenarioAndNpcMaps();
    const npc = npcMap[npcId] || npcProfiles[npcId];
    const targetVoice = voiceName || npc?.ttsVoice || 'Charon';
    const audioDataUrl = await generateSpeech({ text: text.trim(), voiceName: targetVoice });

    if (!audioDataUrl) {
      return res.status(500).json({ success: false, message: '语音合成失败，请检查网络或 API 配置' });
    }

    res.json({
      success: true,
      data: {
        audio: audioDataUrl,
        voiceName: targetVoice,
        model: TTS_MODEL
      }
    });
  } catch (error) {
    console.error('[AVG TTS Route Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/resolve-check
 * 结案请求：100% 确定性天平计算 + 生成小票明细与单句破局金句
 */
router.post('/resolve-check', async (req, res) => {
  try {
    const { sessionId: rawSessionId = 'default', chapter = 'A', finalStatement } = req.body || {};
    const sessionId = resolveSessionId(req, rawSessionId);
    const session = await getOrCreateSession(sessionId, null, {
      userId: req.session?.userid || null,
      chapter,
      allowCompletedHydration: true
    });

    if (session.status === 'completed' && session.settlement) {
      if (req.session?.userid && !session.settlement.persistedChapter?.persisted) {
        session.settlement.persistedChapter = await persistAvgSettlementToChapter({
          userId: req.session.userid,
          chapterId: chapter,
          settlement: session.settlement
        });
      }
      return res.json({
        success: true,
        data: {
          sessionKey: session.sessionKey,
          settlement: session.settlement,
          alreadyCompleted: true
        }
      });
    }

    const { scenarioMap, npcMap } = await loadScenarioAndNpcMaps();
    const scenario = scenarioMap[session.scenarioId] || scenarioGraph[session.scenarioId];
    const npc = npcMap[session.npcId] || npcProfiles[session.npcId];

    const statement = finalStatement || (session.history.length > 0 ? session.history[session.history.length - 1].content : "Thank you for looking into my reservation.");

    const fullSettlement = await buildAndFinalizeSettlement(session, {
      scenario,
      npc,
      finalStatement: statement,
      userId: req.session?.userid,
      chapterId: chapter
    });

    res.json({
      success: true,
      data: {
        sessionKey: session.sessionKey,
        settlement: fullSettlement
      }
    });
  } catch (error) {
    console.error('[AVG Check Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/sync-words
 * 将本局破局金句中的高频核心词与实战词块同步沉淀至模块 A (UserWord sence=chapter, source='avg_boss')
 */
router.post('/sync-words', async (req, res) => {
  try {
    const { sessionId: rawSessionId = 'default', sessionKey: explicitSessionKey = '', chapter = 'A', words = [], takeaway = '' } = req.body || {};
    const userId = req.session?.userid;

    if (!userId) {
      return res.json({
        success: true,
        data: {
          loggedIn: false,
          requiresLogin: true,
          syncedCount: 0,
          syncedWords: [],
          message: '当前为独立试玩状态，暂未绑定学习账号；登录后结算即可永久同步至【模块 A：明日复习计划】。'
        }
      });
    }

    const sessionId = resolveSessionId(req, rawSessionId);
    let session = null;

    if (explicitSessionKey) {
      const cached = sessions.get(sessionId);
      if (cached && cached.sessionKey === explicitSessionKey) {
        session = cached;
      } else if (mongoose.connection.readyState === 1) {
        const doc = await AvgRoleplaySession.findOne({ sessionKey: explicitSessionKey, userId });
        if (doc) {
          session = hydrateSessionFromDoc(doc);
        }
      }
    }

    if (!session) {
      session = await getOrCreateSession(sessionId, null, {
        userId: req.session?.userid || null,
        chapter
      });
    }

    const effectiveChapter = String(session?.chapter || chapter || 'A').toUpperCase();
    const candidateWords = [...(Array.isArray(words) ? words : [])];
    const effectiveTakeaway = takeaway || session?.settlement?.oneKeyTakeaway?.nativeSentence || session?.settlement?.oneKeyTakeaway?.english || '';

    // 提取金句与命中词块中的核心英文实词
    const rawTokens = [];
    if (effectiveTakeaway) {
      rawTokens.push(...effectiveTakeaway.toLowerCase().split(/[^a-z]+/));
    }
    if (session?.allWeaponsHit) {
      Array.from(session.allWeaponsHit).forEach(phrase => {
        rawTokens.push(...String(phrase).toLowerCase().split(/[^a-z]+/));
      });
    }

    const cmsBank = await cmsContentService.getChapterWordsForLearning(effectiveChapter);
    const bankKeywords = (cmsBank || getSceneWordBank(effectiveChapter) || []).map(item => item.word.toLowerCase());
    bankKeywords.forEach(kw => {
      if (rawTokens.includes(kw)) {
        candidateWords.push(kw);
      }
    });

    const syncedWords = await syncUserWordsForScene({
      userId,
      words: candidateWords,
      chapter: effectiveChapter,
      source: 'avg_boss',
      dueNow: true
    });

    if (session) {
      const nextSynced = Array.from(new Set([...(session.syncedWords || []), ...syncedWords.map(w => w.word || w)]));
      session.syncedWords = nextSynced;
      await persistAvgSession(session);
      const cached = sessions.get(sessionId);
      if (cached && cached.sessionKey === session.sessionKey) {
        cached.syncedWords = nextSynced;
      }
    }

    res.json({
      success: true,
      data: {
        loggedIn: true,
        requiresLogin: false,
        chapter: effectiveChapter,
        syncedCount: syncedWords.length,
        syncedWords,
        message: `已将 ${syncedWords.length} 个本局核心词汇同步至【模块 A：复习计划】！`
      }
    });
  } catch (error) {
    console.error('[AVG Sync Words Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/reveal-subtitle
 * 二周目盲听模式：记录玩家点击“显露台词”次数（触发后剥夺黑金纯度认证）
 */
router.post('/reveal-subtitle', async (req, res) => {
  try {
    const { sessionId: rawSessionId = 'default', bubbleKey = 'unknown' } = req.body || {};
    const sessionId = resolveSessionId(req, rawSessionId);
    const session = await getOrCreateSession(sessionId, null, {
      userId: req.session?.userid || null
    });
    if (!session.revealedIndices.includes(bubbleKey)) {
      session.revealedIndices.push(bubbleKey);
      session.subtitleRevealedCount += 1;
      await persistAvgSession(session);
    }
    res.json({
      success: true,
      data: {
        subtitleRevealedCount: session.subtitleRevealedCount,
        revealedIndices: session.revealedIndices
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/peek-clue
 * 二周目盲听微梯缓冲：仅查看要点线索（1次内扣5分但保留黑金资格；>=2次放弃纯度）
 */
router.post('/peek-clue', async (req, res) => {
  try {
    const { sessionId: rawSessionId = 'default', bubbleKey = 'opening' } = req.body || {};
    const sessionId = resolveSessionId(req, rawSessionId);
    const session = await getOrCreateSession(sessionId, null, {
      userId: req.session?.userid || null
    });
    if (!Array.isArray(session.peekedClueKeys)) {
      session.peekedClueKeys = [];
    }
    if (!session.peekedClueKeys.includes(bubbleKey)) {
      session.peekedClueKeys.push(bubbleKey);
      session.cluePeekCount = (session.cluePeekCount || 0) + 1;
      await persistAvgSession(session);
    }
    res.json({
      success: true,
      data: {
        cluePeekCount: session.cluePeekCount,
        peekedClueKeys: session.peekedClueKeys,
        liveScore: computeLiveRapportScore(session),
        stillEligibleForBlackGold: (session.subtitleRevealedCount || 0) === 0 && session.cluePeekCount <= 1
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/avg-test/history
 * 查询当前登录用户的 AVG 角色扮演历史对局列表
 */
router.get('/history', async (req, res) => {
  try {
    const userId = req.session?.userid;
    if (!userId) {
      return res.status(401).json({ success: false, message: '请先登录查看角色扮演历史记录' });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const baseUserScope = {
      userId,
      $or: [{ round: { $gt: 0 } }, { status: 'completed' }]
    };
    const filter = { ...baseUserScope };
    if (req.query.chapter) {
      filter.chapter = String(req.query.chapter).trim().toUpperCase();
    }
    if (req.query.status && ['active', 'completed', 'abandoned'].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.runMode && ['standard', 'ng_plus'].includes(req.query.runMode)) {
      filter.runMode = req.query.runMode;
    }

    const [items, total, allRunsCount, completedDocs] = await Promise.all([
      AvgRoleplaySession.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('sessionKey chapter scenarioId npcId runMode status round activeTwist usedCardsMode usedFullScaffold cluePeekCount subtitleRevealedCount allWeaponsHit factsVerified settlement syncedWords aiModelId startedAt completedAt createdAt')
        .lean(),
      AvgRoleplaySession.countDocuments(filter),
      AvgRoleplaySession.countDocuments(baseUserScope),
      AvgRoleplaySession.find({ userId, status: 'completed' })
        .select('settlement.finalScore settlement.stars settlement.prestigeTier')
        .lean()
    ]);

    const { scenarioMap, npcMap } = await loadScenarioAndNpcMaps();
    const enrichedItems = items.map(item => {
      const scenario = scenarioMap[item.scenarioId] || scenarioMap['scenario_hotel_01'] || scenarioGraph['scenario_hotel_01'];
      const npc = npcMap[item.npcId] || npcMap['arthur'] || npcProfiles['arthur'];
      return {
        ...item,
        scenarioTitle: scenario?.title || '午夜入住：消失的预订单',
        sceneName: scenario?.sceneVisual?.sceneName || '',
        npcName: npc?.name || 'Arthur Pendelton',
        npcTitle: npc?.title || ''
      };
    });

    const bestScore = completedDocs.reduce((m, d) => Math.max(m, d.settlement?.finalScore || 0), 0);
    const bestStars = completedDocs.reduce((m, d) => Math.max(m, d.settlement?.stars || 0), 0);
    const blackGoldCount = completedDocs.filter(d => d.settlement?.prestigeTier === 'black_gold').length;

    res.json({
      success: true,
      data: {
        sessions: enrichedItems,
        stats: {
          totalRuns: allRunsCount,
          completedRuns: completedDocs.length,
          bestScore,
          bestStars,
          blackGoldCount
        },
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1
        }
      }
    });
  } catch (error) {
    console.error('[AVG History List Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/avg-test/history/:id
 * 查询单局角色扮演完整对白与结案小票回放
 */
router.get('/history/:id', async (req, res) => {
  try {
    const userId = req.session?.userid;
    if (!userId) {
      return res.status(401).json({ success: false, message: '请先登录' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: '无效的对局记录 ID' });
    }

    const sessionDoc = await AvgRoleplaySession.findOne({ _id: req.params.id, userId }).lean();
    if (!sessionDoc) {
      return res.status(404).json({ success: false, message: '角色扮演记录不存在' });
    }

    const { scenarioMap, npcMap } = await loadScenarioAndNpcMaps();
    const scenario = scenarioMap[sessionDoc.scenarioId] || scenarioMap['scenario_hotel_01'] || scenarioGraph['scenario_hotel_01'];
    const npc = npcMap[sessionDoc.npcId] || npcMap['arthur'] || npcProfiles['arthur'];
    const twistId = sessionDoc.activeTwist?.twistId;
    const twistObj = twistId
      ? (scenario?.ngPlusTwists || []).find(t => t.twistId === twistId)
      : null;
    const openingLine = (sessionDoc.runMode === 'ng_plus' && twistObj?.openingLine)
      ? twistObj.openingLine
      : (scenario?.openingLine || '');

    res.json({
      success: true,
      data: {
        ...sessionDoc,
        scenarioTitle: scenario?.title || '午夜入住：消失的预订单',
        sceneName: scenario?.sceneVisual?.sceneName || '',
        npcName: npc?.name || 'Arthur Pendelton',
        npcTitle: npc?.title || '',
        ttsVoice: npc?.ttsVoice || 'Charon',
        openingLine
      }
    });
  } catch (error) {
    console.error('[AVG History Detail Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/avg-test/reset
 * GET  /api/avg-test/reset
 */
router.all('/reset', async (req, res) => {
  try {
    const rawSessionId = req.body?.sessionId || req.query?.sessionId || 'default';
    const sessionGroupKey = resolveSessionId(req, rawSessionId);
    const runMode = req.body?.runMode || req.query?.runMode || null;
    const chapter = String(req.body?.chapter || req.query?.chapter || 'A').toUpperCase();
    const scenarioId = (req.body?.scenarioId || req.query?.scenarioId)
      ? String(req.body?.scenarioId || req.query?.scenarioId)
      : undefined;

    const cached = sessions.get(sessionGroupKey);
    if (cached && cached.status === 'active' && (cached.round > 0 || cached.history?.length > 0)) {
      cached.status = 'abandoned';
      cached.completedAt = new Date();
      await persistAvgSession(cached);
    }

    if (mongoose.connection.readyState === 1) {
      await AvgRoleplaySession.updateMany(
        { sessionGroupKey, status: 'active', round: { $gt: 0 } },
        { $set: { status: 'abandoned', completedAt: new Date() } }
      );
      await AvgRoleplaySession.deleteMany({ sessionGroupKey, status: 'active', round: 0 });
    }

    sessions.delete(sessionGroupKey);
    if (runMode) {
      await getOrCreateSession(sessionGroupKey, runMode, {
        userId: req.session?.userid || null,
        chapter,
        scenarioId
      });
    }
    res.json({ success: true, message: 'Session reset successfully', runMode: runMode || 'standard' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
