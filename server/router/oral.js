
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const multer = require('multer');
const xunfeiIseService = require('../services/xunfeiIseService');
const mockXunfeiIseService = require('../services/mockXunfeiIseService');
const OralPracticeRecord = require('../modules/OralPracticeRecord');
const StudyRecordService = require('../modules/StudyRecordService');
const { logger } = require('../utils/logger');

// 根据环境变量决定使用真实API还是模拟服务
const USE_MOCK_ISE = process.env.USE_MOCK_ISE === 'true';
const iseService = USE_MOCK_ISE ? mockXunfeiIseService : xunfeiIseService;
const VALID_PRACTICE_MODES = new Set(['word', 'sentence', 'paragraph', 'free', 'coach_retry']);
const VALID_ORAL_LEVELS = new Set(['primary', 'junior', 'senior', 'college']);
const VALID_ORAL_SOURCES = new Set(['oral_page', 'review_ai_chat', 'avg_speak', 'batch']);

async function persistOralEvaluation({ req, text, category, level, result, advice, batchGroupId = '' }) {
  const userid = req.session?.userid;
  if (!userid || mongoose.connection.readyState !== 1 || !result) {
    return null;
  }
  try {
    const rawWords = Array.isArray(result?.details?.words) ? result.details.words : [];
    const wordDetails = rawWords.map((w) => ({
      text: String(w.text || ''),
      score: Number(w.score) || 0,
      timeLen: Number(w.timeLen) || 0,
      phonemes: Array.isArray(w.phonemes)
        ? w.phonemes.map((p) => ({
            text: String(p.text || p.phoneme || ''),
            phoneme: String(p.phoneme || p.text || ''),
            score: Number(p.score) || 0
          }))
        : []
    }));

    const weakWords = wordDetails
      .filter((w) => w.score > 0 && w.score < 82)
      .sort((a, b) => a.score - b.score)
      .slice(0, 6)
      .map((w) => ({ text: w.text, score: Math.round(w.score) }));

    const requestedMode = req.body?.practiceMode;
    const practiceMode = VALID_PRACTICE_MODES.has(requestedMode)
      ? requestedMode
      : (VALID_PRACTICE_MODES.has(category) ? category : 'sentence');
    const evalLevel = VALID_ORAL_LEVELS.has(level) ? level : 'senior';
    const requestedSource = req.body?.source;
    const source = VALID_ORAL_SOURCES.has(requestedSource)
      ? requestedSource
      : (batchGroupId ? 'review_ai_chat' : 'oral_page');
    const parentRecordId =
      req.body?.parentRecordId && mongoose.isValidObjectId(req.body.parentRecordId)
        ? req.body.parentRecordId
        : null;

    const totalMs = wordDetails.reduce((acc, w) => acc + (w.timeLen || 0), 0);
    const durationSeconds = totalMs > 0 ? Number((totalMs / 1000).toFixed(2)) : 0;

    const doc = await OralPracticeRecord.create({
      userId: userid,
      chapter: req.body?.chapter ? String(req.body.chapter).trim().toUpperCase() : '',
      practiceMode,
      evalLevel,
      source,
      batchGroupId,
      parentRecordId,
      targetText: String(text || ''),
      audioFormat: req.file?.mimetype || '',
      audioSizeBytes: req.file?.size || 0,
      durationSeconds,
      engine: USE_MOCK_ISE ? 'mock_ise' : 'xunfei_ise',
      overallScore: Math.min(100, Math.max(0, Number(result.overallScore) || 0)),
      dimensions: {
        accuracy: Number(result.dimensions?.accuracy) || 0,
        fluency: Number(result.dimensions?.fluency) || 0,
        integrity: Number(result.dimensions?.integrity) || 0,
        pronunciation: Number(result.dimensions?.pronunciation) || 0,
        speed: Number(result.dimensions?.speed) || 0,
        intonation: Number(result.dimensions?.intonation) || 0
      },
      weakWords,
      wordDetails,
      advice: advice || null
    });

    try {
      const minutes = Math.max(0.2, Number((Math.max(durationSeconds, 12) / 60).toFixed(2)));
      await StudyRecordService.recordStudyActivity(String(userid), 'oral', {
        studyTime: minutes,
        wordsCount: wordDetails.length || 1,
        accuracy: doc.overallScore,
        score: doc.overallScore
      });
    } catch (srErr) {
      logger.warn('记录口语 StudyRecord 失败（忽略不影响评测返回）:', srErr);
    }

    return doc._id;
  } catch (err) {
    logger.warn('保存口语评测记录失败:', err);
    return null;
  }
}

