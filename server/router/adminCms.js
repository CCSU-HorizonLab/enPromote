const express = require('express');
const mongoose = require('mongoose');
const CmsChapter = require('../modules/CmsChapter');
const CmsScenario = require('../modules/CmsScenario');
const CmsNpc = require('../modules/CmsNpc');
const Word = require('../modules/Word');
const { requireAdmin } = require('../middleware/auth');
const { recordAuditLog } = require('../utils/auditLog');
const { logger, logApiError } = require('../utils/logger');
const cmsContentService = require('../services/cmsContentService');

const router = express.Router();

const CATEGORY_LABELS = {
  travel: '旅行出行',
  food: '餐饮购物',
  work: '校园职场',
  life: '生活服务'
};

function sanitizeStringArray(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map(item => String(item || '').trim())
    .filter(Boolean);
}

function buildWordFields(body = {}, existing = null) {
  const rawWord = typeof body.word === 'string' ? body.word.trim().toLowerCase() : (existing?.word || '');
  const meaning = typeof body.chineseMeaning === 'string'
    ? body.chineseMeaning.trim()
    : (typeof body.mean === 'string' ? body.mean.trim() : (existing?.chineseMeaning || ''));
  const phonetic = typeof body.phonetic === 'string'
    ? body.phonetic.trim()
    : (typeof body.phonetic_symbol === 'string' ? body.phonetic_symbol.trim() : (existing?.phonetics?.[0]?.text || ''));
  const partOfSpeech = typeof body.partOfSpeech === 'string'
    ? body.partOfSpeech.trim()
    : (existing?.meanings?.[0]?.partOfSpeech || 'noun');
  const example = typeof body.example === 'string'
    ? body.example.trim()
    : (existing?.example || existing?.meanings?.[0]?.definitions?.[0]?.example || '');
  const chapter = typeof body.chapter === 'string' && body.chapter.trim()
    ? body.chapter.trim().toUpperCase()
    : (existing?.chapter || 'A');
  const scenario = typeof body.scenario === 'string' && body.scenario.trim()
    ? body.scenario.trim()
    : (existing?.scenario || 'hotel');
  const combatRole = typeof body.combatRole === 'string'
    ? body.combatRole.trim()
    : (existing?.combatRole || 'domain_chunk');
  const sortOrder = body.sortOrder !== undefined ? (Number(body.sortOrder) || 0) : (existing?.sortOrder || 0);
  const source = typeof body.source === 'string' && body.source.trim()
    ? body.source.trim()
    : (existing?.source || 'scene_bank');

  return {
    word: rawWord,
    chineseMeaning: meaning,
    phonetics: phonetic ? [{ text: phonetic, audio: existing?.phonetics?.[0]?.audio || '' }] : [],
    meanings: [
      {
        partOfSpeech: partOfSpeech || 'noun',
        definitions: [{ definition: meaning, example }]
      }
    ],
    chapter,
    scenario,
    example,
    combatRole,
    sortOrder,
    source
  };
}

