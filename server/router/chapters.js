const express = require('express');
const router = express.Router();
const cmsContentService = require('../services/cmsContentService');
const Word = require('../modules/Word');
const mongoose = require('mongoose');

/**
 * GET /api/chapters
 * 获取已发布的场景章节列表（供学习端 /chapters、/adventure-story、/adventure 动态读取）
 */
router.get('/', async (req, res) => {
  try {
    const chapters = await cmsContentService.listChapters({ includeDraft: false });
    let wordCountsByChapter = {};
    if (mongoose.connection.readyState === 1) {
      const counts = await Word.aggregate([
        { $group: { _id: '$chapter', count: { $sum: 1 } } }
      ]);
      wordCountsByChapter = counts.reduce((acc, row) => {
        if (row._id) acc[String(row._id).toUpperCase()] = row.count;
        return acc;
      }, {});
    }

    const enriched = chapters.map(ch => ({
      ...ch,
      wordCount: wordCountsByChapter[ch.chapterId] || (Array.isArray(ch.previewVocabulary) ? ch.previewVocabulary.length : 0)
    }));

    return res.json({
      code: 200,
      message: '获取章节列表成功',
      data: enriched
    });
  } catch (error) {
    console.error('获取章节列表失败:', error);
    return res.status(500).json({ code: 500, message: '获取章节列表失败' });
  }
});

module.exports = router;