logger.info(`口语评测服务模式: ${USE_MOCK_ISE ? '模拟模式' : '真实API模式(科大讯飞)'}`);

// 配置音频文件上传
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 限制10MB
  },
  fileFilter: (req, file, cb) => {
    // 只允许音频文件，包括PCM格式
    if (file.mimetype.startsWith('audio/') || 
        file.mimetype === 'application/octet-stream' ||
        file.originalname.endsWith('.pcm') ||
        file.originalname.endsWith('.wav') ||
        file.originalname.endsWith('.webm')) {
      cb(null, true);
    } else {
      cb(new Error('只允许上传音频文件'));
    }
  }
});

/**
 * 口语评测接口
 * POST /api/oral/evaluate
 * 
 * 请求参数:
 * - audio: 音频文件 (form-data)
 * - text: 待评测文本
 * - category: 评测类型 (word/sentence/paragraph/free)
 * - level: 评测等级 (primary/junior/senior/college)
 * 
 * 返回结果:
 * - overallScore: 总体评分 (0-100)
 * - dimensions: 维度评分 (accuracy/fluency/integrity/pronunciation)
 * - details: 详细信息 (words/phonemes)
 * - advice: 评测建议
 */
router.post('/evaluate', upload.single('audio'), async (req, res) => {
  try {
    const { text, category = 'sentence', level = 'senior' } = req.body;

    // 添加详细日志
    logger.info('收到评测请求', {
      hasFile: !!req.file,
      fileName: req.file?.originalname,
      fileSize: req.file?.size,
      mimetype: req.file?.mimetype,
      text,
      category,
      level
    });

    // 参数验证
    if (!req.file) {
      logger.warn('未上传音频文件');
      return res.status(400).json({
        success: false,
        message: '请上传音频文件'
      });
    }

    if (!text) {
      logger.warn('未提供待评测文本');
      return res.status(400).json({
        success: false,
        message: '请提供待评测文本'
      });
    }

    // 执行评测
    const result = await iseService.evaluate(
      {
        text,
        category,
        level
      },
      req.file.buffer
    );

    // 生成评测建议
    const advice = iseService.generateAdvice(result);
    const recordId = await persistOralEvaluation({
      req,
      text,
      category,
      level,
      result,
      advice
    });

    // 返回结果
    res.json({
      success: true,
      data: {
        ...result,
        advice,
        ...(recordId ? { recordId: String(recordId) } : {})
      }
    });

  } catch (error) {
    logger.error('口语评测失败:', error);
    res.status(500).json({
      success: false,
      message: '评测失败: ' + error.message
    });
  }
});

/**
 * 批量口语评测接口
 * POST /api/oral/batch-evaluate
 * 
 * 请求参数:
 * - audio: 音频文件 (form-data)
 * - texts: 待评测文本数组
 * - category: 评测类型
 * - level: 评测等级
 * 
 * 返回结果:
 * - results: 评测结果数组
 */