// ==========================================
// 1. 场景章节 CMS (/api/admin/cms/chapters)
// ==========================================
router.get('/chapters', async (req, res) => {
  try {
    const chapters = await cmsContentService.listChapters({ includeDraft: true });
    const counts = await Word.aggregate([
      { $group: { _id: '$chapter', count: { $sum: 1 } } }
    ]);
    const countMap = counts.reduce((acc, row) => {
      if (row._id) acc[String(row._id).toUpperCase()] = row.count;
      return acc;
    }, {});

    const items = chapters.map(ch => ({
      ...ch,
      wordCount: countMap[ch.chapterId] || 0
    }));

    return res.json({ code: 200, message: '获取章节列表成功', data: items });
  } catch (error) {
    logger.error('CMS 获取章节失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '获取章节列表失败' });
  }
});

router.post('/chapters', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureChaptersSeeded();
    const body = req.body || {};
    const chapterId = String(body.chapterId || '').trim().toUpperCase();
    const name = String(body.name || '').trim();

    if (!chapterId || !/^[A-Z0-9_-]{1,12}$/.test(chapterId)) {
      return res.status(400).json({ code: 400, message: '章节编号需为 1~12 位大写字母、数字或下划线' });
    }
    if (!name) {
      return res.status(400).json({ code: 400, message: '章节名称不能为空' });
    }

    const exists = await CmsChapter.findOne({ chapterId });
    if (exists) {
      return res.status(409).json({ code: 409, message: `章节 ${chapterId} 已存在` });
    }

    const category = ['travel', 'food', 'work', 'life'].includes(body.category) ? body.category : 'travel';
    const created = await CmsChapter.create({
      chapterId,
      name,
      shortName: String(body.shortName || name).trim(),
      category,
      categoryLabel: String(body.categoryLabel || CATEGORY_LABELS[category] || '旅行出行').trim(),
      scenario: String(body.scenario || chapterId.toLowerCase()).trim(),
      scenarioLabel: String(body.scenarioLabel || `${chapterId} Mission`).trim(),
      description: String(body.description || '').trim(),
      storyTitle: String(body.storyTitle || `${name} 实战`).trim(),
      avgScenarioId: String(body.avgScenarioId || '').trim(),
      bossName: String(body.bossName || 'Arthur').trim(),
      bossRole: String(body.bossRole || '').trim(),
      bossAvatar: String(body.bossAvatar || '🛎️').trim(),
      color: String(body.color || '#4A90E2').trim(),
      previewVocabulary: sanitizeStringArray(body.previewVocabulary),
      aiPrompt: String(body.aiPrompt || '').trim(),
      sortOrder: Number(body.sortOrder) || 0,
      status: body.status === 'draft' ? 'draft' : 'published',
      updatedByUsername: req.authUser?.username || ''
    });

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_CREATE_CHAPTER', {
      targetType: 'chapter',
      targetId: chapterId,
      reason: String(body.reason || '').slice(0, 200),
      details: { name, status: created.status }
    });

    return res.json({ code: 200, message: '场景章节创建成功', data: created });
  } catch (error) {
    logger.error('CMS 创建章节失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '创建章节失败' });
  }
});

router.put('/chapters/:chapterId', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureChaptersSeeded();
    const chapterId = String(req.params.chapterId || '').trim().toUpperCase();
    const existing = await CmsChapter.findOne({ chapterId });
    if (!existing) {
      return res.status(404).json({ code: 404, message: '章节不存在' });
    }

    const body = req.body || {};
    const category = body.category && ['travel', 'food', 'work', 'life'].includes(body.category)
      ? body.category
      : existing.category;

    if (typeof body.name === 'string' && body.name.trim()) existing.name = body.name.trim();
    if (typeof body.shortName === 'string') existing.shortName = body.shortName.trim();
    existing.category = category;
    existing.categoryLabel = typeof body.categoryLabel === 'string' && body.categoryLabel.trim()
      ? body.categoryLabel.trim()
      : (CATEGORY_LABELS[category] || existing.categoryLabel);
    if (typeof body.scenario === 'string' && body.scenario.trim()) existing.scenario = body.scenario.trim();
    if (typeof body.scenarioLabel === 'string') existing.scenarioLabel = body.scenarioLabel.trim();
    if (typeof body.description === 'string') existing.description = body.description.trim();
    if (typeof body.storyTitle === 'string') existing.storyTitle = body.storyTitle.trim();
    if (typeof body.avgScenarioId === 'string') existing.avgScenarioId = body.avgScenarioId.trim();
    if (typeof body.bossName === 'string') existing.bossName = body.bossName.trim();
    if (typeof body.bossRole === 'string') existing.bossRole = body.bossRole.trim();
    if (typeof body.bossAvatar === 'string') existing.bossAvatar = body.bossAvatar.trim();
    if (typeof body.color === 'string') existing.color = body.color.trim();
    if (Array.isArray(body.previewVocabulary)) existing.previewVocabulary = sanitizeStringArray(body.previewVocabulary);
    if (typeof body.aiPrompt === 'string') existing.aiPrompt = body.aiPrompt.trim();
    if (body.sortOrder !== undefined) existing.sortOrder = Number(body.sortOrder) || 0;
    if (body.status === 'published' || body.status === 'draft') existing.status = body.status;
    existing.updatedByUsername = req.authUser?.username || '';

    await existing.save();
    cmsContentService.invalidateCache();

    await recordAuditLog(req, 'ADMIN_UPDATE_CHAPTER', {
      targetType: 'chapter',
      targetId: chapterId,
      reason: String(body.reason || '').slice(0, 200),
      details: { name: existing.name, status: existing.status }
    });

    return res.json({ code: 200, message: '章节配置已更新', data: existing });
  } catch (error) {
    logger.error('CMS 更新章节失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '更新章节失败' });
  }
});

