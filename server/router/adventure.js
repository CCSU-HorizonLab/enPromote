const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const AdventureAttempt = require('../modules/AdventureAttempt');
const { logger, logApiError } = require('../utils/logger');

const VALID_LEVEL_KEYS = new Set(['wordP', 'spellP', 'listenP', 'customsP', 'coverP']);

/**
 * 保存闯关单关训练记录（代替纯 localStorage 留存每关表现与单词自评快照）
 * POST /api/adventure/attempts
 */
router.post('/attempts', async (req, res) => {
  try {
    const userid = req.session?.userid;
    if (!userid) {
      return res.status(401).json({ code: 401, message: '请先登录' });
    }

    const {
      chapter = 'A',
      levelKey,
      totalCount = 0,
      correctCount = 0,
      vagueCount = 0,
      unknownCount = 0,
      accuracy = 0,
      durationSeconds = 0,
      itemResults = [],
      relatedSessionId = ''
    } = req.body || {};

    if (!levelKey || !VALID_LEVEL_KEYS.has(levelKey)) {
      return res.status(400).json({ code: 400, message: '无效的闯关关卡类型 levelKey' });
    }

    const normalizedChapter = String(chapter || 'A').trim().toUpperCase();
    const safeResults = Array.isArray(itemResults)
      ? itemResults.slice(0, 200).map((item) => ({
          word: typeof item?.word === 'string' ? item.word.trim() : '',
          questionId:
            item?.questionId && mongoose.isValidObjectId(item.questionId)
              ? item.questionId
              : null,
          status: typeof item?.status === 'string' ? item.status : '',
          isCorrect: typeof item?.isCorrect === 'boolean' ? item.isCorrect : null,
          selectedAnswer: item?.selectedAnswer ? String(item.selectedAnswer) : '',
          correctAnswer: item?.correctAnswer ? String(item.correctAnswer) : ''
        }))
      : [];

    const doc = await AdventureAttempt.create({
      userId: userid,
      chapter: normalizedChapter,
      levelKey,
      totalCount: Math.max(0, Number(totalCount) || 0),
      correctCount: Math.max(0, Number(correctCount) || 0),
      vagueCount: Math.max(0, Number(vagueCount) || 0),
      unknownCount: Math.max(0, Number(unknownCount) || 0),
      accuracy: Math.min(100, Math.max(0, Number(accuracy) || 0)),
      durationSeconds: Math.max(0, Number(durationSeconds) || 0),
      itemResults: safeResults,
      relatedSessionId: typeof relatedSessionId === 'string' ? relatedSessionId : '',
      completedAt: new Date()
    });

    res.json({
      code: 200,
      message: '闯关记录已保存',
      data: doc
    });
  } catch (error) {
    logger.error('保存闯关记录失败:', error);
    logApiError(req, error, 500);
    res.status(500).json({ code: 500, message: '保存闯关记录失败' });
  }
});

/**
 * 查询闯关历史记录
 * GET /api/adventure/attempts
 */
router.get('/attempts', async (req, res) => {
  try {
    const userid = req.session?.userid;
    if (!userid) {
      return res.status(401).json({ code: 401, message: '请先登录' });
    }

    const filter = { userId: userid };
    if (req.query.chapter) {
      filter.chapter = String(req.query.chapter).trim().toUpperCase();
    }
    if (req.query.levelKey && VALID_LEVEL_KEYS.has(req.query.levelKey)) {
      filter.levelKey = req.query.levelKey;
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    const [attempts, total] = await Promise.all([
      AdventureAttempt.find(filter)
        .sort({ completedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AdventureAttempt.countDocuments(filter)
    ]);

    res.json({
      code: 200,
      message: '获取成功',
      data: {
        attempts,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1
        }
      }
    });
  } catch (error) {
    logger.error('查询闯关记录失败:', error);
    logApiError(req, error, 500);
    res.status(500).json({ code: 500, message: '查询闯关记录失败' });
  }
});

/**
 * 获取指定章节最近一次第 1 关词汇熟悉度自评快照（供第 2/3 关靶向分流读取）
 * GET /api/adventure/assessments/:chapter
 */
router.get('/assessments/:chapter', async (req, res) => {
  try {
    const userid = req.session?.userid;
    if (!userid) {
      return res.status(401).json({ code: 401, message: '请先登录' });
    }

    const chapter = String(req.params.chapter || 'A').trim().toUpperCase();
    const latestWordAttempt = await AdventureAttempt.findOne({
      userId: userid,
      chapter,
      levelKey: 'wordP'
    })
      .sort({ completedAt: -1 })
      .lean();

    const assessments = {};
    if (latestWordAttempt && Array.isArray(latestWordAttempt.itemResults)) {
      for (const item of latestWordAttempt.itemResults) {
        if (item.word && item.status) {
          assessments[item.word] = item.status;
        }
      }
    }

    res.json({
      code: 200,
      message: '获取成功',
      data: {
        chapter,
        assessments,
        attemptId: latestWordAttempt?._id || null,
        completedAt: latestWordAttempt?.completedAt || null
      }
    });
  } catch (error) {
    logger.error('获取词汇熟悉度快照失败:', error);
    logApiError(req, error, 500);
    res.status(500).json({ code: 500, message: '获取词汇熟悉度快照失败' });
  }
});

module.exports = router;