router.post('/batch-evaluate', upload.single('audio'), async (req, res) => {
  try {
    let { texts, category = 'sentence', level = 'senior' } = req.body;

    // 前端可能会把 texts 以 JSON 字符串形式传过来，这里做兼容解析
    if (typeof texts === 'string') {
      try {
        texts = JSON.parse(texts);
      } catch (e) {
        // 保留原值，后面由校验逻辑兜底返回 400
      }
    }

    // 参数验证
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: '请上传音频文件'
      });
    }

    if (!texts || !Array.isArray(texts) || texts.length === 0) {
      return res.status(400).json({
        success: false,
        message: '请提供待评测文本数组'
      });
    }

    // 执行批量评测
    const results = await Promise.all(
      texts.map(text =>
        iseService.evaluate(
          {
            text,
            category,
            level
          },
          req.file.buffer
        )
      )
    );

    // 为每个结果生成建议并落库（已登录用户自动保存）
    const batchGroupId = `oral_batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const resultsWithAdvice = await Promise.all(
      results.map(async (result, idx) => {
        const advice = iseService.generateAdvice(result);
        const recordId = await persistOralEvaluation({
          req,
          text: texts[idx] || '',
          category,
          level,
          result,
          advice,
          batchGroupId
        });
        return {
          ...result,
          advice,
          ...(recordId ? { recordId: String(recordId) } : {})
        };
      })
    );

    // 返回结果
    res.json({
      success: true,
      data: resultsWithAdvice
    });

  } catch (error) {
    logger.error('批量口语评测失败:', error);
    res.status(500).json({
      success: false,
      message: '批量评测失败: ' + error.message
    });
  }
});

/**
 * 获取评测配置
 * GET /api/oral/config
 * 
 * 返回结果:
 * - categories: 支持的评测类型
 * - levels: 支持的评测等级
 */
router.get('/config', (req, res) => {
    res.json({
      success: true,
      data: {
        categories: {
          word: '单词评测',
          sentence: '句子评测',
          paragraph: '段落评测',
          free: '自由说'
        },
        levels: {
          primary: '小学',
          junior: '初中',
          senior: '高中',
          college: '大学'
        }
      }
    });
});

/**
 * 获取当前用户的口语评测 & AI 口语教练反馈历史列表
 * GET /api/oral/history
 */
router.get('/history', async (req, res) => {
  try {
    const userid = req.session?.userid;
    if (!userid) {
      return res.status(401).json({ success: false, message: '请先登录查看口语评测历史' });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const filter = { userId: userid };
    if (req.query.practiceMode && VALID_PRACTICE_MODES.has(req.query.practiceMode)) {
      filter.practiceMode = req.query.practiceMode;
    }
    if (req.query.source && VALID_ORAL_SOURCES.has(req.query.source)) {
      filter.source = req.query.source;
    }

    const [records, total, allScores] = await Promise.all([
      OralPracticeRecord.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('-wordDetails')
        .lean(),
      OralPracticeRecord.countDocuments(filter),
      OralPracticeRecord.find({ userId: userid }).select('overallScore weakWords').sort({ createdAt: -1 }).limit(50).lean()
    ]);

    const avgScore = allScores.length > 0
      ? Math.round((allScores.reduce((s, r) => s + (r.overallScore || 0), 0) / allScores.length) * 10) / 10
      : 0;

    const weakFreq = new Map();
    for (const r of allScores) {
      for (const w of (r.weakWords || [])) {
        const key = String(w.text || '').toLowerCase();
        if (!key) continue;
        const curr = weakFreq.get(key) || { text: w.text, count: 0, latestScore: w.score };
        curr.count += 1;
        weakFreq.set(key, curr);
      }
    }
    const recentWeakWords = Array.from(weakFreq.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    res.json({
      success: true,
      data: {
        records,
        stats: {
          totalCount: total,
          avgScore,
          recentWeakWords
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
    logger.error('获取口语历史失败:', error);
    res.status(500).json({ success: false, message: '获取口语历史失败' });
  }
});

/**
 * 获取单条口语评测完整详情（含词/音素明细和教练反馈）
 * GET /api/oral/history/:id
 */
router.get('/history/:id', async (req, res) => {
  try {
    const userid = req.session?.userid;
    if (!userid) {
      return res.status(401).json({ success: false, message: '请先登录' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: '无效的口语记录 ID' });
    }

    const record = await OralPracticeRecord.findOne({ _id: req.params.id, userId: userid }).lean();
    if (!record) {
      return res.status(404).json({ success: false, message: '口语记录不存在' });
    }

    res.json({ success: true, data: record });
  } catch (error) {
    logger.error('获取口语记录详情失败:', error);
    res.status(500).json({ success: false, message: '获取口语记录详情失败' });
  }
});

module.exports = router;