router.delete('/chapters/:chapterId', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureChaptersSeeded();
    const chapterId = String(req.params.chapterId || '').trim().toUpperCase();
    const deleted = await CmsChapter.findOneAndDelete({ chapterId });
    if (!deleted) {
      return res.status(404).json({ code: 404, message: '章节不存在' });
    }

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_DELETE_CHAPTER', {
      targetType: 'chapter',
      targetId: chapterId,
      reason: String(req.body?.reason || req.query?.reason || '').slice(0, 200),
      details: { name: deleted.name }
    });

    return res.json({ code: 200, message: '章节已删除' });
  } catch (error) {
    logger.error('CMS 删除章节失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '删除章节失败' });
  }
});

// ==========================================
// 2. 词库 CMS (/api/admin/cms/words)
// ==========================================
router.get('/words', async (req, res) => {
  try {
    await cmsContentService.ensureSceneWordsSeeded();
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(Number.parseInt(req.query.pageSize, 10) || 20, 1), 100);
    const chapter = typeof req.query.chapter === 'string' ? req.query.chapter.trim().toUpperCase() : '';
    const source = typeof req.query.source === 'string' ? req.query.source.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 80) : '';

    const filter = {};
    if (chapter) filter.chapter = chapter;
    if (source) filter.source = source;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(escaped, 'i');
      filter.$or = [
        { word: pattern },
        { chineseMeaning: pattern },
        { scenario: pattern }
      ];
    }

    const [total, docs] = await Promise.all([
      Word.countDocuments(filter),
      Word.find(filter)
        .sort({ chapter: 1, sortOrder: 1, createTime: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean()
    ]);

    const items = docs.map(doc => ({
      ...cmsContentService.mapWordDocToSceneItem(doc),
      _id: String(doc._id),
      source: doc.source || '',
      createTime: doc.createTime
    }));

    return res.json({
      code: 200,
      message: '获取词库列表成功',
      data: {
        items,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize) || 1
        }
      }
    });
  } catch (error) {
    logger.error('CMS 获取词库失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '获取词库失败' });
  }
});

router.post('/words', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureSceneWordsSeeded();
    const fields = buildWordFields(req.body || {});
    if (!fields.word) {
      return res.status(400).json({ code: 400, message: '单词文本不能为空' });
    }

    const dup = await Word.findOne({ word: fields.word, chapter: fields.chapter });
    if (dup) {
      return res.status(409).json({ code: 409, message: `章节 ${fields.chapter} 中已存在单词 "${fields.word}"` });
    }

    const created = await Word.create(fields);
    cmsContentService.invalidateCache();

    await recordAuditLog(req, 'ADMIN_CREATE_WORD', {
      targetType: 'word',
      targetId: String(created._id),
      details: { word: created.word, chapter: created.chapter }
    });

    return res.json({
      code: 200,
      message: '单词创建成功',
      data: { ...cmsContentService.mapWordDocToSceneItem(created.toObject()), _id: String(created._id) }
    });
  } catch (error) {
    logger.error('CMS 创建单词失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '创建单词失败' });
  }
});

router.post('/words/import', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureSceneWordsSeeded();
    const body = req.body || {};
    const defaultChapter = String(body.chapter || 'A').trim().toUpperCase();
    const defaultScenario = String(body.scenario || 'hotel').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      return res.status(400).json({ code: 400, message: '导入列表不能为空' });
    }
    if (rawItems.length > 200) {
      return res.status(400).json({ code: 400, message: '单次批量导入最多支持 200 个单词' });
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      const fields = buildWordFields({
        ...item,
        chapter: item.chapter || defaultChapter,
        scenario: item.scenario || defaultScenario,
        sortOrder: item.sortOrder !== undefined ? item.sortOrder : (i + 1)
      });
      if (!fields.word) {
        skippedCount += 1;
        continue;
      }

      const existing = await Word.findOne({ word: fields.word, chapter: fields.chapter });
      if (existing) {
        Object.assign(existing, fields);
        await existing.save();
        updatedCount += 1;
      } else {
        await Word.create(fields);
        createdCount += 1;
      }
    }

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_IMPORT_WORDS', {
      targetType: 'word',
      targetId: defaultChapter,
      details: { chapter: defaultChapter, createdCount, updatedCount, skippedCount }
    });

    return res.json({
      code: 200,
      message: `批量导入完成：新增 ${createdCount} 个，更新 ${updatedCount} 个`,
      data: { createdCount, updatedCount, skippedCount }
    });
  } catch (error) {
    logger.error('CMS 批量导入词库失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '批量导入失败' });
  }
});

router.put('/words/:wordId', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.wordId)) {
      return res.status(400).json({ code: 400, message: '无效的单词 ID' });
    }
    const existing = await Word.findById(req.params.wordId);
    if (!existing) {
      return res.status(404).json({ code: 404, message: '单词不存在' });
    }

    const fields = buildWordFields(req.body || {}, existing);
    if (!fields.word) {
      return res.status(400).json({ code: 400, message: '单词文本不能为空' });
    }

    Object.assign(existing, fields);
    await existing.save();
    cmsContentService.invalidateCache();

    await recordAuditLog(req, 'ADMIN_UPDATE_WORD', {
      targetType: 'word',
      targetId: String(existing._id),
      details: { word: existing.word, chapter: existing.chapter }
    });

    return res.json({
      code: 200,
      message: '单词已更新',
      data: { ...cmsContentService.mapWordDocToSceneItem(existing.toObject()), _id: String(existing._id) }
    });
  } catch (error) {
    logger.error('CMS 更新单词失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '更新单词失败' });
  }
});

router.delete('/words/:wordId', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.wordId)) {
      return res.status(400).json({ code: 400, message: '无效的单词 ID' });
    }
    const deleted = await Word.findByIdAndDelete(req.params.wordId);
    if (!deleted) {
      return res.status(404).json({ code: 404, message: '单词不存在' });
    }

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_DELETE_WORD', {
      targetType: 'word',
      targetId: String(deleted._id),
      details: { word: deleted.word, chapter: deleted.chapter }
    });

    return res.json({ code: 200, message: '单词已删除' });
  } catch (error) {
    logger.error('CMS 删除单词失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '删除单词失败' });
  }
});

// ==========================================
// 3. 角色扮演剧本 CMS (/api/admin/cms/scenarios)
// ==========================================
router.get('/scenarios', async (req, res) => {
  try {
    const scenarios = await cmsContentService.listScenarios({ includeDraft: true });
    return res.json({ code: 200, message: '获取剧本列表成功', data: scenarios });
  } catch (error) {
    logger.error('CMS 获取剧本失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '获取剧本列表失败' });
  }
});

router.post('/scenarios', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureScenariosSeeded();
    const body = req.body || {};
    const scenarioId = String(body.scenarioId || '').trim();
    const title = String(body.title || '').trim();

    if (!scenarioId || !/^[a-zA-Z0-9_-]{3,48}$/.test(scenarioId)) {
      return res.status(400).json({ code: 400, message: '剧本 ID 需为 3~48 位字母、数字或下划线' });
    }
    if (!title) {
      return res.status(400).json({ code: 400, message: '剧本标题不能为空' });
    }

    const exists = await CmsScenario.findOne({ scenarioId });
    if (exists) {
      return res.status(409).json({ code: 409, message: `剧本 ${scenarioId} 已存在` });
    }

    const created = await CmsScenario.create({
      scenarioId,
      title,
      chapter: String(body.chapter || 'A').trim().toUpperCase(),
      npcId: String(body.npcId || 'arthur').trim().toLowerCase(),
      sceneVisual: body.sceneVisual || {},
      dramaticContext: body.dramaticContext || {},
      openingLine: String(body.openingLine || ''),
      objectiveDescription: String(body.objectiveDescription || ''),
      inventoryWeapons: Array.isArray(body.inventoryWeapons) ? body.inventoryWeapons : [],
      tacticalRounds: Array.isArray(body.tacticalRounds) ? body.tacticalRounds : [],
      smartSnapMatrix: body.smartSnapMatrix && typeof body.smartSnapMatrix === 'object' ? body.smartSnapMatrix : {},
      ngPlusTwists: Array.isArray(body.ngPlusTwists) ? body.ngPlusTwists : [],
      climaxThresholdRound: Number(body.climaxThresholdRound) || 2,
      endings: body.endings && typeof body.endings === 'object' ? body.endings : {},
      status: body.status === 'draft' ? 'draft' : 'published',
      updatedByUsername: req.authUser?.username || ''
    });

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_CREATE_SCENARIO', {
      targetType: 'scenario',
      targetId: scenarioId,
      details: { title, chapter: created.chapter, status: created.status }
    });

    return res.json({ code: 200, message: '剧本创建成功', data: created });
  } catch (error) {
    logger.error('CMS 创建剧本失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '创建剧本失败' });
  }
});

router.put('/scenarios/:scenarioId', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureScenariosSeeded();
    const scenarioId = String(req.params.scenarioId || '').trim();
    const existing = await CmsScenario.findOne({ scenarioId });
    if (!existing) {
      return res.status(404).json({ code: 404, message: '剧本不存在' });
    }

    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim()) existing.title = body.title.trim();
    if (typeof body.chapter === 'string' && body.chapter.trim()) existing.chapter = body.chapter.trim().toUpperCase();
    if (typeof body.npcId === 'string' && body.npcId.trim()) existing.npcId = body.npcId.trim().toLowerCase();
    if (body.sceneVisual && typeof body.sceneVisual === 'object') existing.sceneVisual = body.sceneVisual;
    if (body.dramaticContext && typeof body.dramaticContext === 'object') existing.dramaticContext = body.dramaticContext;
    if (typeof body.openingLine === 'string') existing.openingLine = body.openingLine;
    if (typeof body.objectiveDescription === 'string') existing.objectiveDescription = body.objectiveDescription;
    if (Array.isArray(body.inventoryWeapons)) existing.inventoryWeapons = body.inventoryWeapons;
    if (Array.isArray(body.tacticalRounds)) existing.tacticalRounds = body.tacticalRounds;
    if (body.smartSnapMatrix && typeof body.smartSnapMatrix === 'object') existing.smartSnapMatrix = body.smartSnapMatrix;
    if (Array.isArray(body.ngPlusTwists)) existing.ngPlusTwists = body.ngPlusTwists;
    if (body.climaxThresholdRound !== undefined) existing.climaxThresholdRound = Number(body.climaxThresholdRound) || 2;
    if (body.endings && typeof body.endings === 'object') existing.endings = body.endings;
    if (body.status === 'published' || body.status === 'draft') existing.status = body.status;
    existing.updatedByUsername = req.authUser?.username || '';

    await existing.save();
    cmsContentService.invalidateCache();

    await recordAuditLog(req, 'ADMIN_UPDATE_SCENARIO', {
      targetType: 'scenario',
      targetId: scenarioId,
      reason: String(body.reason || '').slice(0, 200),
      details: { title: existing.title, status: existing.status }
    });

    return res.json({ code: 200, message: '剧本配置已保存', data: existing });
  } catch (error) {
    logger.error('CMS 更新剧本失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '更新剧本失败' });
  }
});

router.delete('/scenarios/:scenarioId', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureScenariosSeeded();
    const scenarioId = String(req.params.scenarioId || '').trim();
    const deleted = await CmsScenario.findOneAndDelete({ scenarioId });
    if (!deleted) {
      return res.status(404).json({ code: 404, message: '剧本不存在' });
    }

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_DELETE_SCENARIO', {
      targetType: 'scenario',
      targetId: scenarioId,
      details: { title: deleted.title }
    });

    return res.json({ code: 200, message: '剧本已删除' });
  } catch (error) {
    logger.error('CMS 删除剧本失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '删除剧本失败' });
  }
});

// ==========================================
// 4. NPC 档案 CMS (/api/admin/cms/npcs)
// ==========================================
router.get('/npcs', async (req, res) => {
  try {
    const npcs = await cmsContentService.listNpcs({ includeDisabled: true });
    return res.json({ code: 200, message: '获取 NPC 列表成功', data: npcs });
  } catch (error) {
    logger.error('CMS 获取 NPC 失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '获取 NPC 列表失败' });
  }
});

router.post('/npcs', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureNpcsSeeded();
    const body = req.body || {};
    const npcId = String(body.npcId || '').trim().toLowerCase();
    const name = String(body.name || '').trim();

    if (!npcId || !/^[a-z0-9_-]{2,32}$/.test(npcId)) {
      return res.status(400).json({ code: 400, message: 'NPC ID 需为 2~32 位小写字母、数字或下划线' });
    }
    if (!name) {
      return res.status(400).json({ code: 400, message: 'NPC 名称不能为空' });
    }

    const exists = await CmsNpc.findOne({ npcId });
    if (exists) {
      return res.status(409).json({ code: 409, message: `NPC ${npcId} 已存在` });
    }

    const created = await CmsNpc.create({
      npcId,
      name,
      title: String(body.title || '').trim(),
      age: Number(body.age) || 30,
      ttsVoice: String(body.ttsVoice || 'Charon').trim(),
      persona: String(body.persona || '').trim(),
      tonePreference: String(body.tonePreference || '').trim(),
      tabooTone: String(body.tabooTone || '').trim(),
      avatarEmoji: String(body.avatarEmoji || '👔').trim(),
      avatarAssets: body.avatarAssets && typeof body.avatarAssets === 'object' ? body.avatarAssets : {},
      status: body.status === 'disabled' ? 'disabled' : 'active',
      updatedByUsername: req.authUser?.username || ''
    });

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_CREATE_NPC', {
      targetType: 'npc',
      targetId: npcId,
      details: { name }
    });

    return res.json({ code: 200, message: 'NPC 创建成功', data: created });
  } catch (error) {
    logger.error('CMS 创建 NPC 失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '创建 NPC 失败' });
  }
});

router.put('/npcs/:npcId', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureNpcsSeeded();
    const npcId = String(req.params.npcId || '').trim().toLowerCase();
    const existing = await CmsNpc.findOne({ npcId });
    if (!existing) {
      return res.status(404).json({ code: 404, message: 'NPC 不存在' });
    }

    const body = req.body || {};
    if (typeof body.name === 'string' && body.name.trim()) existing.name = body.name.trim();
    if (typeof body.title === 'string') existing.title = body.title.trim();
    if (body.age !== undefined) existing.age = Number(body.age) || existing.age;
    if (typeof body.ttsVoice === 'string' && body.ttsVoice.trim()) existing.ttsVoice = body.ttsVoice.trim();
    if (typeof body.persona === 'string') existing.persona = body.persona.trim();
    if (typeof body.tonePreference === 'string') existing.tonePreference = body.tonePreference.trim();
    if (typeof body.tabooTone === 'string') existing.tabooTone = body.tabooTone.trim();
    if (typeof body.avatarEmoji === 'string') existing.avatarEmoji = body.avatarEmoji.trim();
    if (body.avatarAssets && typeof body.avatarAssets === 'object') existing.avatarAssets = body.avatarAssets;
    if (body.status === 'active' || body.status === 'disabled') existing.status = body.status;
    existing.updatedByUsername = req.authUser?.username || '';

    await existing.save();
    cmsContentService.invalidateCache();

    await recordAuditLog(req, 'ADMIN_UPDATE_NPC', {
      targetType: 'npc',
      targetId: npcId,
      details: { name: existing.name, status: existing.status }
    });

    return res.json({ code: 200, message: 'NPC 档案已更新', data: existing });
  } catch (error) {
    logger.error('CMS 更新 NPC 失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '更新 NPC 失败' });
  }
});

router.delete('/npcs/:npcId', requireAdmin, async (req, res) => {
  try {
    await cmsContentService.ensureNpcsSeeded();
    const npcId = String(req.params.npcId || '').trim().toLowerCase();
    const deleted = await CmsNpc.findOneAndDelete({ npcId });
    if (!deleted) {
      return res.status(404).json({ code: 404, message: 'NPC 不存在' });
    }

    cmsContentService.invalidateCache();
    await recordAuditLog(req, 'ADMIN_DELETE_NPC', {
      targetType: 'npc',
      targetId: npcId,
      details: { name: deleted.name }
    });

    return res.json({ code: 200, message: 'NPC 已删除' });
  } catch (error) {
    logger.error('CMS 删除 NPC 失败:', error);
    logApiError(req, error, 500);
    return res.status(500).json({ code: 500, message: '删除 NPC 失败' });
  }
});

module.exports = router;
